begin;
select plan(6);

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('61000000-0000-4000-8000-000000000001','pending-teacher@example.invalid','{"role":"teacher"}','{"display_name":"Pending Teacher"}'),
 ('61000000-0000-4000-8000-000000000002','suspended-student@example.invalid','{"role":"student"}','{"display_name":"Suspended Student"}');

insert into auth.users(id,email,raw_app_meta_data,email_confirmed_at)
 values('61000000-0000-4000-8000-000000000003','direct-teacher@example.invalid','{"role":"teacher"}',now());
select is((select status from public.profiles where id='61000000-0000-4000-8000-000000000003'),'active'::text,
  'administrator-created confirmed teacher is active immediately');
update public.profiles set status='suspended' where id='61000000-0000-4000-8000-000000000003';
update auth.users set email_confirmed_at=null where id='61000000-0000-4000-8000-000000000003';
update auth.users set email_confirmed_at=now() where id='61000000-0000-4000-8000-000000000003';
select is((select status from public.profiles where id='61000000-0000-4000-8000-000000000003'),'suspended'::text,
  'confirmation never reactivates a suspended teacher');

select is((select status from public.profiles where id='61000000-0000-4000-8000-000000000001'),'pending'::text,
  'legacy unconfirmed teacher waits for email confirmation');
update auth.users set email_confirmed_at=now() where id='61000000-0000-4000-8000-000000000001';
select is((select status from public.profiles where id='61000000-0000-4000-8000-000000000001'),'active'::text,
  'confirmed teacher becomes active without administrator approval');
select is((select role from public.profiles where id='61000000-0000-4000-8000-000000000001'),'teacher'::text,
  'confirmation does not change the teacher role');
update public.profiles set status='suspended' where id='61000000-0000-4000-8000-000000000002';
update auth.users set email_confirmed_at=now() where id='61000000-0000-4000-8000-000000000002';
select is((select status from public.profiles where id='61000000-0000-4000-8000-000000000002'),'suspended'::text,
  'email confirmation does not activate non-teacher accounts');

select * from finish();
rollback;
