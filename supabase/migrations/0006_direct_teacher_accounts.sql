-- Legacy invited teachers become active when they confirm their email. Newly created teacher
-- accounts are confirmed by the administrator Edge Function and are active immediately.
create or replace function public.activate_confirmed_teacher()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null
    and new.raw_app_meta_data->>'role' = 'teacher' then
    update public.profiles set status = 'active'
      where id = new.id and role = 'teacher' and status = 'pending';
    if found then
      insert into public.audit_log(actor_role,action,target_type,target_id)
        values('system','teacher_account_auto_activated','user',new.id::text);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.activate_confirmed_teacher() from public, anon, authenticated;

create trigger on_auth_teacher_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.activate_confirmed_teacher();

with activated as (
  update public.profiles p set status = 'active'
  from auth.users u
  where p.id = u.id and p.role = 'teacher' and p.status = 'pending'
    and u.email_confirmed_at is not null and u.raw_app_meta_data->>'role' = 'teacher'
  returning p.id
)
insert into public.audit_log(actor_role, action, target_type, target_id, meta)
select 'system', 'teacher_account_auto_activated', 'user', id::text, '{}'::jsonb from activated;
