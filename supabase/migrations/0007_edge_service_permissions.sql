-- BYPASSRLS does not grant table privileges. Make Edge Function access explicit
-- instead of relying on project-specific default grants. Client grants/policies are unchanged.
grant usage on schema public to service_role;
grant select, insert, update on public.profiles to service_role;
grant select on public.classes, public.feature_flags to service_role;
grant select, insert, update, delete on public.students to service_role;
grant insert on public.audit_log to service_role;
grant usage on sequence public.audit_log_id_seq to service_role;
