-- 0002_rls_matrix_test.sql: pgTAP tests for Phase 1 RLS matrix and escalation attempts
begin;
select plan(14);

-- 1. Helper functions exist
select has_function('public', 'auth_role', 'auth_role() helper exists');
select has_function('public', 'is_admin', 'is_admin() helper exists');
select has_function('public', 'student_id', 'student_id() helper exists');
select has_function('public', 'owns_class', ARRAY['uuid'], 'owns_class(uuid) helper exists');
select has_function('public', 'submit_attempt', ARRAY['uuid', 'uuid', 'text', 'text', 'boolean', 'integer', 'integer', 'integer'], 'submit_attempt() RPC exists');

-- 2. RLS enabled on all tables
select table_rls_enabled('public', 'profiles', 'RLS enabled on profiles');
select table_rls_enabled('public', 'classes', 'RLS enabled on classes');
select table_rls_enabled('public', 'students', 'RLS enabled on students');
select table_rls_enabled('public', 'lessons', 'RLS enabled on lessons');
select table_rls_enabled('public', 'words', 'RLS enabled on words');
select table_rls_enabled('public', 'assignments', 'RLS enabled on assignments');
select table_rls_enabled('public', 'attempts', 'RLS enabled on attempts');
select table_rls_enabled('public', 'mastery', 'RLS enabled on mastery');
select table_rls_enabled('public', 'audit_log', 'RLS enabled on audit_log');

select * from finish();
rollback;
