-- 0001_initial_schema.sql: Tasmee3 core data model, security helpers, triggers, and RLS policies

-- Extensions
create extension if not exists "pgcrypto";

-- Clean existing definitions if any (fresh migrations)
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user() cascade;
drop trigger if exists on_attempt_inserted on public.attempts cascade;
drop function if exists public.handle_attempt_mastery() cascade;

--------------------------------------------------------------------------------
-- 1. Helper Security Functions (SECURITY DEFINER, empty search_path)
--------------------------------------------------------------------------------

create or replace function public.auth_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true)::jsonb->'app_metadata'->>'role', ''),
    'anon'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.auth_role() = 'super_admin';
$$;

create or replace function public.student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.students where auth_user_id = auth.uid() limit 1;
$$;

create or replace function public.generate_class_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  chars text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; -- excludes 0, O, 1, I
  result text := '';
  i integer := 0;
begin
  for i in 1..6 loop
    result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
  end loop;
  return result;
end;
$$;

--------------------------------------------------------------------------------
-- 2. Core Tables
--------------------------------------------------------------------------------

-- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin', 'teacher', 'student')),
  display_name text not null check (char_length(display_name) between 1 and 60),
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

-- classes
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique default public.generate_class_code(),
  join_open boolean not null default true,
  roster_visible boolean not null default true,
  strict_arabic boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- students
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 50),
  avatar text not null default 'bear',
  secret_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- lessons
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  is_template boolean not null default false,
  template_published boolean not null default false,
  created_at timestamptz not null default now()
);

-- words
create table if not exists public.words (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 80),
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  hint text not null default '' check (char_length(hint) <= 120),
  emoji text not null default '' check (char_length(emoji) <= 16),
  image_path text,
  audio_path text,
  pos integer not null default 0,
  created_at timestamptz not null default now()
);

-- assignments
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  mode text not null default 'guided' check (mode in ('guided', 'exam', 'pick_word', 'pick_picture')),
  input_style text not null default 'tiles' check (input_style in ('tiles', 'keyboard')),
  active boolean not null default true,
  due_at timestamptz,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- attempts
create table if not exists public.attempts (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  word_id uuid not null references public.words(id) on delete cascade,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  mode text not null default 'guided' check (mode in ('guided', 'exam', 'pick_word', 'pick_picture')),
  typed text not null default '',
  correct boolean not null,
  mistakes integer not null default 0,
  hints integer not null default 0,
  ms integer not null default 0,
  created_at timestamptz not null default now()
);

-- mastery (Leitner boxes 0-4)
create table if not exists public.mastery (
  student_id uuid not null references public.students(id) on delete cascade,
  word_id uuid not null references public.words(id) on delete cascade,
  box integer not null default 0 check (box between 0 and 4),
  next_due timestamptz not null default now(),
  streak integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (student_id, word_id)
);

-- audit_log
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null check (actor_role in ('super_admin', 'teacher', 'system')),
  action text not null check (char_length(action) between 1 and 100),
  target_type text not null check (char_length(target_type) between 1 and 50),
  target_id text not null check (char_length(target_id) between 1 and 100),
  meta jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

-- feature_flags
create table if not exists public.feature_flags (
  key text primary key check (char_length(key) between 1 and 60),
  enabled boolean not null default false,
  meta jsonb not null default '{}'::jsonb
);

-- rate_limits
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 1
);

--------------------------------------------------------------------------------
-- 3. Indexes
--------------------------------------------------------------------------------

create index if not exists idx_classes_owner on public.classes(owner_id);
create index if not exists idx_classes_code on public.classes(code);
create index if not exists idx_classes_created on public.classes(created_at desc);

create index if not exists idx_students_class on public.students(class_id);
create index if not exists idx_students_auth_user on public.students(auth_user_id);

create index if not exists idx_lessons_owner on public.lessons(owner_id);
create index if not exists idx_lessons_template on public.lessons(is_template, template_published);

create index if not exists idx_words_lesson on public.words(lesson_id, pos);

create index if not exists idx_assignments_class on public.assignments(class_id, active);
create index if not exists idx_assignments_lesson on public.assignments(lesson_id);

create index if not exists idx_attempts_student on public.attempts(student_id, created_at desc);
create index if not exists idx_attempts_word on public.attempts(word_id);
create index if not exists idx_attempts_assignment on public.attempts(assignment_id);

create index if not exists idx_audit_log_actor on public.audit_log(actor_id, at desc);
create index if not exists idx_audit_log_target on public.audit_log(target_type, target_id);

--------------------------------------------------------------------------------
-- 4. Class Ownership & Assignment Helpers
--------------------------------------------------------------------------------

create or replace function public.owns_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.classes
    where id = p_class_id and owner_id = auth.uid()
  );
$$;

create or replace function public.student_owns_record(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students
    where id = p_student_id and auth_user_id = auth.uid()
  );
$$;

create or replace function public.student_can_access_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assignments a
    join public.students s on s.class_id = a.class_id
    where a.id = p_assignment_id
      and a.active = true
      and s.auth_user_id = auth.uid()
      and s.archived = false
  );
$$;

create or replace function public.student_can_access_word(p_word_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.words w
    join public.assignments a on a.lesson_id = w.lesson_id
    join public.students s on s.class_id = a.class_id
    where w.id = p_word_id
      and a.active = true
      and s.auth_user_id = auth.uid()
      and s.archived = false
  );
$$;

--------------------------------------------------------------------------------
-- 5. Trigger: Auth Users Insert -> Profiles
--------------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text;
  user_name text;
begin
  -- ONLY trust raw_app_meta_data.role (never raw_user_meta_data)
  assigned_role := coalesce(new.raw_app_meta_data->>'role', 'student');
  if assigned_role not in ('super_admin', 'teacher', 'student') then
    assigned_role := 'student';
  end if;

  user_name := coalesce(
    nullif(new.raw_user_meta_data->>'display_name', ''),
    split_part(coalesce(new.email, 'user'), '@', 1)
  );

  insert into public.profiles (id, role, display_name, status, created_at)
  values (
    new.id,
    assigned_role,
    left(user_name, 60),
    case when assigned_role = 'teacher' and new.email_confirmed_at is null then 'pending' else 'active' end,
    now()
  )
  on conflict (id) do update set
    role = excluded.role,
    display_name = coalesce(nullif(excluded.display_name, ''), public.profiles.display_name);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

--------------------------------------------------------------------------------
-- 6. Trigger: Attempts Insert -> Mastery Leitner Interval
--------------------------------------------------------------------------------

create or replace function public.handle_attempt_mastery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  curr_box integer := 0;
  curr_streak integer := 0;
  next_interval interval;
begin
  select box, streak into curr_box, curr_streak
  from public.mastery
  where student_id = new.student_id and word_id = new.word_id;

  if not found then
    curr_box := 0;
    curr_streak := 0;
  end if;

  -- Leitner rule: first-try correct without hint -> box+1 else box=0
  if new.correct and new.mistakes = 0 and new.hints = 0 then
    curr_box := least(4, curr_box + 1);
    curr_streak := curr_streak + 1;
  else
    curr_box := 0;
    curr_streak := 0;
  end if;

  -- Intervals: box 0=0 days, 1=1 day, 2=3 days, 3=7 days, 4=14 days
  next_interval := case curr_box
    when 1 then interval '1 day'
    when 2 then interval '3 days'
    when 3 then interval '7 days'
    when 4 then interval '14 days'
    else interval '0 hours'
  end;

  insert into public.mastery (student_id, word_id, box, next_due, streak, updated_at)
  values (
    new.student_id,
    new.word_id,
    curr_box,
    now() + next_interval,
    curr_streak,
    now()
  )
  on conflict (student_id, word_id) do update set
    box = excluded.box,
    next_due = excluded.next_due,
    streak = excluded.streak,
    updated_at = now();

  return new;
end;
$$;

create trigger on_attempt_inserted
  after insert on public.attempts
  for each row execute function public.handle_attempt_mastery();

--------------------------------------------------------------------------------
-- 7. Submit Attempt RPC (Secure Client Submission)
--------------------------------------------------------------------------------

create or replace function public.submit_attempt(
  p_word_id uuid,
  p_assignment_id uuid,
  p_mode text,
  p_typed text,
  p_correct boolean,
  p_mistakes integer,
  p_hints integer,
  p_ms integer
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_id uuid;
  v_attempt_id bigint;
begin
  select id into v_student_id
  from public.students
  where auth_user_id = auth.uid() and archived = false
  limit 1;

  if v_student_id is null then
    raise exception 'Unauthorized student' using errcode = '42501';
  end if;

  -- Validate active assignment for this student's class containing the word
  if not exists (
    select 1
    from public.assignments a
    join public.words w on w.lesson_id = a.lesson_id
    join public.students s on s.class_id = a.class_id
    where a.id = p_assignment_id
      and w.id = p_word_id
      and a.active = true
      and s.id = v_student_id
  ) then
    raise exception 'Word is not part of an active assignment for student' using errcode = '42501';
  end if;

  insert into public.attempts(
    student_id,
    word_id,
    assignment_id,
    mode,
    typed,
    correct,
    mistakes,
    hints,
    ms,
    created_at
  ) values (
    v_student_id,
    p_word_id,
    p_assignment_id,
    p_mode,
    coalesce(p_typed, ''),
    p_correct,
    greatest(0, p_mistakes),
    greatest(0, p_hints),
    greatest(0, p_ms),
    now()
  ) returning id into v_attempt_id;

  return v_attempt_id;
end;
$$;

--------------------------------------------------------------------------------
-- 8. Audit Logger Helper (SECURITY DEFINER)
--------------------------------------------------------------------------------

create or replace function public.log_audit(
  p_action text,
  p_target_type text,
  p_target_id text,
  p_meta jsonb default '{}'::jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_role text := public.auth_role();
begin
  insert into public.audit_log(
    actor_id,
    actor_role,
    action,
    target_type,
    target_id,
    meta,
    at
  ) values (
    auth.uid(),
    case when v_role in ('super_admin', 'teacher') then v_role else 'system' end,
    p_action,
    p_target_type,
    p_target_id,
    p_meta,
    now()
  ) returning id into v_id;

  return v_id;
end;
$$;

--------------------------------------------------------------------------------
-- 9. Row Level Security (RLS) Enablement & Revocations
--------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.lessons enable row level security;
alter table public.words enable row level security;
alter table public.assignments enable row level security;
alter table public.attempts enable row level security;
alter table public.mastery enable row level security;
alter table public.audit_log enable row level security;
alter table public.feature_flags enable row level security;
alter table public.rate_limits enable row level security;

-- Deny all by default to anon on all tables
revoke all on public.profiles from anon;
revoke all on public.classes from anon;
revoke all on public.students from anon;
revoke all on public.lessons from anon;
revoke all on public.words from anon;
revoke all on public.assignments from anon;
revoke all on public.attempts from anon;
revoke all on public.mastery from anon;
revoke all on public.audit_log from anon;
revoke all on public.feature_flags from anon;
revoke all on public.rate_limits from anon;

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.audit_log from authenticated;
grant select on public.audit_log to authenticated; -- admin policy controls read

grant execute on function public.auth_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.student_id() to authenticated;
grant execute on function public.owns_class(uuid) to authenticated;
grant execute on function public.submit_attempt(uuid, uuid, text, text, boolean, integer, integer, integer) to authenticated;
grant execute on function public.log_audit(text, text, text, jsonb) to authenticated;

--------------------------------------------------------------------------------
-- 10. RLS Policies
--------------------------------------------------------------------------------

-- profiles
create policy "profiles_read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "profiles_admin_all" on public.profiles for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- classes
create policy "classes_teacher_crud" on public.classes for all to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

-- students
create policy "students_read" on public.students for select to authenticated
  using (
    auth_user_id = auth.uid()
    or public.owns_class(class_id)
    or public.is_admin()
  );

create policy "students_admin_all" on public.students for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- lessons
create policy "lessons_read" on public.lessons for select to authenticated
  using (
    owner_id = auth.uid()
    or (is_template and template_published)
    or exists (
      select 1 from public.assignments a
      join public.students s on s.class_id = a.class_id
      where a.lesson_id = lessons.id
        and a.active = true
        and s.auth_user_id = auth.uid()
    )
    or public.is_admin()
  );

create policy "lessons_teacher_crud" on public.lessons for all to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

-- words
create policy "words_read" on public.words for select to authenticated
  using (
    exists (select 1 from public.lessons l where l.id = words.lesson_id and l.owner_id = auth.uid())
    or exists (select 1 from public.lessons l where l.id = words.lesson_id and l.is_template and l.template_published)
    or public.student_can_access_word(id)
    or public.is_admin()
  );

create policy "words_teacher_crud" on public.words for all to authenticated
  using (
    exists (select 1 from public.lessons l where l.id = words.lesson_id and (l.owner_id = auth.uid() or public.is_admin()))
  )
  with check (
    exists (select 1 from public.lessons l where l.id = words.lesson_id and (l.owner_id = auth.uid() or public.is_admin()))
  );

-- assignments
create policy "assignments_read" on public.assignments for select to authenticated
  using (
    public.owns_class(class_id)
    or public.student_can_access_assignment(id)
    or public.is_admin()
  );

create policy "assignments_teacher_crud" on public.assignments for all to authenticated
  using (public.owns_class(class_id) or public.is_admin())
  with check (public.owns_class(class_id) or public.is_admin());

-- attempts
create policy "attempts_read" on public.attempts for select to authenticated
  using (
    public.student_owns_record(student_id)
    or exists (
      select 1 from public.students s
      where s.id = attempts.student_id and public.owns_class(s.class_id)
    )
    or public.is_admin()
  );

create policy "attempts_insert_via_rpc" on public.attempts for insert to authenticated
  with check (
    public.student_owns_record(student_id)
    and public.student_can_access_word(word_id)
  );

-- mastery
create policy "mastery_read" on public.mastery for select to authenticated
  using (
    public.student_owns_record(student_id)
    or exists (
      select 1 from public.students s
      where s.id = mastery.student_id and public.owns_class(s.class_id)
    )
    or public.is_admin()
  );

-- audit_log (Admin read only)
create policy "audit_log_admin_read" on public.audit_log for select to authenticated
  using (public.is_admin());

-- feature_flags
create policy "feature_flags_read" on public.feature_flags for select to authenticated
  using (true);

create policy "feature_flags_admin_write" on public.feature_flags for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
