-- Behavioral policy/authentication tests; the transaction never persists fixtures.
begin;
select no_plan();

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('a0000000-0000-4000-8000-000000000001','phase3-teacher-a@example.invalid','{"role":"teacher"}','{"display_name":"Teacher A"}'),
 ('a0000000-0000-4000-8000-000000000002','phase3-teacher-b@example.invalid','{"role":"teacher"}','{"display_name":"Teacher B"}'),
 ('a0000000-0000-4000-8000-000000000003','phase3-student-a@example.invalid','{"role":"student"}','{"display_name":"Student A"}'),
 ('a0000000-0000-4000-8000-000000000004','phase3-student-b@example.invalid','{"role":"student"}','{"display_name":"Student B"}');
update public.profiles set status = 'active' where id::text like 'a0000000-%';
insert into public.classes(id,owner_id,name,code) values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','Class A','ABC234'),
 ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002','Class B','XYZ567');
insert into public.students(id,class_id,auth_user_id,display_name,secret_hash) values
 ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003','Student A',public.hash_student_secret('🍎⭐🚗')),
 ('c0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000004','Student B',public.hash_student_secret('🍎⭐🚗'));
insert into public.lessons(id,owner_id,title) values
 ('d0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','Lesson A'),
 ('d0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002','Lesson B'),
 ('d0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003','Legacy student-owned lesson');
insert into storage.objects(bucket_id,name) values ('word-media','a0000000-0000-4000-8000-000000000003/legacy-student.png');
insert into public.words(id,lesson_id,text,lang) values
 ('e0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001','أسد','ar'),
 ('e0000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002','dog','en');
insert into public.assignments(id,class_id,lesson_id,created_by) values
 ('f0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001'),
 ('f0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002');

select is(public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','🍎⭐🚗'),
  'a0000000-0000-4000-8000-000000000003'::uuid,'correct picture secret verifies');
select is(public.verify_student_secret('XYZ567','c0000000-0000-4000-8000-000000000001','🍎⭐🚗'),null::uuid,'wrong class is denied');
select public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','wrong') from generate_series(1,5);
select is((select failed_attempts from public.students where id = 'c0000000-0000-4000-8000-000000000001'),5,'fifth failure is recorded atomically');
select ok((select locked_until > now() + interval '9 minutes' from public.students where id = 'c0000000-0000-4000-8000-000000000001'),'fifth failure locks for ten minutes');
select is(public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','🍎⭐🚗'),null::uuid,'correct secret is also denied during lockout');
update public.students set locked_until = now() - interval '1 second' where id = 'c0000000-0000-4000-8000-000000000001';
select is(public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','wrong'),null::uuid,'expired lockout accepts another attempt');
select is((select failed_attempts from public.students where id = 'c0000000-0000-4000-8000-000000000001'),1,'expired lockout starts a new failure window');
select is(public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','🍎⭐🚗'),
  'a0000000-0000-4000-8000-000000000003'::uuid,'correct secret works after lockout expires');
update public.classes set join_open = false where code = 'ABC234';
select is(public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','🍎⭐🚗'),null::uuid,'closed class denies login');
update public.classes set join_open = true where code = 'ABC234';
select ok(bool_and(public.consume_student_auth_rate('student-auth:' || repeat('a',64)))) from generate_series(1,30);
select is(public.consume_student_auth_rate('student-auth:' || repeat('a',64)),false,'31st IP request is rejected');

select is(public.normalize_answer('أَسَـد','ar',false),'اسد','Arabic normalization agrees with client');
select isnt(public.normalize_answer('ة','ar',true),public.normalize_answer('ه','ar',true),'strict Arabic preserves letter distinctions');

set local role anon;
select throws_ok($$select public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','🍎⭐🚗')$$,'42501',null,'anon cannot call credential RPC');
select throws_ok($$select public.consume_student_auth_rate('x')$$,'42501',null,'anon cannot manipulate rate limit counters');
select throws_ok($$select * from public.students$$,'42501',null,'anon cannot read roster tables');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a0000000-0000-4000-8000-000000000003","app_metadata":{"role":"student"}}',true);
select is((select count(*) from public.students),1::bigint,'student sees only own safe profile columns');
select throws_ok($$select secret_hash from public.students$$,'42501',null,'student cannot read picture password hashes');
select throws_ok($$select public.hash_student_secret('x')$$,'42501',null,'student cannot use credential hash service');
select throws_ok($$select public.verify_student_secret('ABC234','c0000000-0000-4000-8000-000000000001','x')$$,'42501',null,'student cannot bypass edge rate limiting');
select is((select count(*) from public.assignments),1::bigint,'student sees own active assignments only');
select is((select count(*) from public.words),1::bigint,'student sees only assigned words');
select throws_ok($$insert into public.classes(owner_id,name) values ('a0000000-0000-4000-8000-000000000003','Forbidden')$$,'42501',null,'student cannot create a teacher class');
select throws_ok($$insert into public.lessons(owner_id,title) values ('a0000000-0000-4000-8000-000000000003','Forbidden')$$,'42501',null,'student cannot create teacher lessons');
select throws_ok($$insert into public.words(lesson_id,text) values ('d0000000-0000-4000-8000-000000000003','Forbidden')$$,'42501',null,'student cannot write words even in a legacy owned lesson');
select throws_ok($$insert into public.attempts(student_id,word_id,assignment_id,typed,correct) values ('c0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','x',true)$$,'42501',null,'direct attempt insert is forbidden');
select throws_ok($$select public.submit_attempt('e0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000002','guided','dog',true,0,0,100,'90000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot submit another class assignment');
select throws_ok($$select public.submit_attempt('e0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','exam','اسد',true,0,0,100,'90000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot override assignment mode');
select lives_ok($$select public.submit_attempt('e0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','guided','اسد',false,0,0,100,'90000000-0000-4000-8000-000000000001')$$,'valid assignment attempt accepted');
select is((select correct from public.attempts limit 1),true,'server computes correctness instead of trusting client flag');
select lives_ok($$select public.submit_attempt('e0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','guided','اسد',true,0,0,100,'90000000-0000-4000-8000-000000000001')$$,'retry is safely acknowledged');
select is((select count(*) from public.attempts),1::bigint,'retry creates exactly one attempt');
select is((select box from public.mastery limit 1),1,'retry does not advance mastery twice');
select throws_ok($$insert into public.mastery(student_id,word_id) values ('c0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002')$$,'42501',null,'student cannot write mastery directly');
select is((select count(*) from public.audit_log),0::bigint,'student cannot read audit events');
select throws_ok($$insert into storage.objects(bucket_id,name) values ('word-media','a0000000-0000-4000-8000-000000000003/student.png')$$,'42501',null,'student cannot upload teacher media');
with updated as (update storage.objects set metadata = '{"test":true}' where name = 'a0000000-0000-4000-8000-000000000003/legacy-student.png' returning id)
select is((select count(*) from updated),0::bigint,'student cannot update a legacy owned media object');
with deleted as (delete from storage.objects where name = 'a0000000-0000-4000-8000-000000000003/legacy-student.png' returning id)
select is((select count(*) from deleted),0::bigint,'student cannot delete a legacy owned media object');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a0000000-0000-4000-8000-000000000004","app_metadata":{"role":"student"}}',true);
select is((select count(*) from public.attempts),0::bigint,'other student cannot see attempts');
select is((select count(*) from public.mastery),0::bigint,'other student cannot see mastery');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a0000000-0000-4000-8000-000000000002","app_metadata":{"role":"teacher"}}',true);
select is((select count(*) from public.attempts),0::bigint,'other teacher cannot see attempts');
select is((select count(*) from public.classes),1::bigint,'teacher sees only own class');
select lives_ok($$insert into public.words(lesson_id,text) values ('d0000000-0000-4000-8000-000000000002','allowed')$$,'teacher can still add own lesson words');
select lives_ok($$insert into storage.objects(bucket_id,name) values ('word-media','a0000000-0000-4000-8000-000000000002/teacher.png')$$,'teacher can upload into own media folder');
with updated as (update storage.objects set metadata = '{"test":true}' where name = 'a0000000-0000-4000-8000-000000000002/teacher.png' returning id)
select is((select count(*) from updated),1::bigint,'teacher can update own media');
with deleted as (delete from storage.objects where name = 'a0000000-0000-4000-8000-000000000002/teacher.png' returning id)
select is((select count(*) from deleted),1::bigint,'teacher can delete own media');
select throws_ok($$select public.submit_attempt('e0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','guided','اسد',true,0,0,100,'90000000-0000-4000-8000-000000000002')$$,'42501',null,'teacher cannot impersonate a student attempt');
reset role;
select * from finish();
rollback;
