begin;
select no_plan();

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('a1000000-0000-4000-8000-000000000001','review-teacher-a@example.invalid','{"role":"teacher"}','{"display_name":"Teacher A"}'),
 ('a1000000-0000-4000-8000-000000000002','review-teacher-b@example.invalid','{"role":"teacher"}','{"display_name":"Teacher B"}'),
 ('a1000000-0000-4000-8000-000000000003','review-student-a@example.invalid','{"role":"student"}','{"display_name":"Student A"}'),
 ('a1000000-0000-4000-8000-000000000004','review-student-b@example.invalid','{"role":"student"}','{"display_name":"Student B"}'),
 ('a1000000-0000-4000-8000-000000000005','review-student-peer@example.invalid','{"role":"student"}','{"display_name":"Student Peer"}');
update public.profiles set status='active' where id::text like 'a1000000-%';
insert into public.classes(id,owner_id,name,code) values
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','Review A','REVAAA'),
 ('a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','Review B','REVBBB');
insert into public.students(id,class_id,auth_user_id,display_name,secret_hash) values
 ('a3000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','Student A','test-only-hash'),
 ('a3000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000004','Student B','test-only-hash'),
 ('a3000000-0000-4000-8000-000000000003','a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000005','Student Peer','test-only-hash');
insert into public.lessons(id,owner_id,title) values
 ('a4000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','Review lesson A'),
 ('a4000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','Review lesson B');
insert into public.words(id,lesson_id,text,lang,pos,archived)
 select ('a5000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
   'a4000000-0000-4000-8000-000000000001', 'word'||i, 'en', i, i=5
 from generate_series(1,8) i;
insert into public.words(id,lesson_id,text,lang,pos) values
 ('a5000000-0000-4000-8000-000000000009','a4000000-0000-4000-8000-000000000002','other','en',0);
insert into public.assignments(id,class_id,lesson_id,created_by,active) values
 ('a6000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',true),
 ('a6000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',true),
 ('a6000000-0000-4000-8000-000000000003','a2000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',false),
 ('a6000000-0000-4000-8000-000000000004','a2000000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002',true);

-- Equal timestamps deliberately exercise the identity tie-breaker.
insert into public.attempts(student_id,assignment_id,word_id,correct,mistakes,hints,created_at) values
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',false,1,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',true,0,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000002',true,2,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000002','a5000000-0000-4000-8000-000000000002',true,0,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000003',true,0,1,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000004',false,1,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000004',false,1,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000002','a5000000-0000-4000-8000-000000000004',false,1,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000005',false,1,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000003','a5000000-0000-4000-8000-000000000006',false,1,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000008',false,1,0,'2020-01-01T00:00:00Z'),
 ('a3000000-0000-4000-8000-000000000002','a6000000-0000-4000-8000-000000000004','a5000000-0000-4000-8000-000000000009',false,1,0,'2020-01-01T00:00:00Z');
-- Old unresolved errors must not disappear beyond the dashboard's 2,000-attempt cap.
insert into public.attempts(student_id,assignment_id,word_id,correct,created_at)
 select 'a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',
   'a5000000-0000-4000-8000-000000000001',true,'2020-01-02T00:00:00Z'::timestamptz + i * interval '1 second'
 from generate_series(1,2001) i;

select ok((select relrowsecurity from pg_class where oid='public.difficult_word_reviews'::regclass),'request RLS enabled');
select ok(not has_table_privilege('anon','public.difficult_word_reviews','SELECT'),'anonymous cannot read requests');
select ok(not has_table_privilege('authenticated','public.difficult_word_reviews','INSERT'),'clients cannot insert requests');
select ok(not has_table_privilege('authenticated','public.difficult_word_reviews','UPDATE'),'clients cannot change requested words');
select ok(not has_table_privilege('authenticated','public.difficult_word_reviews','DELETE'),'clients cannot clear requests');
select ok(not has_function_privilege('anon','public.student_difficult_words()','EXECUTE'),'anonymous cannot read difficult words');
select ok(not has_function_privilege('anon','public.request_difficult_word_review(uuid)','EXECUTE'),'anonymous cannot request reviews');
select ok(not has_function_privilege('authenticated','public.difficult_words_for_student(uuid)','EXECUTE'),'internal cross-student reader is not exposed');
select ok(not has_function_privilege('authenticated','public.complete_difficult_word_review()','EXECUTE'),'completion trigger is not directly callable');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","app_metadata":{"role":"student"}}',true);
select is((select count(*) from public.student_difficult_words()),5::bigint,'latest failures, guided mistakes and hints are deduplicated across active assignments');
select is((select count(*) from public.student_difficult_words() where word_id='a5000000-0000-4000-8000-000000000001'),0::bigint,'later clean success with identical timestamp clears a past error');
select is((select count(*) from public.student_difficult_words() where word_id='a5000000-0000-4000-8000-000000000002'),1::bigint,'same word in another assignment does not erase its mistakes');
select is((select count(*) from public.student_difficult_words() where word_id='a5000000-0000-4000-8000-000000000003'),1::bigint,'correct answer needing a hint remains difficult');
select is((select count(*) from public.student_difficult_words() where word_id='a5000000-0000-4000-8000-000000000005'),0::bigint,'archived words excluded');
select is((select count(*) from public.student_difficult_words() where assignment_id='a6000000-0000-4000-8000-000000000003'),0::bigint,'inactive assignments excluded');
select is((select count(*) from public.student_difficult_words() where word_id='a5000000-0000-4000-8000-000000000007'),0::bigint,'unpracticed words are not marked difficult');
select is((select count(*) from public.student_difficult_words() where word_id='a5000000-0000-4000-8000-000000000008'),1::bigint,'full history includes unresolved errors older than 2000 attempts');
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot impersonate a teacher');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select throws_ok($$select public.student_difficult_words()$$,'42501',null,'teacher cannot use student reader');
select is(public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001'),'{"words":5,"assignments":2}'::jsonb,'teacher requests only own student actual difficult words');
select is((select count(*) from public.difficult_word_reviews),2::bigint,'owner can read both personal assignment requests');
select is(public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001')->>'words','5','repeated request replaces snapshot without duplicates');
select is((select count(*) from public.difficult_word_reviews),2::bigint,'repeated request remains one row per student and assignment');
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-000000000002')$$,'42501',null,'teacher cannot target another class');
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-999999999999')$$,'42501',null,'nonexistent student fails closed');
select is(public.request_difficult_word_review('a3000000-0000-4000-8000-000000000003'),'{"words":0,"assignments":0}'::jsonb,'student with no errors creates no requests');
reset role;
select is((select count(*) from public.audit_log where action='request_difficult_word_review' and target_id='a3000000-0000-4000-8000-000000000001'),2::bigint,'teacher actions are audited');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000002","app_metadata":{"role":"teacher"}}',true);
select is((select count(*) from public.difficult_word_reviews),0::bigint,'other teacher cannot read personalized requests');
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001')$$,'42501',null,'other teacher cannot replace a request');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000005","app_metadata":{"role":"student"}}',true);
select is((select count(*) from public.difficult_word_reviews),0::bigint,'classmate cannot see another student request');
select is((select count(*) from public.student_difficult_words()),0::bigint,'student reader never exposes classmate errors');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","app_metadata":{"role":"student"}}',true);
select is((select count(*) from public.difficult_word_reviews),2::bigint,'target student can read own requests despite classes RLS');
select lives_ok($$select public.submit_attempt('a5000000-0000-4000-8000-000000000002','a6000000-0000-4000-8000-000000000001','guided','word2',true,1,0,1000,'a7000000-0000-4000-8000-000000000001')$$,'guided correct answer with mistakes is saved normally');
select is((select cardinality(word_ids) from public.difficult_word_reviews where assignment_id='a6000000-0000-4000-8000-000000000001'),4,'mistakes keep requested word pending');
select lives_ok($$select public.submit_attempt('a5000000-0000-4000-8000-000000000002','a6000000-0000-4000-8000-000000000001','guided','word2',true,0,0,1000,'a7000000-0000-4000-8000-000000000002')$$,'clean retry is saved via original RPC');
select is((select cardinality(word_ids) from public.difficult_word_reviews where assignment_id='a6000000-0000-4000-8000-000000000001'),3,'clean success clears only the completed word');
select lives_ok($$select public.submit_attempt('a5000000-0000-4000-8000-000000000004','a6000000-0000-4000-8000-000000000002','guided','word4',true,0,0,1000,'a7000000-0000-4000-8000-000000000003')$$,'last requested word can be completed');
select is((select count(*) from public.difficult_word_reviews where assignment_id='a6000000-0000-4000-8000-000000000002'),0::bigint,'last completed word removes empty request');
select is((select cardinality(word_ids) from public.difficult_word_reviews where assignment_id='a6000000-0000-4000-8000-000000000001'),3,'completion in another assignment preserves this assignment request');
select lives_ok($$select public.submit_attempt('a5000000-0000-4000-8000-000000000002','a6000000-0000-4000-8000-000000000001','guided','word2',true,0,0,1000,'a7000000-0000-4000-8000-000000000002')$$,'idempotent redelivery remains accepted');
select is((select cardinality(word_ids) from public.difficult_word_reviews where assignment_id='a6000000-0000-4000-8000-000000000001'),3,'redelivered attempt cannot clear another word');
select throws_ok($$insert into public.difficult_word_reviews(student_id,assignment_id,word_ids,requested_by) values ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',array['a5000000-0000-4000-8000-000000000001'::uuid],'a1000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot forge a teacher request directly');
reset role;

insert into public.attempts(student_id,assignment_id,word_id,correct,created_at) values
 ('a3000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000003',true,'2020-01-01T00:00:00Z');
select is((select cardinality(word_ids) from public.difficult_word_reviews where student_id='a3000000-0000-4000-8000-000000000001' and assignment_id='a6000000-0000-4000-8000-000000000001'),3,'backfilled historical clean attempt cannot complete a newer request');

-- Availability changes must immediately stop both new requests and request reads.
update public.profiles set status='suspended' where id='a1000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","app_metadata":{"role":"student"}}',true);
select throws_ok($$select public.student_difficult_words()$$,'42501',null,'suspended student cannot read retry data');
select is((select count(*) from public.difficult_word_reviews),0::bigint,'suspended student cannot read pending requests');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001')$$,'42501',null,'teacher cannot assign to suspended student');
reset role;
update public.profiles set status='active' where id='a1000000-0000-4000-8000-000000000003';
update public.students set archived=true where id='a3000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001')$$,'42501',null,'archived student cannot be assigned a review');
select is((select count(*) from public.difficult_word_reviews),0::bigint,'archived student requests hidden from teacher');
reset role;
update public.students set archived=false where id='a3000000-0000-4000-8000-000000000001';
update public.classes set archived=true where id='a2000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001')$$,'42501',null,'archived class cannot be assigned a review');
select is((select count(*) from public.difficult_word_reviews),0::bigint,'archived class requests hidden');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","app_metadata":{"role":"student"}}',true);
select throws_ok($$select public.student_difficult_words()$$,'42501',null,'archived class student cannot read retry data');
reset role;
update public.classes set archived=false where id='a2000000-0000-4000-8000-000000000001';
update public.profiles set status='suspended' where id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select throws_ok($$select public.request_difficult_word_review('a3000000-0000-4000-8000-000000000001')$$,'42501',null,'suspended teacher cannot create reviews');
select is((select count(*) from public.difficult_word_reviews),0::bigint,'suspended teacher cannot read requests');
reset role;

select * from finish();
rollback;
