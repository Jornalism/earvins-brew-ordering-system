-- Rollback-only fixtures using an existing local identity. No Auth creation.
select set_config('earvins.section_user',(select user_id::text from public.user_roles where role='developer'and is_active limit 1),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.section_user'),'role','authenticated','aal','aal2')::text,true);
create function pg_temp.ok(v boolean,n text)returns void language plpgsql as $$begin if v is distinct from true then raise exception 'FAIL: %',n;end if;raise notice 'PASS: %',n;end$$;
create function pg_temp.deny(s text,c text,n text)returns void language plpgsql as $$declare v text;begin begin execute s;exception when others then get stacked diagnostics v=returned_sqlstate;end;if v is distinct from c then raise exception 'FAIL: %, expected %, got %',n,c,coalesce(v,'success');end if;raise notice 'PASS: %',n;end$$;
set local role authenticated;
select public.manage_menu_section('babb0010-0000-4000-8000-000000000001','LOCAL section fixture',999,true,null);
select pg_temp.ok((select count(*)=1 from public.menu_sections where id='babb0010-0000-4000-8000-000000000001'),'Developer AAL2 creates section');
select pg_temp.deny($q$select public.manage_menu_section('babb0010-0000-4000-8000-000000000001','Changed',999,true,null)$q$,'40001','stale section edit denied');
reset role;
select set_config('earvins.section_product',(select id::text from public.products where not is_archived order by id limit 1),true);
create function pg_temp.save_section(v uuid, stale boolean default false)returns jsonb language sql security invoker as $$
 select public.save_existing_product_section(p.id,case when stale then '2000-01-01'::timestamptz else p.updated_at end,
 jsonb_build_object('name',p.name,'description',p.description,'category_id',p.category_id,'base_price',p.base_price,'is_available',p.is_available,'is_archived',p.is_archived),
 (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'price',s.price,'is_active',s.is_active)order by sort_order,id),'[]')from public.product_sizes s where product_id=p.id),
 (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'is_active',s.is_active)order by sort_order,id),'[]')from public.product_sweetness_options s where product_id=p.id),v,false,null,null)
 from public.products p where p.id=current_setting('earvins.section_product')::uuid;
$$;
update public.user_roles set role='cafe_admin' where user_id=current_setting('earvins.section_user')::uuid;
set local role authenticated;
select pg_temp.ok((pg_temp.save_section('babb0010-0000-4000-8000-000000000001')->>'menu_section_id')='babb0010-0000-4000-8000-000000000001','Cafe admin assigns existing section through atomic editor');
select pg_temp.deny($q$select public.manage_menu_section('babb0010-0000-4000-8000-000000000002','Forbidden',1000,true,null)$q$,'42501','Cafe admin section creation denied');
select pg_temp.deny($q$insert into public.menu_sections(id,name,sort_order)values('babb0010-0000-4000-8000-000000000002','Forbidden',1000)$q$,'42501','Cafe admin direct REST-equivalent insert denied');
select pg_temp.deny($q$select pg_temp.save_section('babb0010-0000-4000-8000-000000000002')$q$,'22023','unknown section rejected');
select pg_temp.deny($q$select pg_temp.save_section('babb0010-0000-4000-8000-000000000001',true)$q$,'40001','stale product rejected');
select pg_temp.deny($q$delete from public.products where id=current_setting('earvins.section_product')::uuid$q$,'42501','permanent product deletion denied');
select pg_temp.deny($q$insert into public.products(slug,category_id,name,base_price)select 'forbidden',category_id,'Forbidden',1 from public.products limit 1$q$,'42501','Cafe admin product creation denied');
reset role;
update public.menu_sections set is_active=false where id='babb0010-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.deny($q$select pg_temp.save_section('babb0010-0000-4000-8000-000000000001')$q$,'22023','inactive section rejected');
reset role;
update auth.users set banned_until=clock_timestamp()+interval '1 hour' where id=current_setting('earvins.section_user')::uuid;
set local role authenticated;
select pg_temp.deny($q$select pg_temp.save_section(null)$q$,'42501','existing JWT banned staff denied');
reset role;
update auth.users set banned_until=null,deleted_at=clock_timestamp() where id=current_setting('earvins.section_user')::uuid;
set local role authenticated;
select pg_temp.deny($q$select pg_temp.save_section(null)$q$,'42501','existing JWT deleted staff denied');
reset role;
update auth.users set deleted_at=null where id=current_setting('earvins.section_user')::uuid;
update public.user_roles set is_active=false where user_id=current_setting('earvins.section_user')::uuid;
set local role authenticated;
select pg_temp.deny($q$select pg_temp.save_section(null)$q$,'42501','role revoked staff denied');
reset role;
update public.user_roles set is_active=true where user_id=current_setting('earvins.section_user')::uuid;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.section_user'),'role','authenticated','aal','aal1')::text,true);
set local role authenticated;
select pg_temp.deny($q$select pg_temp.save_section(null)$q$,'42501','AAL1 edit denied');
reset role;
set local role anon;
select pg_temp.deny($q$select public.manage_menu_section(null,'Forbidden',1,true,null)$q$,'42501','anonymous section RPC denied');
select pg_temp.deny($q$update public.products set menu_section_id=null$q$,'42501','anonymous assignment denied');
reset role;
select pg_temp.ok((select relrowsecurity from pg_class where oid='public.menu_sections'::regclass),'sections RLS enabled');
select pg_temp.ok(not has_table_privilege('authenticated','public.menu_sections','DELETE')or exists(select 1 from pg_policies where schemaname='public'and tablename='menu_sections'and policyname='menu_sections_guarded_delete'),'section deletion unavailable or transaction-context gated');
select pg_temp.ok(not has_table_privilege('earvins_local_order_server','public.menu_sections','SELECT'),'guest login has no direct section read');
