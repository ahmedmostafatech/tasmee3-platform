-- Tasmee3: run this whole file once in Supabase -> SQL Editor
create table public.classes(
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique default upper(substr(md5(gen_random_uuid()::text),1,6)),
  created_at timestamptz not null default now());
create table public.lessons(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  mode text not null default 'guided' check (mode in ('guided','exam')),
  active boolean not null default false,
  created_at timestamptz not null default now());
create table public.words(
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 60),
  hint text not null default '' check (char_length(hint) <= 80),
  emoji text not null default '' check (char_length(emoji) <= 8),
  pos bigint not null default 0,
  created_at timestamptz not null default now());
create table public.students(
  id uuid primary key references auth.users(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 30),
  created_at timestamptz not null default now());
create table public.attempts(
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  word_id uuid not null references public.words(id) on delete cascade,
  typed text not null default '',
  correct boolean not null,
  mistakes int not null default 0,
  hints int not null default 0,
  ms int not null default 0,
  created_at timestamptz not null default now());
create index on public.lessons(class_id);
create index on public.words(lesson_id);
create index on public.students(class_id);
create index on public.attempts(student_id);
create index on public.attempts(word_id);

-- helper functions (security definer = avoid RLS recursion)
create function public.teacher_owns_class(cid uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from classes c where c.id=cid and c.teacher_id=auth.uid()) $$;
create function public.teacher_owns_lesson(lid uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from lessons l join classes c on c.id=l.class_id where l.id=lid and c.teacher_id=auth.uid()) $$;
create function public.student_sees_lesson(lid uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from lessons l join students s on s.class_id=l.class_id where l.id=lid and l.active and s.id=auth.uid()) $$;
create function public.student_sees_word(wid uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from words w where w.id=wid and public.student_sees_lesson(w.lesson_id)) $$;
create function public.teacher_owns_student(sid uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from students s join classes c on c.id=s.class_id where s.id=sid and c.teacher_id=auth.uid()) $$;

-- students join with class code + nickname (they sign in anonymously)
create function public.join_class(p_code text, p_nick text) returns uuid language plpgsql security definer set search_path=public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into cid from classes where code = upper(trim(p_code));
  if cid is null then raise exception 'bad code'; end if;
  insert into students(id,class_id,nickname) values (auth.uid(),cid,left(trim(p_nick),30))
  on conflict (id) do update set class_id=excluded.class_id, nickname=excluded.nickname;
  return cid;
end $$;
revoke all on function public.join_class(text,text) from public, anon;
grant execute on function public.join_class(text,text) to authenticated;

alter table public.classes  enable row level security;
alter table public.lessons  enable row level security;
alter table public.words    enable row level security;
alter table public.students enable row level security;
alter table public.attempts enable row level security;

-- classes: only a real (non-anonymous) teacher, only her own
create policy classes_owner on public.classes for all to authenticated
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid() and coalesce((auth.jwt()->>'is_anonymous')::boolean,false) = false);
-- lessons
create policy lessons_teacher on public.lessons for all to authenticated
  using (public.teacher_owns_class(class_id)) with check (public.teacher_owns_class(class_id));
create policy lessons_student on public.lessons for select to authenticated
  using (active and class_id = (select class_id from public.students where id = auth.uid()));
-- words
create policy words_teacher on public.words for all to authenticated
  using (public.teacher_owns_lesson(lesson_id)) with check (public.teacher_owns_lesson(lesson_id));
create policy words_student on public.words for select to authenticated
  using (public.student_sees_lesson(lesson_id));
-- students (created only through join_class)
create policy students_read on public.students for select to authenticated
  using (id = auth.uid() or public.teacher_owns_class(class_id));
create policy students_teacher_delete on public.students for delete to authenticated
  using (public.teacher_owns_class(class_id));
-- attempts
create policy attempts_student_insert on public.attempts for insert to authenticated
  with check (student_id = auth.uid() and public.student_sees_word(word_id));
create policy attempts_read on public.attempts for select to authenticated
  using (student_id = auth.uid() or public.teacher_owns_student(student_id));
