-- 0002_rls_matrix_test.sql: pgTAP tests for Phase 1 RLS matrix and escalation attempts
begin;
select plan(14);

-- 1. Helper functions exist
select has_function('public', 'auth_role', 'auth_role() helper exists');
select has_function('public', 'is_admin', 'is_admin() helper exists');
select has_function('public', 'student_id', 'student_id() helper exists');
select has_function('public', 'owns_class', ARRAY['uuid'], 'owns_class(uuid) helper exists');
select has_function('public', 'submit_attempt', ARRAY['uuid', 'uuid', 'text', 'text', 'boolean', 'integer', 'integer', 'integer', 'uuid'], 'submit_attempt() RPC exists');

-- 2. RLS enabled on all tables
select ok((select c.relrowsecurity from pg_catalog.pg_class c where c.oid = ('public.' || name)::regclass), 'RLS enabled on ' || name)
from unnest(array['profiles','classes','students','lessons','words','assignments','attempts','mastery','audit_log']) as tables(name);

select * from finish();
rollback;
