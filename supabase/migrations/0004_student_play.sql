-- Student authentication is service-only; attempt delivery is idempotent.
create or replace function public.hash_student_secret(p_secret text, p_salt text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_schema text; v_hash text;
begin
  if p_secret is null or char_length(p_secret) > 64 then raise exception 'Invalid secret'; end if;
  select n.nspname into v_schema from pg_catalog.pg_extension e
    join pg_catalog.pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto';
  execute format('select %I.crypt($1, coalesce($2, %I.gen_salt(''bf'', 10)))', v_schema, v_schema)
    into v_hash using p_secret, p_salt;
  return v_hash;
end;
$$;
revoke all on function public.hash_student_secret(text,text) from public, anon, authenticated;
grant execute on function public.hash_student_secret(text,text) to service_role;

-- Secure legacy rows written by the old plaintext fallback without exposing them.
update public.students set secret_hash = public.hash_student_secret(secret_hash)
where secret_hash !~ '^\$2[aby]\$';

revoke select on public.students from authenticated;
grant select (id,class_id,auth_user_id,display_name,avatar,failed_attempts,locked_until,archived,created_at)
  on public.students to authenticated;

create or replace function public.consume_student_auth_rate(p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if p_key !~ '^student-auth:[0-9a-f]{64}$' then return false; end if;
  insert into public.rate_limits as r (key,window_start,count) values (p_key,clock_timestamp(),1)
  on conflict (key) do update set
    count = case when r.window_start < clock_timestamp() - interval '1 minute' then 1 else r.count + 1 end,
    window_start = case when r.window_start < clock_timestamp() - interval '1 minute' then clock_timestamp() else r.window_start end
  returning count into v_count;
  delete from public.rate_limits where key like 'student-auth:%' and window_start < now() - interval '1 day';
  return v_count <= 30;
end;
$$;
revoke all on function public.consume_student_auth_rate(text) from public, anon, authenticated;
grant execute on function public.consume_student_auth_rate(text) to service_role;

create or replace function public.verify_student_secret(p_class_code text,p_student_id uuid,p_secret text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_student public.students%rowtype; v_ok boolean;
begin
  select s.* into v_student from public.students s
    join public.classes c on c.id = s.class_id
    join public.profiles p on p.id = s.auth_user_id
    where s.id = p_student_id and c.code = p_class_code and c.join_open and not c.archived
      and not s.archived and p.status = 'active' and p.role = 'student'
    for update of s;
  if not found or v_student.locked_until > clock_timestamp() then return null; end if;
  v_ok := public.hash_student_secret(p_secret,v_student.secret_hash) = v_student.secret_hash;
  if v_ok then
    update public.students set failed_attempts = 0, locked_until = null where id = v_student.id;
    return v_student.auth_user_id;
  end if;
  update public.students set
    failed_attempts = case when locked_until <= clock_timestamp() then 1 else failed_attempts + 1 end,
    locked_until = case
      when (case when locked_until <= clock_timestamp() then 1 else failed_attempts + 1 end) >= 5
      then clock_timestamp() + interval '10 minutes' else null end
  where id = v_student.id;
  insert into public.audit_log(actor_role,action,target_type,target_id)
    values ('system','student_login_denied','student',v_student.id::text);
  return null;
end;
$$;
revoke all on function public.verify_student_secret(text,uuid,text) from public, anon, authenticated;
grant execute on function public.verify_student_secret(text,uuid,text) to service_role;

-- Only the student's own class setting is exposed, not the class roster or code.
create or replace function public.student_settings()
returns table(strict_arabic boolean) language sql stable security definer set search_path = '' as $$
  select c.strict_arabic from public.classes c join public.students s on s.class_id = c.id
  join public.profiles p on p.id = s.auth_user_id
  where s.auth_user_id = auth.uid() and public.auth_role() = 'student'
    and not s.archived and not c.archived and p.status = 'active';
$$;
revoke all on function public.student_settings() from public, anon;
grant execute on function public.student_settings() to authenticated;

create or replace function public.normalize_answer(p_text text,p_lang text,p_strict boolean)
returns text language sql immutable set search_path = '' as $$
  select case when p_lang = 'ar' and not p_strict then
    translate(regexp_replace(normalize(btrim(p_text), NFC), '[ـً-ٰٟۖ-ۭ]', '', 'g'), 'أإآةى', 'اااهي')
    else lower(normalize(btrim(p_text), NFC)) end;
$$;

alter table public.attempts add column client_attempt_id uuid;
create unique index attempts_student_delivery on public.attempts(student_id,client_attempt_id);
revoke insert,update,delete on public.attempts from authenticated;
drop policy if exists "attempts_insert_via_rpc" on public.attempts;

drop function public.submit_attempt(uuid,uuid,text,text,boolean,integer,integer,integer);
create function public.submit_attempt(
  p_word_id uuid,p_assignment_id uuid,p_mode text,p_typed text,p_correct boolean,
  p_mistakes integer,p_hints integer,p_ms integer,p_client_attempt_id uuid
)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_student uuid; v_attempt bigint; v_word text; v_lang text; v_strict boolean;
begin
  select s.id,c.strict_arabic into v_student,v_strict from public.students s
    join public.classes c on c.id = s.class_id join public.profiles p on p.id = s.auth_user_id
    where s.auth_user_id = auth.uid() and public.auth_role() = 'student'
      and not s.archived and not c.archived and p.status = 'active';
  if v_student is null then raise exception 'Unauthorized student' using errcode = '42501'; end if;
  if p_client_attempt_id is null or p_typed is null or char_length(p_typed) > 160
    or p_mistakes is null or p_mistakes not between 0 and 10000
    or p_hints is null or p_hints not between 0 and 10000
    or p_ms is null or p_ms not between 0 and 86400000 then
    raise exception 'Invalid attempt' using errcode = '22023';
  end if;
  select w.text,w.lang into v_word,v_lang from public.assignments a
    join public.words w on w.lesson_id = a.lesson_id join public.students s on s.class_id = a.class_id
    where a.id = p_assignment_id and a.active and w.id = p_word_id and s.id = v_student and a.mode = p_mode;
  if not found then raise exception 'Unauthorized assignment' using errcode = '42501'; end if;
  insert into public.attempts(student_id,word_id,assignment_id,mode,typed,correct,mistakes,hints,ms,client_attempt_id)
    values (v_student,p_word_id,p_assignment_id,p_mode,p_typed,
      public.normalize_answer(p_typed,v_lang,v_strict) = public.normalize_answer(v_word,v_lang,v_strict),
      p_mistakes,p_hints,p_ms,p_client_attempt_id)
    on conflict (student_id,client_attempt_id) do nothing returning id into v_attempt;
  if v_attempt is null then
    select id into v_attempt from public.attempts where student_id = v_student and client_attempt_id = p_client_attempt_id;
  end if;
  return v_attempt;
end;
$$;
revoke all on function public.submit_attempt(uuid,uuid,text,text,boolean,integer,integer,integer,uuid) from public,anon;
grant execute on function public.submit_attempt(uuid,uuid,text,text,boolean,integer,integer,integer,uuid) to authenticated;

-- Owning an ID is insufficient: students must never create staff content.
create or replace function public.owns_class(p_class_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.auth_role() = 'teacher' and exists (
    select 1 from public.classes c join public.profiles p on p.id = c.owner_id
    where c.id = p_class_id and c.owner_id = auth.uid() and p.status = 'active'
  );
$$;
drop policy "classes_teacher_crud" on public.classes;
create policy "classes_teacher_crud" on public.classes for all to authenticated
  using ((public.auth_role() = 'teacher' and owner_id = auth.uid()) or public.is_admin())
  with check ((public.auth_role() = 'teacher' and owner_id = auth.uid()) or public.is_admin());
drop policy "lessons_teacher_crud" on public.lessons;
create policy "lessons_teacher_crud" on public.lessons for all to authenticated
  using ((public.auth_role() = 'teacher' and owner_id = auth.uid()) or public.is_admin())
  with check ((public.auth_role() = 'teacher' and owner_id = auth.uid()) or public.is_admin());
drop policy "words_teacher_crud" on public.words;
create policy "words_teacher_crud" on public.words for all to authenticated
  using ((public.auth_role() = 'teacher' and exists (select 1 from public.lessons l where l.id = words.lesson_id and l.owner_id = auth.uid())) or public.is_admin())
  with check ((public.auth_role() = 'teacher' and exists (select 1 from public.lessons l where l.id = words.lesson_id and l.owner_id = auth.uid())) or public.is_admin());

drop policy "word_media_teacher_insert" on storage.objects;
create policy "word_media_teacher_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'word-media' and public.auth_role() in ('teacher','super_admin') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy "word_media_teacher_update" on storage.objects;
create policy "word_media_teacher_update" on storage.objects for update to authenticated
  using (bucket_id = 'word-media' and public.auth_role() in ('teacher','super_admin') and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'word-media' and public.auth_role() in ('teacher','super_admin') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy "word_media_teacher_delete" on storage.objects;
create policy "word_media_teacher_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'word-media' and public.auth_role() in ('teacher','super_admin') and (storage.foldername(name))[1] = auth.uid()::text);
