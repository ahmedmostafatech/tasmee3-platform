-- Phase 4: administrative access requires an active account and a verified MFA session.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.auth_role() = 'super_admin'
    and coalesce(auth.jwt()->>'aal','') = 'aal2'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'super_admin' and p.status = 'active');
$$;

create or replace function public.is_active_teacher()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.auth_role() = 'teacher' and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'teacher' and p.status = 'active'
  );
$$;

create or replace function public.owns_class(p_class_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active_teacher() and exists(select 1 from public.classes where id=p_class_id and owner_id=auth.uid());
$$;

create or replace function public.regenerate_class_code(p_class_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not public.owns_class(p_class_id) then raise exception 'Forbidden class' using errcode='42501'; end if;
  v_code:=public.generate_class_code();
  update public.classes set code=v_code where id=p_class_id;
  return v_code;
end;
$$;
revoke all on function public.regenerate_class_code(uuid) from public,anon;
grant execute on function public.regenerate_class_code(uuid) to authenticated;

create or replace function public.require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator MFA session required' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.require_admin() from public,anon;
grant execute on function public.require_admin() to authenticated;

-- Administrative data changes are only exposed through audited RPCs/Edge functions.
drop policy if exists "profiles_admin_all" on public.profiles;
drop policy if exists "students_admin_all" on public.students;
drop policy if exists "feature_flags_admin_write" on public.feature_flags;
drop policy "classes_teacher_crud" on public.classes;
create policy "classes_teacher_crud" on public.classes for all to authenticated
  using (public.is_active_teacher() and owner_id = auth.uid())
  with check (public.is_active_teacher() and owner_id = auth.uid());
create policy "classes_admin_read" on public.classes for select to authenticated using (public.is_admin());
drop policy "lessons_teacher_crud" on public.lessons;
create policy "lessons_teacher_crud" on public.lessons for all to authenticated
  using (public.is_active_teacher() and owner_id = auth.uid())
  with check (public.is_active_teacher() and owner_id = auth.uid());
drop policy "lessons_read" on public.lessons;
create policy "lessons_read" on public.lessons for select to authenticated using (
  (public.is_active_teacher() and (owner_id = auth.uid() or (is_template and template_published)))
  or (public.auth_role() = 'student' and exists (
    select 1 from public.assignments a join public.students s on s.class_id = a.class_id
    where a.lesson_id = lessons.id and a.active and s.auth_user_id = auth.uid() and not s.archived
  )) or public.is_admin()
);
drop policy "words_teacher_crud" on public.words;
create policy "words_teacher_crud" on public.words for all to authenticated
  using (public.is_active_teacher() and exists (select 1 from public.lessons l where l.id = words.lesson_id and l.owner_id = auth.uid()))
  with check (public.is_active_teacher() and exists (select 1 from public.lessons l where l.id = words.lesson_id and l.owner_id = auth.uid()));
drop policy "words_read" on public.words;
create policy "words_read" on public.words for select to authenticated using (
  (public.is_active_teacher() and exists (select 1 from public.lessons l where l.id = words.lesson_id and (l.owner_id = auth.uid() or (l.is_template and l.template_published))))
  or (public.auth_role() = 'student' and public.student_can_access_word(id)) or public.is_admin()
);
drop policy "assignments_teacher_crud" on public.assignments;
create policy "assignments_teacher_crud" on public.assignments for all to authenticated
  using (public.owns_class(class_id)) with check (public.owns_class(class_id));
drop policy "word_media_teacher_insert" on storage.objects;
create policy "word_media_teacher_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'word-media' and (public.is_active_teacher() or public.is_admin()) and (storage.foldername(name))[1] = auth.uid()::text);
drop policy "word_media_teacher_update" on storage.objects;
create policy "word_media_teacher_update" on storage.objects for update to authenticated
  using (bucket_id = 'word-media' and (public.is_active_teacher() or public.is_admin()) and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'word-media' and (public.is_active_teacher() or public.is_admin()) and (storage.foldername(name))[1] = auth.uid()::text);
drop policy "word_media_teacher_delete" on storage.objects;
create policy "word_media_teacher_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'word-media' and (public.is_active_teacher() or public.is_admin()) and (storage.foldername(name))[1] = auth.uid()::text);
revoke all on function public.log_audit(text,text,text,jsonb) from public,anon,authenticated;

create or replace function public.consume_admin_rate(p_actor_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  insert into public.rate_limits as r(key,window_start,count) values ('admin:' || p_actor_id::text,clock_timestamp(),1)
  on conflict(key) do update set
    count = case when r.window_start < clock_timestamp() - interval '1 minute' then 1 else r.count+1 end,
    window_start = case when r.window_start < clock_timestamp() - interval '1 minute' then clock_timestamp() else r.window_start end
  returning count into v_count;
  return v_count <= 60;
end;
$$;
revoke all on function public.consume_admin_rate(uuid) from public,anon,authenticated;
grant execute on function public.consume_admin_rate(uuid) to service_role;

create or replace function public.admin_has_linked_students(p_teacher_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.students s join public.classes c on c.id=s.class_id
    where c.owner_id=p_teacher_id and s.auth_user_id is not null);
$$;
revoke all on function public.admin_has_linked_students(uuid) from public,anon,authenticated;
grant execute on function public.admin_has_linked_students(uuid) to service_role;

create or replace function public.write_server_audit(p_actor_id uuid,p_actor_role text,p_action text,p_target_type text,p_target_id text,p_meta jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  insert into public.audit_log(actor_id,actor_role,action,target_type,target_id,meta)
  values (p_actor_id,p_actor_role,p_action,p_target_type,p_target_id,p_meta) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.write_server_audit(uuid,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.write_server_audit(uuid,text,text,text,text,jsonb) to service_role;

insert into public.feature_flags(key,enabled,meta) values
  ('join_open',true,'{}'),('mic_mode',true,'{}'),('maintenance_banner',false,'{"text":""}'),
  ('retention_days',true,'{"value":365}'),('support_contact',true,'{"text":""}'),('uptime_monitor',false,'{"url":""}')
on conflict(key) do nothing;

create or replace function public.teacher_results(
  p_class_id uuid,p_from timestamptz default now()-interval '30 days',p_to timestamptz default now(),
  p_student_id uuid default null,p_limit integer default 1000,p_offset integer default 0
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_class jsonb; v_students jsonb; v_words jsonb; v_attempts jsonb; v_summary jsonb; v_total bigint;
begin
  if not (public.owns_class(p_class_id) or public.is_admin()) then raise exception 'Forbidden class' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to-p_from > interval '366 days'
    or p_limit is null or p_limit not between 1 and 1000 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid results range' using errcode = '22023';
  end if;
  if p_student_id is not null and not exists(select 1 from public.students where id = p_student_id and class_id = p_class_id) then
    raise exception 'Forbidden student' using errcode = '42501';
  end if;
  select jsonb_build_object('id',id,'name',name,'strict_arabic',strict_arabic) into v_class from public.classes where id=p_class_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'display_name',display_name,'avatar',avatar,'archived',archived) order by display_name,id),'[]')
    into v_students from public.students where class_id=p_class_id and (p_student_id is null or id=p_student_id);
  select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'text',w.text,'lang',w.lang,'lesson_id',w.lesson_id) order by w.lesson_id,w.pos,w.id),'[]')
    into v_words from public.words w where exists(select 1 from public.assignments a where a.class_id=p_class_id and a.lesson_id=w.lesson_id and a.active)
    or exists(select 1 from public.attempts t join public.students s on s.id=t.student_id where s.class_id=p_class_id and t.word_id=w.id);
  select count(*),jsonb_build_object('attempts',count(*),'participants',count(distinct t.student_id),'correct',count(*) filter(where t.correct),'total_ms',coalesce(sum(t.ms),0))
    into v_total,v_summary from public.attempts t join public.students s on s.id=t.student_id
    where s.class_id=p_class_id and t.created_at>=p_from and t.created_at<=p_to and (p_student_id is null or t.student_id=p_student_id);
  select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc,page.id desc),'[]') into v_attempts from (
    select t.id,t.student_id,t.word_id,t.assignment_id,t.mode,t.typed,t.correct,t.mistakes,t.hints,t.ms,t.created_at
    from public.attempts t join public.students s on s.id=t.student_id
    where s.class_id=p_class_id and t.created_at>=p_from and t.created_at<=p_to and (p_student_id is null or t.student_id=p_student_id)
    order by t.created_at desc,t.id desc limit p_limit offset p_offset
  ) page;
  return jsonb_build_object('class',v_class,'students',v_students,'words',v_words,'attempts',v_attempts,
    'total_attempts',v_total,'truncated',p_offset+jsonb_array_length(v_attempts)<v_total,'summary',v_summary);
end;
$$;
revoke all on function public.teacher_results(uuid,timestamptz,timestamptz,uuid,integer,integer) from public,anon;
grant execute on function public.teacher_results(uuid,timestamptz,timestamptz,uuid,integer,integer) to authenticated;

create or replace function public.admin_read(p_section text,p_query text default '',p_limit integer default 50,p_offset integer default 0,p_filters jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_items jsonb; v_total bigint; v_result jsonb; v_day timestamptz := date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
  perform public.require_admin();
  if p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset<0 or char_length(coalesce(p_query,''))>120 then raise exception 'Invalid page' using errcode='22023'; end if;
  p_query := coalesce(p_query,''); p_filters := coalesce(p_filters,'{}');
  if p_section='overview' then
    return jsonb_build_object('kpis',jsonb_build_object(
      'teachers',(select count(*) from public.profiles where role='teacher'),
      'classes',(select count(*) from public.classes where not archived),
      'students',(select count(*) from public.students where not archived),
      'attempts_today',(select count(*) from public.attempts where created_at>=v_day),
      'attempts_7d',(select count(*) from public.attempts where created_at>=v_day-interval '6 days'),
      'dau',(select count(distinct student_id) from public.attempts where created_at>=v_day),
      'wau',(select count(distinct student_id) from public.attempts where created_at>=v_day-interval '6 days'),
      'lockouts',(select count(*) from public.students where locked_until>now()),
      'failed_logins_7d',(select count(*) from public.audit_log where action='student_login_denied' and at>=v_day-interval '6 days')
    ),'activity',(select jsonb_agg(jsonb_build_object('day',days.day::date,'attempts',(select count(*) from public.attempts where created_at>=days.day and created_at<days.day+interval '1 day')) order by days.day)
      from generate_series(v_day-interval '13 days',v_day,interval '1 day') days(day)),
      'top_classes',(select coalesce(jsonb_agg(to_jsonb(top)),'[]') from (
        select c.id,c.name,count(t.id) as attempts from public.classes c join public.students s on s.class_id=c.id
        join public.attempts t on t.student_id=s.id and t.created_at>=v_day-interval '6 days' group by c.id,c.name order by count(t.id) desc,c.id limit 10
      ) top));
  elsif p_section='teachers' then
    select count(*) into v_total from public.profiles p join auth.users u on u.id=p.id where p.role='teacher' and (p.display_name ilike '%'||p_query||'%' or u.email ilike '%'||p_query||'%');
    select coalesce(jsonb_agg(to_jsonb(page)),'[]') into v_items from (
      select p.id,p.display_name,p.status,p.created_at,p.last_seen_at,u.email,
        (select count(*) from public.classes c where c.owner_id=p.id) as class_count,
        (select max(t.created_at) from public.attempts t join public.students s on s.id=t.student_id join public.classes c on c.id=s.class_id where c.owner_id=p.id) as last_activity
      from public.profiles p join auth.users u on u.id=p.id where p.role='teacher' and (p.display_name ilike '%'||p_query||'%' or u.email ilike '%'||p_query||'%')
      order by p.created_at desc,p.id limit p_limit offset p_offset
    ) page;
  elsif p_section='classes' then
    select count(*) into v_total from public.classes c where c.name ilike '%'||p_query||'%' and (nullif(p_filters->>'owner_id','') is null or c.owner_id=(p_filters->>'owner_id')::uuid);
    select coalesce(jsonb_agg(to_jsonb(page)),'[]') into v_items from (
      select c.id,c.owner_id,c.name,c.code,c.archived,c.join_open,c.roster_visible,c.created_at,p.display_name as owner_name,
        (select count(*) from public.students s where s.class_id=c.id and not s.archived) as student_count,
        (select count(*) from public.assignments a where a.class_id=c.id and a.active) as assignment_count
      from public.classes c join public.profiles p on p.id=c.owner_id where c.name ilike '%'||p_query||'%'
        and (nullif(p_filters->>'owner_id','') is null or c.owner_id=(p_filters->>'owner_id')::uuid)
      order by c.created_at desc,c.id limit p_limit offset p_offset
    ) page;
  elsif p_section='students' then
    select count(*) into v_total from public.students s where s.display_name ilike '%'||p_query||'%' and (nullif(p_filters->>'class_id','') is null or s.class_id=(p_filters->>'class_id')::uuid);
    select coalesce(jsonb_agg(to_jsonb(page)),'[]') into v_items from (
      select s.id,s.auth_user_id,s.class_id,s.display_name,s.avatar,s.archived,s.failed_attempts,s.locked_until,s.created_at,c.name as class_name,
        (select count(*) from public.attempts t where t.student_id=s.id) as attempt_count,
        (select max(t.created_at) from public.attempts t where t.student_id=s.id) as last_activity
      from public.students s join public.classes c on c.id=s.class_id where s.display_name ilike '%'||p_query||'%'
        and (nullif(p_filters->>'class_id','') is null or s.class_id=(p_filters->>'class_id')::uuid)
      order by s.created_at desc,s.id limit p_limit offset p_offset
    ) page;
  elsif p_section='content' then
    select count(*) into v_total from public.lessons where is_template and title ilike '%'||p_query||'%';
    select coalesce(jsonb_agg(to_jsonb(page)),'[]') into v_items from (
      select l.id,l.owner_id,l.title,l.description,l.template_published,l.created_at,
        (select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'text',w.text,'lang',w.lang,'hint',w.hint,'emoji',w.emoji,'pos',w.pos) order by w.pos,w.id),'[]') from public.words w where w.lesson_id=l.id) as words
      from public.lessons l where l.is_template and l.title ilike '%'||p_query||'%' order by l.created_at desc,l.id limit p_limit offset p_offset
    ) page;
  elsif p_section='words' then
    select count(*) into v_total from public.words where text ilike '%'||p_query||'%' or emoji ilike '%'||p_query||'%';
    select coalesce(jsonb_agg(to_jsonb(page)),'[]') into v_items from (
      select w.id,w.lesson_id,w.text,w.lang,w.emoji,w.hint,l.title as lesson_title,l.is_template from public.words w join public.lessons l on l.id=w.lesson_id
      where w.text ilike '%'||p_query||'%' or w.emoji ilike '%'||p_query||'%' order by w.created_at desc,w.id limit p_limit offset p_offset
    ) page;
  elsif p_section='audit' then
    select count(*) into v_total from public.audit_log a where (p_query='' or a.action ilike '%'||p_query||'%' or a.target_id ilike '%'||p_query||'%')
      and (nullif(p_filters->>'actor_id','') is null or a.actor_id=(p_filters->>'actor_id')::uuid)
      and (nullif(p_filters->>'action','') is null or a.action=p_filters->>'action')
      and (nullif(p_filters->>'from','') is null or a.at>=(p_filters->>'from')::timestamptz)
      and (nullif(p_filters->>'to','') is null or a.at<=(p_filters->>'to')::timestamptz);
    select coalesce(jsonb_agg(to_jsonb(page)),'[]') into v_items from (
      select a.id,a.actor_id,a.actor_role,a.action,a.target_type,a.target_id,a.meta,a.at,p.display_name as actor_name
      from public.audit_log a left join public.profiles p on p.id=a.actor_id
      where (p_query='' or a.action ilike '%'||p_query||'%' or a.target_id ilike '%'||p_query||'%')
        and (nullif(p_filters->>'actor_id','') is null or a.actor_id=(p_filters->>'actor_id')::uuid)
        and (nullif(p_filters->>'action','') is null or a.action=p_filters->>'action')
        and (nullif(p_filters->>'from','') is null or a.at>=(p_filters->>'from')::timestamptz)
        and (nullif(p_filters->>'to','') is null or a.at<=(p_filters->>'to')::timestamptz)
      order by a.at desc,a.id desc limit p_limit offset p_offset
    ) page;
  elsif p_section='settings' then
    return jsonb_build_object('items',(select coalesce(jsonb_agg(to_jsonb(f) order by f.key),'[]') from public.feature_flags f));
  elsif p_section='health' then
    return jsonb_build_object('database_bytes',pg_database_size(current_database()),'counts',jsonb_build_object(
      'profiles',(select count(*) from public.profiles),'classes',(select count(*) from public.classes),'students',(select count(*) from public.students),
      'lessons',(select count(*) from public.lessons),'words',(select count(*) from public.words),'attempts',(select count(*) from public.attempts),'audit_log',(select count(*) from public.audit_log)
    ),'recent_errors',(select coalesce(jsonb_agg(to_jsonb(errors)),'[]') from (
      select id,action,target_type,target_id,at from public.audit_log where action like '%failed' or action like '%error' order by at desc limit 20
    ) errors),'logs_available',false);
  else raise exception 'Unknown admin section' using errcode='22023';
  end if;
  return jsonb_build_object('items',v_items,'total',v_total);
end;
$$;
revoke all on function public.admin_read(text,text,integer,integer,jsonb) from public,anon;
grant execute on function public.admin_read(text,text,integer,integer,jsonb) to authenticated;

create or replace function public.admin_mutate(p_action text,p_target_id uuid default null,p_payload jsonb default '{}',p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_name text; v_id uuid; v_word jsonb; v_key text; v_flag jsonb; v_count integer; v_target_type text;
begin
  perform public.require_admin();
  if not public.consume_admin_rate(auth.uid()) then raise exception 'Please wait before trying again' using errcode='54000'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid payload' using errcode='22023'; end if;
  if p_action in ('archive_class','restore_class','delete_class') then
    select name into v_name from public.classes where id=p_target_id for update;
    if not found then raise exception 'Class not found' using errcode='22023'; end if;
    if p_action='delete_class' then
      if p_confirmation is distinct from v_name then raise exception 'Confirmation does not match' using errcode='22023'; end if;
      if exists(select 1 from public.students where class_id=p_target_id and auth_user_id is not null) then
        raise exception 'Erase linked students before deleting this class' using errcode='22023';
      end if;
      delete from public.classes where id=p_target_id;
    else update public.classes set archived=(p_action='archive_class') where id=p_target_id; end if;
    v_id:=p_target_id; v_target_type:='class';
  elsif p_action in ('archive_student','restore_student') then
    update public.students set archived=(p_action='archive_student') where id=p_target_id;
    if not found then raise exception 'Student not found' using errcode='22023'; end if;
    v_id:=p_target_id; v_target_type:='student';
  elsif p_action in ('publish_template','unpublish_template','delete_template') then
    select title into v_name from public.lessons where id=p_target_id and is_template for update;
    if not found then raise exception 'Template not found' using errcode='22023'; end if;
    if p_action='delete_template' then
      if p_confirmation is distinct from v_name then raise exception 'Confirmation does not match' using errcode='22023'; end if;
      if exists(select 1 from public.assignments where lesson_id=p_target_id) then raise exception 'An assigned template cannot be deleted' using errcode='22023'; end if;
      delete from public.lessons where id=p_target_id;
    else update public.lessons set template_published=(p_action='publish_template') where id=p_target_id; end if;
    v_id:=p_target_id; v_target_type:='lesson';
  elsif p_action='save_template' then
    if jsonb_typeof(p_payload->'words') is distinct from 'array' then raise exception 'Invalid template words' using errcode='22023'; end if;
    if jsonb_array_length(p_payload->'words') not between 1 and 100
      or char_length(btrim(coalesce(p_payload->>'title',''))) not between 1 and 100 or char_length(coalesce(p_payload->>'description',''))>500 then
      raise exception 'Invalid template' using errcode='22023';
    end if;
    v_id:=coalesce(p_target_id,gen_random_uuid());
    if p_target_id is not null and not exists(select 1 from public.lessons where id=p_target_id and is_template) then raise exception 'Template not found' using errcode='22023'; end if;
    if p_target_id is null then
      insert into public.lessons(id,owner_id,title,description,is_template,template_published)
        values(v_id,auth.uid(),btrim(p_payload->>'title'),coalesce(p_payload->>'description',''),true,coalesce((p_payload->>'template_published')::boolean,false));
    else
      if exists(select 1 from public.assignments where lesson_id=p_target_id) then raise exception 'Copy an assigned template before changing its words' using errcode='22023'; end if;
      update public.lessons set title=btrim(p_payload->>'title'),description=coalesce(p_payload->>'description',''),template_published=coalesce((p_payload->>'template_published')::boolean,false) where id=v_id;
      delete from public.words where lesson_id=v_id;
    end if;
    v_count:=0;
    for v_word in select value from jsonb_array_elements(p_payload->'words') loop
      if char_length(btrim(coalesce(v_word->>'text',''))) not between 1 and 80 or coalesce(v_word->>'lang','') not in ('ar','en')
        or char_length(coalesce(v_word->>'hint',''))>120 or char_length(coalesce(v_word->>'emoji',''))>16 then raise exception 'Invalid template word' using errcode='22023'; end if;
      insert into public.words(lesson_id,text,lang,hint,emoji,pos) values(v_id,btrim(v_word->>'text'),v_word->>'lang',coalesce(v_word->>'hint',''),coalesce(v_word->>'emoji',''),v_count);
      v_count:=v_count+1;
    end loop;
    v_target_type:='lesson';
  elsif p_action='save_settings' then
    if jsonb_typeof(p_payload->'flags') is distinct from 'array' then raise exception 'Invalid settings' using errcode='22023'; end if;
    if jsonb_array_length(p_payload->'flags') not between 1 and 6 then raise exception 'Invalid settings' using errcode='22023'; end if;
    for v_flag in select value from jsonb_array_elements(p_payload->'flags') loop
      v_key:=v_flag->>'key';
      if v_key is null or v_key not in ('join_open','mic_mode','maintenance_banner','retention_days','support_contact','uptime_monitor') or jsonb_typeof(v_flag->'enabled') is distinct from 'boolean'
        or jsonb_typeof(v_flag->'meta') is distinct from 'object' then raise exception 'Invalid flag' using errcode='22023'; end if;
      if v_key='retention_days' and (coalesce(v_flag->'meta'->>'value','') !~ '^[0-9]{2,4}$' or (v_flag->'meta'->>'value')::integer not between 30 and 3650) then raise exception 'Retention must be 30 to 3650 days' using errcode='22023'; end if;
      if v_key in ('maintenance_banner','support_contact') and char_length(coalesce(v_flag->'meta'->>'text',''))>300 then raise exception 'Setting text is too long' using errcode='22023'; end if;
      if v_key='uptime_monitor' and (char_length(coalesce(v_flag->'meta'->>'url',''))>300 or (coalesce(v_flag->'meta'->>'url','')<>'' and (v_flag->'meta'->>'url') !~ '^https://[^[:space:]]+$')) then raise exception 'HTTPS monitor URL required' using errcode='22023'; end if;
      insert into public.feature_flags(key,enabled,meta) values(v_key,(v_flag->>'enabled')::boolean,v_flag->'meta') on conflict(key) do update set enabled=excluded.enabled,meta=excluded.meta;
    end loop;
    v_target_type:='settings';
  else raise exception 'Unknown admin action' using errcode='22023'; end if;
  insert into public.audit_log(actor_id,actor_role,action,target_type,target_id,meta)
    values(auth.uid(),'super_admin',p_action,v_target_type,coalesce(v_id::text,'platform'),'{}');
  return jsonb_build_object('success',true,'id',v_id);
end;
$$;
revoke all on function public.admin_mutate(text,uuid,jsonb,text) from public,anon;
grant execute on function public.admin_mutate(text,uuid,jsonb,text) to authenticated;

-- The canonical initial template is installed when the first active administrator exists.
create or replace function public.ensure_family_template()
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_lesson uuid := 'fa000000-0000-4000-8000-000000000001';
begin
  select id into v_owner from public.profiles where role='super_admin' and status='active' order by created_at,id limit 1;
  if v_owner is null or exists(select 1 from public.lessons where id=v_lesson) then return; end if;
  insert into public.lessons(id,owner_id,title,description,is_template,template_published) values(v_lesson,v_owner,'Family words','كلمات العائلة بالعربي والإنجليزي',true,true)
    on conflict(id) do nothing;
  if not found then return; end if;
  insert into public.words(lesson_id,text,lang,hint,emoji,pos) values
    (v_lesson,'أب','ar','من العائلة','👨',0),(v_lesson,'أم','ar','من العائلة','👩',1),
    (v_lesson,'أخ','ar','من العائلة','👦',2),(v_lesson,'أخت','ar','من العائلة','👧',3),
    (v_lesson,'father','en','Family','👨',4),(v_lesson,'mother','en','Family','👩',5),
    (v_lesson,'brother','en','Family','👦',6),(v_lesson,'sister','en','Family','👧',7);
  insert into public.audit_log(actor_role,action,target_type,target_id,meta) values('system','seed_family_template','lesson',v_lesson::text,'{}');
end;
$$;
revoke all on function public.ensure_family_template() from public,anon,authenticated;
select public.ensure_family_template();
create or replace function public.seed_family_template_after_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role='super_admin' and new.status='active' then perform public.ensure_family_template(); end if;
  return new;
end;
$$;
create trigger seed_family_template_after_admin after insert or update of role,status on public.profiles
  for each row execute function public.seed_family_template_after_admin();

create or replace function public.verify_student_secret(p_class_code text,p_student_id uuid,p_secret text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_student public.students%rowtype; v_ok boolean;
begin
  if exists(select 1 from public.feature_flags where key='join_open' and not enabled) then return null; end if;
  select s.* into v_student from public.students s
    join public.classes c on c.id=s.class_id join public.profiles p on p.id=s.auth_user_id
    where s.id=p_student_id and c.code=p_class_code and c.join_open and not c.archived
      and not s.archived and p.status='active' and p.role='student' for update of s;
  if not found or v_student.locked_until>clock_timestamp() then return null; end if;
  v_ok:=public.hash_student_secret(p_secret,v_student.secret_hash)=v_student.secret_hash;
  if v_ok then
    update public.students set failed_attempts=0,locked_until=null where id=v_student.id;
    return v_student.auth_user_id;
  end if;
  update public.students set failed_attempts=case when locked_until<=clock_timestamp() then 1 else failed_attempts+1 end,
    locked_until=case when (case when locked_until<=clock_timestamp() then 1 else failed_attempts+1 end)>=5
      then clock_timestamp()+interval '10 minutes' else null end where id=v_student.id;
  insert into public.audit_log(actor_role,action,target_type,target_id) values('system','student_login_denied','student',v_student.id::text);
  return null;
end;
$$;

create or replace function public.purge_archived_attempts()
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_days integer; v_count bigint;
begin
  select least(3650,greatest(30,coalesce((meta->>'value')::integer,365))) into v_days from public.feature_flags where key='retention_days';
  delete from public.attempts t using public.students s,public.classes c
    where t.student_id=s.id and s.class_id=c.id and c.archived and t.created_at<now()-make_interval(days=>coalesce(v_days,365));
  get diagnostics v_count=row_count;
  insert into public.audit_log(actor_role,action,target_type,target_id,meta)
    values('system','retention_cleanup','attempts','archived_classes',jsonb_build_object('deleted_count',v_count));
  return v_count;
end;
$$;
revoke all on function public.purge_archived_attempts() from public,anon,authenticated;
grant execute on function public.purge_archived_attempts() to service_role;
do $$ begin
  if exists(select 1 from pg_catalog.pg_extension where extname='pg_cron') then
    execute $schedule$select cron.schedule('tasmee3-retention','17 3 * * *','select public.purge_archived_attempts()')$schedule$;
  end if;
end $$;
