-- Read-only diagnostics for the Supabase SQL Editor. No emails, IDs, tokens or secrets are returned.
select
  to_regclass('public.profiles') is not null as profiles_present,
  to_regprocedure('public.consume_admin_rate(uuid)') is not null as admin_rate_rpc_present,
  to_regprocedure('public.write_server_audit(uuid,text,text,text,text,jsonb)') is not null as audit_rpc_present,
  to_regprocedure('public.hash_student_secret(text,text)') is not null as student_hash_rpc_present,
  to_regprocedure('public.activate_confirmed_teacher()') is not null as teacher_activation_present;

select c.relname as table_name, c.relrowsecurity as rls_enabled,
  has_table_privilege('service_role',c.oid,'SELECT') as service_can_select,
  has_table_privilege('service_role',c.oid,'INSERT') as service_can_insert,
  has_table_privilege('service_role',c.oid,'UPDATE') as service_can_update,
  has_table_privilege('service_role',c.oid,'DELETE') as service_can_delete
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('profiles','classes','students','feature_flags','audit_log')
order by c.relname;

select
  count(*) filter (where p.id is null) as auth_accounts_without_profile,
  count(*) filter (where p.id is not null and p.role is distinct from u.raw_app_meta_data->>'role') as mismatched_roles,
  count(*) filter (where u.raw_app_meta_data->>'role'='super_admin' and p.role='super_admin' and p.status='active') as active_admins,
  count(*) filter (where u.raw_app_meta_data->>'role'='teacher' and p.role='teacher' and p.status='active') as active_teachers,
  count(*) filter (where u.raw_app_meta_data->>'role'='teacher' and p.status='pending') as pending_teachers
from auth.users u left join public.profiles p on p.id=u.id
where u.raw_app_meta_data->>'role' in ('super_admin','teacher');
