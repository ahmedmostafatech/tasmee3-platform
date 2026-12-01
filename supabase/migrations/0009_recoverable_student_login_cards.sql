-- Recoverable PIN copies are encrypted by Edge Functions. Neither client roles nor
-- the exposed students table receive access to this server-only vault.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.student_login_cards (
  student_id uuid primary key references public.students(id) on delete cascade,
  pin_ciphertext text not null check (pin_ciphertext ~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{27}$'),
  updated_at timestamptz not null default clock_timestamp()
);
alter table private.student_login_cards enable row level security;
revoke all on private.student_login_cards from public, anon, authenticated, service_role;

-- A legacy/direct verifier change must never leave a stale recoverable PIN.
-- The atomic reset RPC writes its new encrypted copy after this trigger runs.
create function private.invalidate_student_login_card()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.student_login_cards where student_id=new.id;
  return new;
end;
$$;
revoke all on function private.invalidate_student_login_card() from public, anon, authenticated, service_role;
create trigger invalidate_student_login_card_after_verifier_change
  after update of secret_hash on public.students for each row
  when (old.secret_hash is distinct from new.secret_hash)
  execute function private.invalidate_student_login_card();

create function public.create_student_with_login_card(
  p_student_id uuid, p_class_id uuid, p_auth_user_id uuid, p_display_name text,
  p_avatar text, p_pin text, p_pin_ciphertext text
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or p_pin_ciphertext is null
    or p_pin_ciphertext !~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{27}$' then
    raise exception using errcode='22023', message='Invalid student login card';
  end if;
  if p_auth_user_id is null or not exists (
    select 1 from public.profiles where id=p_auth_user_id and role='student' and status='active'
  ) then raise exception using errcode='22023', message='Invalid student account'; end if;
  insert into public.students(id,class_id,auth_user_id,display_name,avatar,secret_hash)
    values(p_student_id,p_class_id,p_auth_user_id,p_display_name,p_avatar,public.hash_student_secret(p_pin));
  insert into private.student_login_cards(student_id,pin_ciphertext) values(p_student_id,p_pin_ciphertext);
  return p_student_id;
end;
$$;

create function public.reset_student_login_card(
  p_student_id uuid, p_class_id uuid, p_pin text, p_pin_ciphertext text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or p_pin_ciphertext is null
    or p_pin_ciphertext !~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{27}$' then
    raise exception using errcode='22023', message='Invalid student login card';
  end if;
  perform 1 from public.students where id=p_student_id and class_id=p_class_id
    and not archived and auth_user_id is not null for update;
  if not found then return false; end if;
  update public.students set secret_hash=public.hash_student_secret(p_pin),failed_attempts=0,locked_until=null
    where id=p_student_id;
  insert into private.student_login_cards(student_id,pin_ciphertext) values(p_student_id,p_pin_ciphertext)
    on conflict(student_id) do update set pin_ciphertext=excluded.pin_ciphertext,updated_at=clock_timestamp();
  return true;
end;
$$;

create function public.list_student_login_cards(p_class_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  -- One JSON value avoids the Data API's default cap on set-returning RPC rows.
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.display_name,
    'avatar',s.avatar,'pin_ciphertext',v.pin_ciphertext) order by s.display_name,s.id),'[]'::jsonb)
  from public.students s
  left join private.student_login_cards v on v.student_id=s.id
  where s.class_id=p_class_id and not s.archived;
$$;

create function public.backfill_student_login_card(
  p_student_id uuid, p_auth_user_id uuid, p_pin text, p_pin_ciphertext text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or p_pin_ciphertext is null
    or p_pin_ciphertext !~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{27}$' then return false; end if;
  select secret_hash into v_hash from public.students where id=p_student_id
    and auth_user_id=p_auth_user_id and not archived for update;
  -- Recheck under the row lock: a reset since Edge verification must never save a stale PIN.
  if not found or public.hash_student_secret(p_pin,v_hash)<>v_hash then return false; end if;
  insert into private.student_login_cards(student_id,pin_ciphertext) values(p_student_id,p_pin_ciphertext)
    on conflict(student_id) do nothing;
  return found;
end;
$$;

revoke all on function public.create_student_with_login_card(uuid,uuid,uuid,text,text,text,text) from public, anon, authenticated;
revoke all on function public.reset_student_login_card(uuid,uuid,text,text) from public, anon, authenticated;
revoke all on function public.list_student_login_cards(uuid) from public, anon, authenticated;
revoke all on function public.backfill_student_login_card(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.create_student_with_login_card(uuid,uuid,uuid,text,text,text,text) to service_role;
grant execute on function public.reset_student_login_card(uuid,uuid,text,text) to service_role;
grant execute on function public.list_student_login_cards(uuid) to service_role;
grant execute on function public.backfill_student_login_card(uuid,uuid,text,text) to service_role;
