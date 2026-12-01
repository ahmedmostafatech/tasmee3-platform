-- Teacher media, per-lesson support controls, atomic editing and class progress.
alter table public.lessons add column practice_settings jsonb not null default '{}'::jsonb;
alter table public.words add column archived boolean not null default false;

create function public.valid_practice_settings(p_settings jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare v_key text; v_value jsonb;
begin
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then return false; end if;
  for v_key, v_value in select * from jsonb_each(p_settings) loop
    if v_key in ('allow_audio','allow_slow_audio','auto_play_audio','allow_hints','allow_microphone','show_word_hint') then
      if jsonb_typeof(v_value) <> 'boolean' then return false; end if;
    elsif v_key = 'letter_mode' then
      if jsonb_typeof(v_value)<>'string' or v_value #>> '{}' not in ('all','word','custom') then return false; end if;
    elsif v_key = 'custom_letters' then
      if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 80 then return false; end if;
    elsif v_key = 'hint_limit' then
      if jsonb_typeof(v_value) <> 'number' or v_value::text !~ '^[0-9]{1,2}$' then return false; end if;
      if (v_value::text)::integer > 80 then return false; end if;
    elsif v_key = 'exam_attempts' then
      if v_value::text !~ '^[1-5]$' then return false; end if;
    else return false;
    end if;
  end loop;
  return true;
end;
$$;
alter table public.lessons add constraint lessons_practice_settings_valid check (public.valid_practice_settings(practice_settings));

create function public.save_lesson(
  p_lesson_id uuid, p_title text, p_description text, p_settings jsonb, p_words jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_lesson uuid := p_lesson_id; v_word jsonb; v_id uuid; v_ids uuid[] := '{}';
  v_path text; v_key text; v_position integer := 0; v_old_text text; v_old_lang text; v_requested_ids uuid[] := '{}';
begin
  if not public.is_active_teacher() then raise exception 'Active teacher required' using errcode='42501'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 100
    or p_description is null or char_length(p_description) > 500
    or not public.valid_practice_settings(p_settings) then
    raise exception 'Invalid lesson settings' using errcode='22023';
  end if;
  if p_words is null or jsonb_typeof(p_words) <> 'array' then
    raise exception 'Invalid word list' using errcode='22023';
  end if;
  if jsonb_array_length(p_words) not between 1 and 200 then
    raise exception 'A lesson needs 1 to 200 words' using errcode='22023';
  end if;
  if v_lesson is null then
    insert into public.lessons(owner_id,title,description,practice_settings)
      values(auth.uid(),btrim(p_title),btrim(p_description),p_settings) returning id into v_lesson;
  else
    perform 1 from public.lessons where id=v_lesson and owner_id=auth.uid() and not is_template for update;
    if not found then raise exception 'Forbidden lesson' using errcode='42501'; end if;
    update public.lessons set title=btrim(p_title),description=btrim(p_description),practice_settings=p_settings where id=v_lesson;
  end if;
  for v_word in select value from jsonb_array_elements(p_words) loop
    if jsonb_typeof(v_word) <> 'object' or nullif(btrim(v_word->>'text'),'') is null
      or char_length(btrim(v_word->>'text')) > 80 or coalesce(v_word->>'lang','') not in ('ar','en')
      or char_length(coalesce(v_word->>'hint','')) > 120 or char_length(coalesce(v_word->>'emoji','')) > 16 then
      raise exception 'Invalid word' using errcode='22023';
    end if;
    foreach v_key in array array['image_path','audio_path'] loop
      v_path := nullif(btrim(v_word->>v_key),'');
      if v_path is not null and (char_length(v_path)>2048 or v_path ~ '[[:cntrl:]]'
        or (v_path !~* '^https://[^/@:[:space:]]+(:[0-9]{1,5})?([/?#][^[:space:]]*)?$' and (v_path ~ '^/' or v_path ~ '\.\.' or v_path ~ '^\w+:'))) then
        raise exception 'Use a secure media URL or a storage path' using errcode='22023';
      end if;
    end loop;
    if nullif(v_word->>'id','') is not null then
      v_id := (v_word->>'id')::uuid;
      if v_id=any(v_requested_ids) then raise exception 'Duplicate word ID' using errcode='22023'; end if;
      v_requested_ids:=array_append(v_requested_ids,v_id);
      select text,lang into v_old_text,v_old_lang from public.words where id=v_id and lesson_id=v_lesson;
      if not found then raise exception 'Forbidden word' using errcode='42501'; end if;
      -- Spelling changes create a new identity so past results keep their original answer.
      if v_old_text<>btrim(v_word->>'text') or v_old_lang<>v_word->>'lang' then v_id:=gen_random_uuid(); end if;
    else v_id := gen_random_uuid();
    end if;
    if v_id = any(v_ids) then raise exception 'Duplicate word ID' using errcode='22023'; end if;
    v_ids := array_append(v_ids,v_id);
    insert into public.words(id,lesson_id,text,lang,hint,emoji,image_path,audio_path,pos,archived)
      values(v_id,v_lesson,btrim(v_word->>'text'),v_word->>'lang',coalesce(v_word->>'hint',''),coalesce(v_word->>'emoji',''),
        nullif(btrim(v_word->>'image_path'),''),nullif(btrim(v_word->>'audio_path'),''),v_position,false)
      on conflict(id) do update set text=excluded.text,lang=excluded.lang,hint=excluded.hint,emoji=excluded.emoji,
        image_path=excluded.image_path,audio_path=excluded.audio_path,pos=excluded.pos,archived=false;
    v_position := v_position+1;
  end loop;
  -- Removed words remain available to historical attempts and results.
  update public.words set archived=true where lesson_id=v_lesson and not(id=any(v_ids));
  return v_lesson;
end;
$$;
revoke all on function public.save_lesson(uuid,text,text,jsonb,jsonb) from public,anon;
grant execute on function public.save_lesson(uuid,text,text,jsonb,jsonb) to authenticated;

update storage.buckets set file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/mpeg','audio/mp3','audio/wav','audio/ogg']
where id='word-media';

create table public.practice_progress (
  student_id uuid not null references public.students(id) on delete cascade,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  session_id uuid not null,
  word_id uuid not null references public.words(id) on delete cascade,
  word_index integer not null check(word_index >= 0),
  total_words integer not null check(total_words between 1 and 200),
  completed_words integer not null check(completed_words between 0 and total_words),
  status text not null check(status in ('answering','word_complete','completed','left')),
  hints_used integer not null check(hints_used between 0 and 10000),
  help_counts jsonb not null default '{}',
  mistakes integer not null check(mistakes between 0 and 10000),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(student_id,assignment_id,session_id)
);
alter table public.practice_progress enable row level security;
revoke all on public.practice_progress from anon,authenticated;
grant select on public.practice_progress to authenticated;
create policy practice_progress_teacher_read on public.practice_progress for select to authenticated
  using(exists(select 1 from public.assignments a where a.id=assignment_id and (public.owns_class(a.class_id) or public.is_admin())));
create index practice_progress_assignment_updated on public.practice_progress(assignment_id,updated_at desc);

create function public.report_practice_progress(
  p_assignment_id uuid,p_word_id uuid,p_session_id uuid,p_word_index integer,p_total_words integer,
  p_completed_words integer,p_status text,p_hints_used integer,p_help_counts jsonb,p_mistakes integer
)
returns void language plpgsql security definer set search_path = '' as $$
declare v_student uuid; v_count integer; v_key text; v_value jsonb;
begin
  select s.id into v_student from public.students s
    join public.classes c on c.id=s.class_id join public.profiles p on p.id=s.auth_user_id
    join public.assignments a on a.class_id=c.id join public.words w on w.lesson_id=a.lesson_id
    where s.auth_user_id=auth.uid() and public.auth_role()='student' and p.role='student' and p.status='active'
      and not s.archived and not c.archived and a.active and a.id=p_assignment_id and w.id=p_word_id and not w.archived;
  if v_student is null then raise exception 'Forbidden progress' using errcode='42501'; end if;
  select count(*) into v_count from public.words w join public.assignments a on a.lesson_id=w.lesson_id
    where a.id=p_assignment_id and not w.archived;
  if p_session_id is null or p_status is null or p_status not in ('answering','word_complete','completed','left')
    or p_total_words is null or p_total_words not between 1 and v_count
    or p_word_index is null or p_word_index not between 0 and p_total_words-1
    or p_completed_words is null or p_completed_words not between 0 and p_total_words
    or p_hints_used is null or p_hints_used not between 0 and 10000
    or p_mistakes is null or p_mistakes not between 0 and 10000 then
    raise exception 'Invalid progress' using errcode='22023';
  end if;
  if p_help_counts is null or jsonb_typeof(p_help_counts)<>'object' then
    raise exception 'Invalid help counts' using errcode='22023';
  end if;
  for v_key,v_value in select * from jsonb_each(p_help_counts) loop
    if v_key not in ('letter_hint','listen','slow_listen','microphone') or jsonb_typeof(v_value)<>'number'
      or v_value::text !~ '^[0-9]{1,5}$' then raise exception 'Invalid help count' using errcode='22023'; end if;
    if (v_value::text)::integer>10000 then raise exception 'Invalid help count' using errcode='22023'; end if;
  end loop;
  -- Keep only recent sessions for this student; no typed answers are stored here.
  delete from public.practice_progress where student_id=v_student and updated_at<clock_timestamp()-interval '1 day';
  insert into public.practice_progress(student_id,assignment_id,session_id,word_id,word_index,total_words,completed_words,status,hints_used,help_counts,mistakes)
    values(v_student,p_assignment_id,p_session_id,p_word_id,p_word_index,p_total_words,p_completed_words,p_status,p_hints_used,p_help_counts,p_mistakes)
    on conflict(student_id,assignment_id,session_id) do update set word_id=excluded.word_id,word_index=excluded.word_index,
      total_words=excluded.total_words,completed_words=excluded.completed_words,status=excluded.status,
      hints_used=excluded.hints_used,help_counts=excluded.help_counts,mistakes=excluded.mistakes,updated_at=clock_timestamp();
end;
$$;
revoke all on function public.report_practice_progress(uuid,uuid,uuid,integer,integer,integer,text,integer,jsonb,integer) from public,anon;
grant execute on function public.report_practice_progress(uuid,uuid,uuid,integer,integer,integer,text,integer,jsonb,integer) to authenticated;

create function public.classroom_live_snapshot(p_class_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not(public.owns_class(p_class_id) or public.is_admin()) then
    raise exception 'Forbidden class' using errcode='42501';
  end if;
  return jsonb_build_object(
    'students',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'display_name',s.display_name,'avatar',s.avatar) order by s.display_name)
      from public.students s where s.class_id=p_class_id and not s.archived),'[]'::jsonb),
    'assignments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',l.title,'total_words',
      (select count(*) from public.words w where w.lesson_id=l.id and not w.archived)))
      from public.assignments a join public.lessons l on l.id=a.lesson_id where a.class_id=p_class_id and a.active),'[]'::jsonb),
    'progress',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('word_text',w.text))
      from public.practice_progress p join public.assignments a on a.id=p.assignment_id
      join public.students s on s.id=p.student_id join public.words w on w.id=p.word_id
      where a.class_id=p_class_id and a.active and not s.archived and p.updated_at>now()-interval '1 day'),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.classroom_live_snapshot(uuid) from public,anon;
grant execute on function public.classroom_live_snapshot(uuid) to authenticated;

