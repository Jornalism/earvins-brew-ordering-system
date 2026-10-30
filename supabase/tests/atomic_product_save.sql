-- Rollback-only fixtures; never alters the initialized catalog or history.
begin;
create function pg_temp.ap_assert(ok boolean,label text)returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'Atomic save: %',label;end if;end$$;
create function pg_temp.ap_deny(stmt text,code text)returns void language plpgsql as $$begin
 begin execute stmt;exception when others then if sqlstate=code then return;end if;raise exception 'Unexpected SQLSTATE %, expected %',sqlstate,code;end;
 raise exception 'Expected rejection';end$$;
insert into auth.users(id,is_anonymous)values('ab000000-0000-0000-0000-000000000001',false),('ab000000-0000-0000-0000-000000000002',false),('ab000000-0000-0000-0000-000000000003',false);
insert into public.user_roles(user_id,role)values('ab000000-0000-0000-0000-000000000001','cafe_admin'),('ab000000-0000-0000-0000-000000000002','developer');
insert into public.categories(id,slug,name)values('ab000000-0000-0000-0000-000000000010','atomic-fixture','Atomic fixture');
insert into public.products(id,slug,name,category_id,base_price,price_is_test_placeholder)values('ab000000-0000-0000-0000-000000000020','atomic-fixture','Atomic fixture','ab000000-0000-0000-0000-000000000010',1,true);
insert into public.product_sizes(id,product_id,label,price)values('ab000000-0000-0000-0000-000000000030','ab000000-0000-0000-0000-000000000020','16oz',1),('ab000000-0000-0000-0000-000000000031','ab000000-0000-0000-0000-000000000020','22oz',1);
insert into public.product_sweetness_options(id,product_id,label)values('ab000000-0000-0000-0000-000000000040','ab000000-0000-0000-0000-000000000020','Original');
create function pg_temp.ap_doc()returns jsonb language sql security definer set search_path=''as $$select jsonb_build_object('version',updated_at,'details',jsonb_build_object('name',name,'description',description,'category_id',category_id,'base_price',base_price,'is_available',is_available,'is_archived',is_archived),'sizes',(select jsonb_agg(jsonb_build_object('id',id,'label',label,'price',price,'is_active',is_active)order by sort_order,id)from public.product_sizes where product_id=p.id),'sweetness',(select jsonb_agg(jsonb_build_object('id',id,'label',label,'is_active',is_active)order by sort_order,id)from public.product_sweetness_options where product_id=p.id))from public.products p where id='ab000000-0000-0000-0000-000000000020'$$;
create function pg_temp.ap_save(approved boolean default false,base numeric default 2,stale boolean default false)returns jsonb language sql security invoker set search_path=''as $$select public.save_existing_product('ab000000-0000-0000-0000-000000000020',case when stale then current_setting('ap.version')::timestamptz else(d->>'version')::timestamptz end,d->'details'||jsonb_build_object('base_price',base),d->'sizes',d->'sweetness',approved,case when approved then jsonb_build_object('base_price',base,'sizes',jsonb_build_object('16oz',1,'22oz',1))end,case when approved then 'Explicit synthetic complete price confirmation'end)from(select pg_temp.ap_doc()d)x$$;
select pg_temp.ap_assert(not has_function_privilege('anon','public.save_existing_product(uuid,timestamptz,jsonb,jsonb,jsonb,boolean,jsonb,text)','EXECUTE'),'anon cannot invoke');
select pg_temp.ap_assert(not has_function_privilege('earvins_guest_server','public.save_existing_product(uuid,timestamptz,jsonb,jsonb,jsonb,boolean,jsonb,text)','EXECUTE'),'guest cannot invoke');
select pg_temp.ap_assert((select not prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.save_existing_product(uuid,timestamptz,jsonb,jsonb,jsonb,boolean,jsonb,text)'::regprocedure),'invoker and safe search path');
select set_config('request.jwt.claim.sub','ab000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);set local role authenticated;
select pg_temp.ap_deny('select pg_temp.ap_save()','42501');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select set_config('ap.version',pg_temp.ap_doc()->>'version',true);
select pg_temp.ap_save();
select pg_temp.ap_assert((select base_price=2 and not price_is_approved and price_is_test_placeholder from public.products where slug='atomic-fixture'),'unconfirmed save remains placeholder');
select pg_temp.ap_deny('select pg_temp.ap_save(false,3,true)','40001');
select pg_temp.ap_assert((select base_price=2 from public.products where slug='atomic-fixture'),'stale save did not overwrite');
-- Missing one size must roll back even the earlier changed row.
do $$declare d jsonb:=pg_temp.ap_doc();begin
 perform pg_temp.ap_deny(format('select public.save_existing_product(%L,%L,%L,%L,%L)', 'ab000000-0000-0000-0000-000000000020',d->>'version',d->'details',jsonb_build_array((d->'sizes'->0)||'{"price":9}'::jsonb),d->'sweetness'),'40001');
end$$;
select pg_temp.ap_assert((select bool_and(price=1)from public.product_sizes where product_id='ab000000-0000-0000-0000-000000000020'),'failed save rolled back option changes');
-- Wrong complete price set must roll back details as well.
do $$declare d jsonb:=pg_temp.ap_doc();begin
 perform pg_temp.ap_deny(format('select public.save_existing_product(%L,%L,%L,%L,%L,true,%L,%L)', 'ab000000-0000-0000-0000-000000000020',d->>'version',(d->'details')||'{"base_price":7}'::jsonb,d->'sizes',d->'sweetness','{"base_price":7,"sizes":{"16oz":1}}','Explicit wrong price set'),'22023');
end$$;
select pg_temp.ap_assert((select base_price=2 from public.products where slug='atomic-fixture'),'bad confirmation rolled back product update');
select pg_temp.ap_save(true,3);
select pg_temp.ap_assert((select price_is_approved and not price_is_test_placeholder and price_approved_by=auth.uid()from public.products where slug='atomic-fixture'),'explicit full-set approval audited');
select set_config('ap.version',pg_temp.ap_doc()->>'version',true);
update public.product_sweetness_options set label='Less Sweet' where id='ab000000-0000-0000-0000-000000000040';
select pg_temp.ap_deny('select pg_temp.ap_save(false,4,true)','40001');
select pg_temp.ap_save(false,4);
select pg_temp.ap_assert((select not price_is_approved from public.products where slug='atomic-fixture'),'later price edit invalidates approval');
select pg_temp.ap_deny($q$insert into public.products(slug,name,category_id,base_price)values('cafe-forbidden','Forbidden','ab000000-0000-0000-0000-000000000010',1)$q$,'42501');
select pg_temp.ap_deny($q$delete from public.products where slug='atomic-fixture'$q$,'42501');
reset role;
update auth.users set banned_until=clock_timestamp()+interval '1 day' where id='ab000000-0000-0000-0000-000000000001';
set local role authenticated;select pg_temp.ap_deny('select pg_temp.ap_save()','42501');reset role;
update auth.users set banned_until=null,deleted_at=clock_timestamp()where id='ab000000-0000-0000-0000-000000000001';
set local role authenticated;select pg_temp.ap_deny('select pg_temp.ap_save()','42501');reset role;
update auth.users set deleted_at=null where id='ab000000-0000-0000-0000-000000000001';update public.user_roles set is_active=false where user_id='ab000000-0000-0000-0000-000000000001';
set local role authenticated;select pg_temp.ap_deny('select pg_temp.ap_save()','42501');
select set_config('request.jwt.claim.sub','ab000000-0000-0000-0000-000000000003',true);select pg_temp.ap_deny('select pg_temp.ap_save()','42501');
select set_config('request.jwt.claim.sub','ab000000-0000-0000-0000-000000000002',true);select pg_temp.ap_save();
reset role;
rollback;
