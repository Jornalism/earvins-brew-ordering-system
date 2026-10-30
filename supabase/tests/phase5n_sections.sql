-- Appended after menu_sections.sql in the same disposable rollback transaction.
update public.user_roles set role='developer'where user_id=current_setting('earvins.section_user')::uuid;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.section_user'),'role','authenticated','aal','aal2')::text,true);
set local role authenticated;
select public.manage_menu_section('babb0010-0000-4000-8000-000000000001','LOCAL renamed fixture',999,false,(select updated_at from public.menu_sections where id='babb0010-0000-4000-8000-000000000001'));
select pg_temp.ok((select name='LOCAL renamed fixture'from public.menu_sections where id='babb0010-0000-4000-8000-000000000001'),'Developer renames existing section');
select pg_temp.deny($q$select public.manage_menu_section('babb0010-0000-4000-8000-000000000002','LOCAL renamed fixture',1000,true,null)$q$,'23505','duplicate section name rejected by database');
select pg_temp.deny($q$select public.manage_menu_section('babb0010-0000-4000-8000-000000000002','LOCAL order collision',999,true,null)$q$,'23505','duplicate section display order rejected');
with d as(delete from public.menu_sections where id='babb0010-0000-4000-8000-000000000001'returning id)select pg_temp.ok((select count(*)=0 from d),'Developer direct section deletion remains denied');
select pg_temp.deny($q$delete from public.products where id=current_setting('earvins.section_product')::uuid$q$,'42501','Developer existing product deletion remains ungranted');
reset role;
update public.user_roles set role='cafe_admin'where user_id=current_setting('earvins.section_user')::uuid;
set local role authenticated;
select pg_temp.deny($q$select public.manage_menu_section('babb0010-0000-4000-8000-000000000001','Forbidden rename',999,false,(select updated_at from public.menu_sections where id='babb0010-0000-4000-8000-000000000001'))$q$,'42501','Owner/Admin cannot rename section');
with d as(delete from public.menu_sections where id='babb0010-0000-4000-8000-000000000001'returning id)select pg_temp.ok((select count(*)=0 from d),'Owner/Admin cannot delete section');
reset role;
