-- Personalized retries use the latest attempt, including guided mistakes and hints.
create index idx_attempts_latest_word_review
  on public.attempts(student_id, assignment_id, word_id, created_at desc, id desc);

create table public.difficult_word_reviews (
  student_id uuid not null references public.students(id) on delete cascade,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  word_ids uuid[] not null,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  requested_at timestamptz not null default now(),
  primary key (student_id, assignment_id),
  constraint difficult_word_reviews_words_valid check (
    array_ndims(word_ids) = 1 and cardinality(word_ids) between 1 and 200
    and array_position(word_ids, null) is null
  )
);
create index idx_difficult_word_reviews_assignment on public.difficult_word_reviews(assignment_id);
create index idx_difficult_word_reviews_requester on public.difficult_word_reviews(requested_by);
alter table public.difficult_word_reviews enable row level security;
revoke all on public.difficult_word_reviews from public, anon, authenticated;
grant select on public.difficult_word_reviews to authenticated;

-- Kept internal: callers cannot supply another student's identity to the reader RPC.
create function public.difficult_words_for_student(p_student_id uuid)
returns table(assignment_id uuid, word_id uuid)
language sql stable security definer set search_path = '' as $$
  select latest.assignment_id, latest.word_id
  from (
    select distinct on (t.assignment_id, t.word_id)
      t.assignment_id, t.word_id, t.correct, t.mistakes, t.hints
    from public.attempts t
    join public.students s on s.id = t.student_id
    join public.profiles p on p.id = s.auth_user_id
    join public.classes c on c.id = s.class_id
    join public.assignments a on a.id = t.assignment_id and a.class_id = c.id
    join public.words w on w.id = t.word_id and w.lesson_id = a.lesson_id
    where s.id = p_student_id and not s.archived and not c.archived
      and p.role = 'student' and p.status = 'active' and a.active and not w.archived
    order by t.assignment_id, t.word_id, t.created_at desc, t.id desc
  ) latest
  where not latest.correct or latest.mistakes > 0 or latest.hints > 0;
$$;
revoke all on function public.difficult_words_for_student(uuid) from public, anon, authenticated;

create function public.student_difficult_words()
returns table(assignment_id uuid, word_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare v_student uuid;
begin
  select s.id into v_student
  from public.students s
  join public.classes c on c.id = s.class_id
  join public.profiles p on p.id = s.auth_user_id
  where s.auth_user_id = auth.uid() and public.auth_role() = 'student'
    and p.role = 'student' and p.status = 'active' and not s.archived and not c.archived;
  if v_student is null then raise exception 'Unauthorized student' using errcode = '42501'; end if;
  return query select d.assignment_id, d.word_id from public.difficult_words_for_student(v_student) d;
end;
$$;
revoke all on function public.student_difficult_words() from public, anon;
grant execute on function public.student_difficult_words() to authenticated;

-- SECURITY DEFINER is necessary because a student cannot select the classes table.
create function public.can_read_difficult_word_review(p_student_id uuid, p_assignment_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.students s
    join public.profiles p on p.id = s.auth_user_id
    join public.classes c on c.id = s.class_id
    join public.assignments a on a.class_id = c.id and a.id = p_assignment_id
    where s.id = p_student_id and not s.archived and not c.archived and a.active
      and p.role = 'student' and p.status = 'active'
      and ((public.auth_role() = 'student' and s.auth_user_id = auth.uid())
        or (public.is_active_teacher() and c.owner_id = auth.uid()))
  );
$$;
revoke all on function public.can_read_difficult_word_review(uuid, uuid) from public, anon;
grant execute on function public.can_read_difficult_word_review(uuid, uuid) to authenticated;
create policy difficult_word_reviews_read on public.difficult_word_reviews for select to authenticated
  using (public.can_read_difficult_word_review(student_id, assignment_id));

create function public.request_difficult_word_review(p_student_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_student uuid; v_words integer := 0; v_assignments integer := 0;
begin
  if not public.is_active_teacher() then raise exception 'Active teacher required' using errcode = '42501'; end if;
  select s.id into v_student
  from public.students s
  join public.classes c on c.id = s.class_id
  join public.profiles p on p.id = s.auth_user_id
  where s.id = p_student_id and c.owner_id = auth.uid() and not s.archived and not c.archived
    and p.role = 'student' and p.status = 'active'
  for update of s, c, p;
  if v_student is null then raise exception 'Forbidden student' using errcode = '42501'; end if;

  -- Replace previous snapshots atomically, also removing now-inactive or mastered tasks.
  delete from public.difficult_word_reviews where student_id = v_student;
  with inserted as (
    insert into public.difficult_word_reviews(student_id, assignment_id, word_ids, requested_by, requested_at)
    select v_student, d.assignment_id, array_agg(d.word_id order by d.word_id), auth.uid(), now()
    from public.difficult_words_for_student(v_student) d group by d.assignment_id
    returning cardinality(word_ids) as word_count
  )
  select coalesce(sum(word_count), 0)::integer, count(*)::integer
    into v_words, v_assignments from inserted;
  insert into public.audit_log(actor_id, actor_role, action, target_type, target_id, meta)
    values (auth.uid(), 'teacher', 'request_difficult_word_review', 'student', v_student::text,
      jsonb_build_object('words', v_words, 'assignments', v_assignments));
  return jsonb_build_object('words', v_words, 'assignments', v_assignments);
end;
$$;
revoke all on function public.request_difficult_word_review(uuid) from public, anon;
grant execute on function public.request_difficult_word_review(uuid) to authenticated;

create function public.complete_difficult_word_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.correct and new.mistakes = 0 and new.hints = 0 then
    -- Serialize concurrent clean answers before deciding whether this is the last word.
    perform 1 from public.difficult_word_reviews r
      where r.student_id = new.student_id and r.assignment_id = new.assignment_id
        and r.requested_at <= new.created_at and new.word_id = any(r.word_ids)
      for update;
    if not found then return new; end if;
    -- Delete the last word first, so the nonempty-array constraint always holds.
    delete from public.difficult_word_reviews r
      where r.student_id = new.student_id and r.assignment_id = new.assignment_id
        and r.requested_at <= new.created_at and r.word_ids = array[new.word_id];
    update public.difficult_word_reviews r set word_ids = array_remove(r.word_ids, new.word_id)
      where r.student_id = new.student_id and r.assignment_id = new.assignment_id
        and r.requested_at <= new.created_at and new.word_id = any(r.word_ids);
  end if;
  return new;
end;
$$;
revoke all on function public.complete_difficult_word_review() from public, anon, authenticated;
create trigger on_attempt_complete_difficult_word_review
  after insert on public.attempts for each row execute function public.complete_difficult_word_review();
