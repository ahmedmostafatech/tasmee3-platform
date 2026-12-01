begin;
select no_plan();

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('81000000-0000-4000-8000-000000000001','controls-teacher-a@example.invalid','{"role":"teacher"}','{"display_name":"Teacher A"}'),
 ('81000000-0000-4000-8000-000000000002','controls-teacher-b@example.invalid','{"role":"teacher"}','{"display_name":"Teacher B"}'),
 ('81000000-0000-4000-8000-000000000003','controls-student-a@example.invalid','{"role":"student"}','{"display_name":"Student A"}'),
 ('81000000-0000-4000-8000-000000000004','controls-student-b@example.invalid','{"role":"student"}','{"display_name":"Student B"}');
update public.profiles set status='active' where id::text like '81000000-%';
insert into public.classes(id,owner_id,name,code) values
 ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','Controls A','CTRAAA'),
 ('82000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000002','Controls B','CTRBBB');
insert into public.students(id,class_id,auth_user_id,display_name,secret_hash) values
 ('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000003','Student A',public.hash_student_secret('1234')),
 ('83000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000004','Student B',public.hash_student_secret('1234'));
insert into public.lessons(id,owner_id,title) values
 ('84000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','Controls lesson A'),
 ('84000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000002','Controls lesson B');
insert into public.words(id,lesson_id,text,lang,pos) values
 ('85000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001','cat','en',0),
 ('85000000-0000-4000-8000-000000000002','84000000-0000-4000-8000-000000000001','dog','en',1),
 ('85000000-0000-4000-8000-000000000003','84000000-0000-4000-8000-000000000002','book','en',0);
insert into public.assignments(id,class_id,lesson_id,created_by) values
 ('86000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001'),
 ('86000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000002','84000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000002');
insert into public.attempts(student_id,word_id,assignment_id,typed,correct) values
 ('83000000-0000-4000-8000-000000000001','85000000-0000-4000-8000-000000000002','86000000-0000-4000-8000-000000000001','dog',true);

select ok(public.valid_practice_settings('{"allow_hints":false,"exam_attempts":1,"letter_mode":"custom","custom_letters":"abc"}'),'supported settings accepted');
select ok(not public.valid_practice_settings('{"allow_hints":"false"}'),'boolean strings rejected');
select ok(not public.valid_practice_settings('{"letter_mode":null}'),'null letter mode rejected');
select ok(not public.valid_practice_settings('{"exam_attempts":9}'),'unbounded exam attempts rejected');
select ok(not public.valid_practice_settings('{"unknown":true}'),'unknown settings rejected');
select ok(not has_function_privilege('anon','public.save_lesson(uuid,text,text,jsonb,jsonb)','EXECUTE'),'anonymous cannot edit lessons');
select ok(not has_table_privilege('authenticated','public.practice_progress','INSERT'),'client cannot forge raw progress rows');
select ok((select relrowsecurity from pg_class where oid='public.practice_progress'::regclass),'progress RLS enabled');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select lives_ok($$select public.save_lesson('84000000-0000-4000-8000-000000000001','Edited lesson','','{"allow_hints":false}',
 '[{"id":"85000000-0000-4000-8000-000000000001","text":"cat","lang":"en","hint":"","emoji":""}]')$$,'teacher saves optional fields without deleting historical words');
select is((select count(*) from public.attempts where word_id='85000000-0000-4000-8000-000000000002'),1::bigint,'editing preserves attempts for removed words');
select is((select archived from public.words where id='85000000-0000-4000-8000-000000000002'),true,'removed word archived');
select throws_ok($$select public.save_lesson('84000000-0000-4000-8000-000000000002','Forbidden','','{}','[{"text":"cat","lang":"en"}]')$$,'42501',null,'teacher cannot change another lesson');
select throws_ok($$select public.save_lesson('84000000-0000-4000-8000-000000000001','Must roll back','','{}','[{"text":"","lang":"en"}]')$$,'22023',null,'bad word rejects entire save');
select is((select title from public.lessons where id='84000000-0000-4000-8000-000000000001'),'Edited lesson','failed save rolls back metadata');
select throws_ok($$select public.save_lesson('84000000-0000-4000-8000-000000000001','Bad ID','','{}','[{"id":"85000000-0000-4000-8000-000000000003","text":"book","lang":"en"}]')$$,'42501',null,'foreign word ID cannot be attached to own lesson');
select throws_ok($$select public.save_lesson('84000000-0000-4000-8000-000000000001','Duplicate','','{}','[{"id":"85000000-0000-4000-8000-000000000001","text":"cat","lang":"en"},{"id":"85000000-0000-4000-8000-000000000001","text":"cat","lang":"en"}]')$$,'22023',null,'duplicate word IDs rejected');
select throws_ok($$select public.save_lesson('84000000-0000-4000-8000-000000000001','Bad media','','{}','[{"text":"cat","lang":"en","image_path":"https://user:pass@host.example/image.png"}]')$$,'22023',null,'media URLs with credentials rejected');
select throws_ok($$select public.classroom_live_snapshot('82000000-0000-4000-8000-000000000002')$$,'42501',null,'teacher cannot monitor another class');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000003","app_metadata":{"role":"student"}}',true);
select lives_ok($$select public.report_practice_progress('86000000-0000-4000-8000-000000000001','85000000-0000-4000-8000-000000000001','87000000-0000-4000-8000-000000000001',0,1,0,'answering',1,'{"letter_hint":1,"listen":2,"slow_listen":0,"microphone":0}',0)$$,'student reports assigned word and used aids');
select is((select count(*) from public.practice_progress),0::bigint,'student cannot read monitoring rows');
select throws_ok($$select public.classroom_live_snapshot('82000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot monitor peers');
select throws_ok($$select public.report_practice_progress('86000000-0000-4000-8000-000000000002','85000000-0000-4000-8000-000000000003','87000000-0000-4000-8000-000000000001',0,1,0,'answering',0,'{}',0)$$,'42501',null,'student cannot report foreign assignment');
select throws_ok($$select public.report_practice_progress('86000000-0000-4000-8000-000000000001','85000000-0000-4000-8000-000000000001','87000000-0000-4000-8000-000000000001',0,1,0,'answering',0,'{"listen":-1}',0)$$,'22023',null,'negative help counters rejected');
select throws_ok($$select public.save_lesson(null,'Student lesson','','{}','[{"text":"cat","lang":"en"}]')$$,'42501',null,'student cannot author lessons');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select is(jsonb_array_length(public.classroom_live_snapshot('82000000-0000-4000-8000-000000000001')->'progress'),1,'owner sees current student session');
select is(public.classroom_live_snapshot('82000000-0000-4000-8000-000000000001')->'progress'->0->'help_counts'->>'listen','2','monitor includes specific aid counts');
select is((select count(*) from public.practice_progress),1::bigint,'RLS owner sees own class progress');
select lives_ok($$select public.save_lesson('84000000-0000-4000-8000-000000000001','Changed spelling','','{}','[{"id":"85000000-0000-4000-8000-000000000001","text":"lion","lang":"en"}]')$$,'spelling change saves a new word version');
select is((select text from public.words where id='85000000-0000-4000-8000-000000000001'),'cat','historical word text remains unchanged');
select is((select count(*) from public.words where lesson_id='84000000-0000-4000-8000-000000000001' and text='lion' and not archived),1::bigint,'new word version appears in active lesson');
reset role;
update public.profiles set status='suspended' where id='81000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","app_metadata":{"role":"teacher"}}',true);
select throws_ok($$select public.classroom_live_snapshot('82000000-0000-4000-8000-000000000001')$$,'42501',null,'suspended teacher cannot monitor previous class');
reset role;
select * from finish();
rollback;
