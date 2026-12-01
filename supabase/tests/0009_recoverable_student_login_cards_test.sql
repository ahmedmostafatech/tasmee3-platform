begin;
select no_plan();

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('91000000-0000-4000-8000-000000000001','cards-teacher-a@example.invalid','{"role":"teacher"}','{"display_name":"Teacher A"}'),
 ('91000000-0000-4000-8000-000000000002','cards-teacher-b@example.invalid','{"role":"teacher"}','{"display_name":"Teacher B"}'),
 ('91000000-0000-4000-8000-000000000003','cards-student-a@example.invalid','{"role":"student"}','{"display_name":"Student A"}'),
 ('91000000-0000-4000-8000-000000000004','cards-student-b@example.invalid','{"role":"student"}','{"display_name":"Student B"}'),
 ('91000000-0000-4000-8000-000000000005','cards-student-c@example.invalid','{"role":"student"}','{"display_name":"Student C"}');
update public.profiles set status='active' where id::text like '91000000-%';
insert into public.classes(id,owner_id,name,code) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','Cards A','CRDAAA'),
 ('92000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002','Cards B','CRDBBB');
insert into public.students(id,class_id,auth_user_id,display_name,secret_hash) values
 ('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003','Student A',public.hash_student_secret('0123')),
 ('93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000004','Student B',public.hash_student_secret('🍎⭐🚗'));
create temporary table original_card_hash as select id,secret_hash from public.students where id::text like '93000000-%';

select ok((select relrowsecurity from pg_class where oid='private.student_login_cards'::regclass),'vault has RLS');
select is((select count(*) from pg_policies where schemaname='private' and tablename='student_login_cards'),0::bigint,'vault has no client policies');
select ok(not has_schema_privilege('anon','private','USAGE'),'anon cannot enter vault schema');
select ok(not has_schema_privilege('authenticated','private','USAGE'),'staff and students cannot enter vault schema');
select ok(not has_table_privilege('service_role','private.student_login_cards','SELECT'),'service uses narrow RPCs rather than direct vault grants');
select ok(not has_table_privilege('authenticated','private.student_login_cards','SELECT'),'client cannot read ciphertext table');
select ok(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='students' and column_name='pin_ciphertext'),'student API table has no ciphertext field');
select ok(not has_function_privilege('authenticated','public.list_student_login_cards(uuid)','EXECUTE'),'teacher cannot bypass Edge list authorization');
select ok(not has_function_privilege('anon','public.list_student_login_cards(uuid)','EXECUTE'),'anonymous cannot list cards');
select ok(not has_function_privilege('authenticated','public.create_student_with_login_card(uuid,uuid,uuid,text,text,text,text)','EXECUTE'),'client cannot create credentials via service RPC');
select ok(not has_function_privilege('authenticated','public.reset_student_login_card(uuid,uuid,text,text)','EXECUTE'),'client cannot reset via service RPC');
select ok(not has_function_privilege('authenticated','public.backfill_student_login_card(uuid,uuid,text,text)','EXECUTE'),'client cannot backfill another student');
select ok(has_function_privilege('service_role','public.list_student_login_cards(uuid)','EXECUTE'),'Edge service can list encrypted cards');
select is(pg_get_function_result('public.list_student_login_cards(uuid)'::regprocedure),'jsonb','card listing returns one JSON value rather than capped Data API rows');

select is(jsonb_array_length(public.list_student_login_cards('92000000-0000-4000-8000-000000000001')),2,'legacy students remain in class card list');
select ok((select bool_and(item->>'pin_ciphertext' is null) from jsonb_array_elements(public.list_student_login_cards('92000000-0000-4000-8000-000000000001')) item),'legacy hashes have no fabricated recoverable PIN');
select is(public.list_student_login_cards('92000000-0000-4000-8000-000000000002'),'[]'::jsonb,'empty class returns an empty JSON array');
select ok(not exists(select 1 from public.students s join original_card_hash o using(id) where s.secret_hash<>o.secret_hash),'listing leaves old verifiers unchanged');

select is(public.create_student_with_login_card('93000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000005','Student C','cat','0042','v1.'||repeat('A',16)||'.'||repeat('B',27)),'93000000-0000-4000-8000-000000000003'::uuid,'service atomically creates student and encrypted card');
select ok((select secret_hash=public.hash_student_secret('0042',secret_hash) and secret_hash<>'0042' from public.students where id='93000000-0000-4000-8000-000000000003'),'new login verifier is bcrypt of original PIN');
select is((select pin_ciphertext from private.student_login_cards where student_id='93000000-0000-4000-8000-000000000003'),'v1.'||repeat('A',16)||'.'||repeat('B',27),'only encrypted envelope saved');
select throws_ok($$select public.create_student_with_login_card('93000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','Invalid','cat','0123','v1.'||repeat('A',16)||'.'||repeat('B',27))$$,'22023',null,'teacher identity cannot be provisioned as student');
select throws_ok($$select public.create_student_with_login_card('93000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000005','Invalid','cat','0123','plaintext')$$,'22023',null,'invalid envelope rejects complete creation');
select is((select count(*) from public.students where id='93000000-0000-4000-8000-000000000004'),0::bigint,'failed creation leaves no student');

select throws_ok($$select public.reset_student_login_card('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','9999','plaintext')$$,'22023',null,'malformed reset rejects both writes');
select is((select secret_hash from public.students where id='93000000-0000-4000-8000-000000000001'),(select secret_hash from original_card_hash where id='93000000-0000-4000-8000-000000000001'),'failed reset preserves existing PIN');
select is(public.reset_student_login_card('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002','9999','v1.'||repeat('A',16)||'.'||repeat('B',27)),false,'wrong class cannot reset student');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000004','0123','v1.'||repeat('C',16)||'.'||repeat('D',27)),false,'wrong auth identity cannot backfill');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003','9999','v1.'||repeat('C',16)||'.'||repeat('D',27)),false,'incorrect PIN cannot be backfilled');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003','0123','v1.'||repeat('C',16)||'.'||repeat('D',27)),true,'verified original numeric PIN can be recovered after login');
select is((select secret_hash from public.students where id='93000000-0000-4000-8000-000000000001'),(select secret_hash from original_card_hash where id='93000000-0000-4000-8000-000000000001'),'backfill never changes the original PIN hash');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003','0123','v1.'||repeat('E',16)||'.'||repeat('F',27)),false,'backfill never overwrites a saved card');
select is((select pin_ciphertext from private.student_login_cards where student_id='93000000-0000-4000-8000-000000000001'),'v1.'||repeat('C',16)||'.'||repeat('D',27),'repeated login leaves recoverable original unchanged');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000004','🍎⭐🚗','v1.'||repeat('C',16)||'.'||repeat('D',27)),false,'picture secrets are never converted to invented numeric PINs');

update public.students set failed_attempts=4,locked_until=clock_timestamp()+interval '1 minute' where id='93000000-0000-4000-8000-000000000001';
select is(public.reset_student_login_card('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','5678','v1.'||repeat('E',16)||'.'||repeat('F',27)),true,'explicit reset atomically updates both verifier and vault');
select ok((select secret_hash=public.hash_student_secret('5678',secret_hash) and failed_attempts=0 and locked_until is null from public.students where id='93000000-0000-4000-8000-000000000001'),'reset changes PIN and clears failed-login lock');
select is((select pin_ciphertext from private.student_login_cards where student_id='93000000-0000-4000-8000-000000000001'),'v1.'||repeat('E',16)||'.'||repeat('F',27),'reset updates saved envelope');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003','0123','v1.'||repeat('C',16)||'.'||repeat('D',27)),false,'late login backfill cannot restore a PIN superseded by reset');
update public.students set archived=true where id='93000000-0000-4000-8000-000000000003';
select is(jsonb_array_length(public.list_student_login_cards('92000000-0000-4000-8000-000000000001')),2,'archived student cards excluded');
update public.students set secret_hash=public.hash_student_secret('6666') where id='93000000-0000-4000-8000-000000000001';
select is((select count(*) from private.student_login_cards where student_id='93000000-0000-4000-8000-000000000001'),0::bigint,'a legacy direct verifier change invalidates stale saved PIN');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003','5678','v1.'||repeat('C',16)||'.'||repeat('D',27)),false,'invalidated old PIN cannot be restored');
select is(public.backfill_student_login_card('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003','6666','v1.'||repeat('C',16)||'.'||repeat('D',27)),true,'successful current PIN login can refill an invalidated card');

insert into public.students(id,class_id,display_name,secret_hash)
select ('94000000-0000-4000-8000-'||lpad(number::text,12,'0'))::uuid,
  '92000000-0000-4000-8000-000000000001','Bulk '||number,
  (select secret_hash from original_card_hash limit 1) from generate_series(1,1200) number;
select is(jsonb_array_length(public.list_student_login_cards('92000000-0000-4000-8000-000000000001')),1202,'listing includes every student beyond the default 1000-row API limit');
delete from public.students where id::text like '94000000-%';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select throws_ok($$select public.list_student_login_cards('92000000-0000-4000-8000-000000000001')$$,'42501',null,'owning teacher still needs authenticated audited Edge path');
select throws_ok($$select * from private.student_login_cards$$,'42501',null,'teacher cannot read vault table directly');
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000003","app_metadata":{"role":"student"}}',true);
select throws_ok($$select public.list_student_login_cards('92000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot enumerate class PINs');
select throws_ok($$select public.reset_student_login_card('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','1234','v1.'||repeat('A',16)||'.'||repeat('B',27))$$,'42501',null,'student cannot invoke reset service');
reset role;

delete from public.students where id='93000000-0000-4000-8000-000000000003';
select is((select count(*) from private.student_login_cards where student_id='93000000-0000-4000-8000-000000000003'),0::bigint,'deleting student removes encrypted card');
select * from finish();
rollback;
