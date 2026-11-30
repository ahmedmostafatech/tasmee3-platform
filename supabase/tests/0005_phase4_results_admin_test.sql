begin;
select no_plan();

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('41000000-0000-4000-8000-000000000001','phase4-admin@example.invalid','{"role":"super_admin"}','{"display_name":"Phase 4 Admin"}'),
 ('41000000-0000-4000-8000-000000000002','phase4-teacher-a@example.invalid','{"role":"teacher"}','{"display_name":"Teacher A"}'),
 ('41000000-0000-4000-8000-000000000003','phase4-teacher-b@example.invalid','{"role":"teacher"}','{"display_name":"Teacher B"}'),
 ('41000000-0000-4000-8000-000000000004','phase4-student-a@example.invalid','{"role":"student"}','{"display_name":"Student A"}'),
 ('41000000-0000-4000-8000-000000000005','phase4-student-b@example.invalid','{"role":"student"}','{"display_name":"Student B"}');
update public.profiles set status='active' where id::text like '41000000-%';
insert into public.classes(id,owner_id,name,code) values
 ('42000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000002','Results A','P4AAAA'),
 ('42000000-0000-4000-8000-000000000002','41000000-0000-4000-8000-000000000003','Results B','P4BBBB'),
 ('42000000-0000-4000-8000-000000000003','41000000-0000-4000-8000-000000000002','Empty class','P4CCCC');
insert into public.students(id,class_id,auth_user_id,display_name,secret_hash) values
 ('43000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000004','Student A',public.hash_student_secret('1234')),
 ('43000000-0000-4000-8000-000000000002','42000000-0000-4000-8000-000000000002','41000000-0000-4000-8000-000000000005','Student B',public.hash_student_secret('1234')),
 ('43000000-0000-4000-8000-000000000003','42000000-0000-4000-8000-000000000001',null,'Student C',public.hash_student_secret('1234'));
insert into public.lessons(id,owner_id,title) values
 ('44000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000002','Results lesson A'),
 ('44000000-0000-4000-8000-000000000002','41000000-0000-4000-8000-000000000003','Results lesson B');
insert into public.words(id,lesson_id,text,lang,pos) values
 ('45000000-0000-4000-8000-000000000001','44000000-0000-4000-8000-000000000001','أب','ar',0),
 ('45000000-0000-4000-8000-000000000002','44000000-0000-4000-8000-000000000001','cat','en',1),
 ('45000000-0000-4000-8000-000000000003','44000000-0000-4000-8000-000000000002','dog','en',0),
 ('45000000-0000-4000-8000-000000000004','44000000-0000-4000-8000-000000000001','zero attempts','en',2);
insert into public.assignments(id,class_id,lesson_id,created_by) values
 ('46000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001','44000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000002'),
 ('46000000-0000-4000-8000-000000000002','42000000-0000-4000-8000-000000000002','44000000-0000-4000-8000-000000000002','41000000-0000-4000-8000-000000000003');
insert into public.attempts(student_id,word_id,assignment_id,typed,correct,mistakes,hints,ms,created_at) values
 ('43000000-0000-4000-8000-000000000001','45000000-0000-4000-8000-000000000001','46000000-0000-4000-8000-000000000001','أب',true,0,0,1000,now()-interval '1 minute'),
 ('43000000-0000-4000-8000-000000000001','45000000-0000-4000-8000-000000000002','46000000-0000-4000-8000-000000000001','bat',false,1,0,2000,now()-interval '2 minutes'),
 ('43000000-0000-4000-8000-000000000003','45000000-0000-4000-8000-000000000002','46000000-0000-4000-8000-000000000001','cat',true,0,0,3000,now()-interval '1 day'),
 ('43000000-0000-4000-8000-000000000002','45000000-0000-4000-8000-000000000003','46000000-0000-4000-8000-000000000002','dog',true,0,0,4000,now()-interval '3 minutes');

select ok(exists(select 1 from public.lessons where title='Family words' and is_template and template_published),'Family words template is seeded for first admin');
select ok(not has_function_privilege('anon','public.admin_read(text,text,integer,integer,jsonb)','EXECUTE'),'anon cannot invoke admin read');
select ok(not has_function_privilege('anon','public.admin_mutate(text,uuid,jsonb,text)','EXECUTE'),'anon cannot invoke admin mutations');
select ok(not has_function_privilege('authenticated','public.write_server_audit(uuid,text,text,text,text,jsonb)','EXECUTE'),'clients cannot forge server audit events');
select ok(not has_function_privilege('authenticated','public.consume_admin_rate(uuid)','EXECUTE'),'clients cannot alter administrative rate counters');
select ok(public.admin_has_linked_students('41000000-0000-4000-8000-000000000002'),'teacher deletion guard sees linked students across all classes');
select ok(not has_function_privilege('authenticated','public.admin_has_linked_students(uuid)','EXECUTE'),'teacher deletion guard is service-only');
select ok(not has_function_privilege('authenticated','public.purge_archived_attempts()','EXECUTE'),'clients cannot invoke retention cleanup');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"41000000-0000-4000-8000-000000000004","app_metadata":{"role":"student"},"user_metadata":{"role":"super_admin"},"aal":"aal2"}',true);
select throws_ok(format('select public.admin_read(%L)',section),'42501',null,'student denied admin section '||section)
from unnest(array['overview','teachers','classes','students','content','words','audit','settings','health']) sections(section);
select throws_ok($$select public.admin_mutate('archive_class','42000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot invoke an admin mutation');
select throws_ok($$select public.teacher_results('42000000-0000-4000-8000-000000000001')$$,'42501',null,'student cannot access teacher results');
with changed as (update public.profiles set status='active',role='super_admin' where id=auth.uid() returning id)
select is((select count(*) from changed),0::bigint,'student cannot approve self or change role');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"41000000-0000-4000-8000-000000000002","app_metadata":{"role":"teacher"},"aal":"aal2"}',true);
select throws_ok(format('select public.admin_read(%L)',section),'42501',null,'teacher denied admin section '||section)
from unnest(array['overview','teachers','classes','students','content','words','audit','settings','health']) sections(section);
select set_config('phase4.results',public.teacher_results('42000000-0000-4000-8000-000000000001')::text,true);
select is((current_setting('phase4.results')::jsonb->>'total_attempts')::integer,3,'teacher results count matches raw seeded attempts');
select is((current_setting('phase4.results')::jsonb->'summary'->>'correct')::integer,2,'teacher accuracy numerator matches raw attempts');
select is((current_setting('phase4.results')::jsonb->'summary'->>'participants')::integer,2,'teacher participation counts distinct students');
select is((current_setting('phase4.results')::jsonb->'summary'->>'total_ms')::integer,6000,'teacher time sums the raw attempt durations');
select is(jsonb_array_length(current_setting('phase4.results')::jsonb->'words'),3,'zero-attempt assigned words are included');
select is(jsonb_array_length(current_setting('phase4.results')::jsonb->'students'),2,'class roster includes students without auth accounts');
select is(jsonb_array_length(public.teacher_results('42000000-0000-4000-8000-000000000001',now()-interval '30 days',now(),null,1,0)->'attempts'),1,'results are paginated');
select is((public.teacher_results('42000000-0000-4000-8000-000000000001',now()-interval '30 days',now(),null,1,0)->>'truncated')::boolean,true,'more result pages are explicitly reported');
select throws_ok($$select public.teacher_results('42000000-0000-4000-8000-000000000002')$$,'42501',null,'teacher cannot read another teacher class');
select throws_ok($$select public.teacher_results('42000000-0000-4000-8000-000000000001',now(),now()-interval '1 day')$$,'22023',null,'invalid result date range rejected');
select throws_ok($$select public.teacher_results('42000000-0000-4000-8000-000000000001',now()-interval '30 days',now(),'43000000-0000-4000-8000-000000000002')$$,'42501',null,'cross-class student filter is rejected');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"41000000-0000-4000-8000-000000000001","app_metadata":{"role":"super_admin"},"aal":"aal1"}',true);
select is(public.is_admin(),false,'admin without MFA is denied');
select throws_ok(format('select public.admin_read(%L)',section),'42501',null,'aal1 admin denied section '||section)
from unnest(array['overview','teachers','classes','students','content','words','audit','settings','health']) sections(section);
select is((select count(*) from public.classes),0::bigint,'aal1 admin cannot bypass RPC using direct class select');
select is((select count(*) from public.lessons),0::bigint,'aal1 admin cannot read even own template directly');
select throws_ok($$select public.regenerate_class_code('42000000-0000-4000-8000-000000000001')$$,'42501',null,'legacy teacher helper is not an admin mutation bypass');
select throws_ok($$insert into storage.objects(bucket_id,name) values ('word-media','41000000-0000-4000-8000-000000000001/phase4-admin.png')$$,'42501',null,'aal1 admin cannot write word media');
select throws_ok($$select public.admin_mutate('archive_class','42000000-0000-4000-8000-000000000001')$$,'42501',null,'aal1 admin cannot mutate');
select set_config('request.jwt.claims','{"sub":"41000000-0000-4000-8000-000000000001","app_metadata":{"role":"super_admin"},"aal":"aal2"}',true);
select is(public.is_admin(),true,'active aal2 admin is accepted');
select set_config('phase4.overview',public.admin_read('overview')::text,true);
select is((current_setting('phase4.overview')::jsonb->'kpis'->>'teachers')::bigint,(select count(*) from public.profiles where role='teacher'),'teacher KPI matches SQL cross-check');
select is((current_setting('phase4.overview')::jsonb->'kpis'->>'classes')::bigint,(select count(*) from public.classes where not archived),'class KPI matches SQL cross-check');
select is((current_setting('phase4.overview')::jsonb->'kpis'->>'students')::bigint,(select count(*) from public.students where not archived),'student KPI matches SQL cross-check');
select is((current_setting('phase4.overview')::jsonb->'kpis'->>'attempts_7d')::bigint,(select count(*) from public.attempts where created_at >= (date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')-interval '6 days'),'7-day attempt KPI matches SQL cross-check');
select is(jsonb_array_length(current_setting('phase4.overview')::jsonb->'activity'),14,'activity series includes every day including zeroes');
select lives_ok(format('select public.admin_read(%L)',section),'aal2 admin can read section '||section)
from unnest(array['teachers','classes','students','content','words','audit','settings','health']) sections(section);
select is((public.admin_read('health')->>'logs_available')::boolean,false,'health does not fabricate access to provider function logs');
with changed as (update public.classes set archived=true where id='42000000-0000-4000-8000-000000000001' returning id)
select is((select count(*) from changed),0::bigint,'even an admin must use audited mutation RPC');
with changed as (update public.profiles set status='suspended' where id='41000000-0000-4000-8000-000000000002' returning id)
select is((select count(*) from changed),0::bigint,'admin cannot bypass audited profile management');
with changed as (update public.feature_flags set enabled=false where key='join_open' returning key)
select is((select count(*) from changed),0::bigint,'admin settings writes must use the audited RPC');
with changed as (update public.lessons set title='unlogged' where id='44000000-0000-4000-8000-000000000001' returning id)
select is((select count(*) from changed),0::bigint,'admin cannot modify lessons without an audit entry');
with changed as (update public.words set text='unlogged' where id='45000000-0000-4000-8000-000000000001' returning id)
select is((select count(*) from changed),0::bigint,'admin cannot modify teacher words directly');
with changed as (update public.assignments set active=false where id='46000000-0000-4000-8000-000000000001' returning id)
select is((select count(*) from changed),0::bigint,'admin cannot modify assignments directly');
select public.admin_mutate('archive_class','42000000-0000-4000-8000-000000000001');
select public.admin_mutate('restore_class','42000000-0000-4000-8000-000000000001');
select public.admin_mutate('archive_student','43000000-0000-4000-8000-000000000001');
select public.admin_mutate('restore_student','43000000-0000-4000-8000-000000000001');
select throws_ok($$select public.admin_mutate('delete_class','42000000-0000-4000-8000-000000000003','{}','wrong')$$,'22023',null,'class deletion requires matching typed confirmation');
select public.admin_mutate('delete_class','42000000-0000-4000-8000-000000000003','{}','Empty class');
select set_config('phase4.template_id',(public.admin_mutate('save_template',null,'{"title":"Phase4 test template","description":"Seeded test","words":[{"text":"family","lang":"en","hint":"Family","emoji":"👪"}]}')->>'id'),true);
select public.admin_mutate('publish_template',current_setting('phase4.template_id')::uuid);
select public.admin_mutate('unpublish_template',current_setting('phase4.template_id')::uuid);
select public.admin_mutate('save_template',current_setting('phase4.template_id')::uuid,'{"title":"Phase4 updated template","words":[{"text":"أم","lang":"ar"}]}');
select throws_ok(format('select public.admin_mutate(%L,%L::uuid,%L,%L)','delete_template',current_setting('phase4.template_id'),'{}','wrong'),'22023',null,'template deletion requires title confirmation');
select public.admin_mutate('delete_template',current_setting('phase4.template_id')::uuid,'{}','Phase4 updated template');
select throws_ok($$select public.admin_mutate('save_settings',null,'{"flags":[{"key":"retention_days","enabled":true,"meta":{"value":1}}]}')$$,'22023',null,'unsafe retention value rejected');
select throws_ok($$select public.admin_mutate('save_settings',null,'{}')$$,'22023',null,'missing settings input rejected');
select public.admin_mutate('save_settings',null,'{"flags":[{"key":"support_contact","enabled":true,"meta":{"text":"Ask your school administrator"}},{"key":"join_open","enabled":false,"meta":{}}]}');
select ok(exists(select 1 from public.audit_log where actor_id=auth.uid() and action=expected.action),'audit entry exists for '||expected.action)
from unnest(array['archive_class','restore_class','archive_student','restore_student','delete_class','save_template','publish_template','unpublish_template','delete_template','save_settings']) expected(action);
select is((public.admin_read('settings')->'items' @> '[{"key":"support_contact","meta":{"text":"Ask your school administrator"}}]'),true,'settings are persisted');
reset role;

select is(public.verify_student_secret('P4AAAA','43000000-0000-4000-8000-000000000001','1234'),null::uuid,'global join flag is enforced during credential verification');
insert into public.attempts(student_id,word_id,assignment_id,typed,correct,created_at)
values('43000000-0000-4000-8000-000000000001','45000000-0000-4000-8000-000000000001','46000000-0000-4000-8000-000000000001','old',false,now()-interval '400 days');
update public.classes set archived=true where id='42000000-0000-4000-8000-000000000001';
select public.purge_archived_attempts();
select is((select count(*) from public.attempts where student_id='43000000-0000-4000-8000-000000000001' and typed='old'),0::bigint,'retention removes old attempts from archived classes');
select is((select count(*) from public.attempts where student_id='43000000-0000-4000-8000-000000000001'),2::bigint,'retention preserves recent attempts');
update public.profiles set status='suspended' where id='41000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"41000000-0000-4000-8000-000000000001","app_metadata":{"role":"super_admin"},"aal":"aal2"}',true);
select throws_ok($$select public.admin_read('overview')$$,'42501',null,'suspended admin is denied despite aal2');
reset role;
select * from finish();
rollback;
