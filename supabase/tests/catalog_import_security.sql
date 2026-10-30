-- Executed by the guarded LOCAL runner inside one ROLLBACK-only transaction.
-- Existing user identity is reused; role/ban fixtures are transaction-local.
select set_config('earvins.test_user',(select user_id::text from public.user_roles where role='developer' and is_active limit 1),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.test_user'),'role','authenticated','aal','aal2')::text,true);
create function pg_temp.assert_true(ok boolean,label text)returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end $$;
create function pg_temp.expect_error(statement text,code text,label text)returns void language plpgsql as $$
declare caught text;
begin
 begin execute statement;exception when others then get stacked diagnostics caught=returned_sqlstate;end;
 if caught is distinct from code then raise exception 'FAIL: %, expected %, got %',label,code,coalesce(caught,'success');end if;
 raise notice 'PASS: %',label;
end $$;
select set_config('earvins.test_product',jsonb_build_object('id','babb0009-0000-4000-8000-000000000001','slug','phase5i-security-fixture','category_id',(select id from public.categories where is_active order by id limit 1),'name','LOCAL rollback fixture','description','','base_price',12.50)::text,true);
select set_config('earvins.test_sizes','[{"id":"babb0009-0000-4000-8000-000000000002","label":"16oz","price":12.50,"is_active":true}]',true);
set local role authenticated;
select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,current_setting('earvins.test_sizes')::jsonb,'[]','{"alt_text":"Fixture"}');
select pg_temp.assert_true((select not is_available and not price_is_approved from public.products where id='babb0009-0000-4000-8000-000000000001'),'MFA developer creates unavailable unapproved product');
select pg_temp.assert_true((select count(*)=1 from public.product_images where product_id='babb0009-0000-4000-8000-000000000001'),'fixed image metadata created atomically');
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,current_setting('earvins.test_sizes')::jsonb,'[]','{"alt_text":"Fixture"}')$q$,'23505','duplicate product rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(jsonb_set(current_setting('earvins.test_product')::jsonb,'{base_price}','-1'),'[]','[]','{"alt_text":"Fixture"}')$q$,'22023','negative price rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(jsonb_set(current_setting('earvins.test_product')::jsonb,'{base_price}','1.001'),'[]','[]','{"alt_text":"Fixture"}')$q$,'22023','fractional cent rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb||'{"price_is_approved":true}','[]','[]','{"alt_text":"Fixture"}')$q$,'22023','approval injection rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,'[]','[]','{"alt_text":"Fixture","storage_path":"arbitrary/path"}')$q$,'22023','arbitrary image path rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,current_setting('earvins.test_sizes')::jsonb||current_setting('earvins.test_sizes')::jsonb,'[]','{"alt_text":"Fixture"}')$q$,'22023','duplicate options rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,'[{"id":"babb0009-0000-4000-8000-000000000020","label":"16oz","price":-1,"is_active":true}]','[]','{"alt_text":"Fixture"}')$q$,'22023','negative option price rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,'[]','[{"id":"babb0009-0000-4000-8000-000000000020","label":"Original","price":0,"is_active":true}]','{"alt_text":"Fixture"}')$q$,'22023','unsupported sweetness price field rejected');
select pg_temp.expect_error($q$select public.create_catalog_product(jsonb_set(current_setting('earvins.test_product')::jsonb,'{category_id}','"babb0009-ffff-4000-8000-000000000001"'),'[]','[]','{"alt_text":"Fixture"}')$q$,'22023','unknown category rejected');
-- New parent inserts, then child PK collision fails: no partial parent/image.
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb||'{"id":"babb0009-0000-4000-8000-000000000003","slug":"phase5i-rollback-child"}',current_setting('earvins.test_sizes')::jsonb,'[]','{"alt_text":"Fixture"}')$q$,'23505','late child failure rolls back parent');
select pg_temp.assert_true(not exists(select 1 from public.products where id='babb0009-0000-4000-8000-000000000003'),'failed transaction leaves no parent');
reset role;
select pg_temp.expect_error($q$insert into public.order_items(order_id,product_id,line_number,product_name_snapshot,quantity,unit_price)select id,'babb0009-0000-4000-8000-000000000001',999,'Unapproved fixture',1,12.50 from public.orders order by id limit 1$q$,'22023','unapproved import cannot bypass production order-item gate');
set local role authenticated;
select pg_temp.expect_error($q$insert into public.product_images(product_id,storage_path)values('babb0009-0000-4000-8000-000000000001','invalid')$q$,'23514','image slot trigger remains protected');
select pg_temp.expect_error($q$update public.products set catalog_review='{}'where id='babb0009-0000-4000-8000-000000000001'$q$,'42501','direct provenance update denied');
select pg_temp.expect_error($q$insert into local_ordering.products values('babb0009-0000-4000-8000-000000000001',repeat('a',64))$q$,'42501','direct manifest write denied');
select pg_temp.expect_error($q$select private.local_import_state(array['babb0009-0000-4000-8000-000000000001'::uuid],false)$q$,'42501','internal snapshot RPC denied');
select pg_temp.expect_error($q$select private.finalize_local_catalog_import(repeat('a',64))$q$,'42501','unknown plan cannot register products');
reset role;
-- Pin an exact one-product fixture plan. This is an operator-only staging write,
-- rolled back along with all fixtures, not the real menu manifest.
select set_config('earvins.test_plan',jsonb_build_object('version',1,'entries',jsonb_build_array(jsonb_build_object('action','update','expected_updated_at',(select updated_at from public.products where id='babb0009-0000-4000-8000-000000000001'),'before',private.local_import_state(array['babb0009-0000-4000-8000-000000000001'::uuid],false)->0,'target',jsonb_set(private.local_import_state(array['babb0009-0000-4000-8000-000000000001'::uuid],false)->0,'{details,name}','"Edited fixture"'))))::text,true);
select set_config('earvins.test_sha',encode(extensions.digest(current_setting('earvins.test_plan')::jsonb::text,'sha256'),'hex'),true);
insert into local_ordering.catalog_import_plans(sha256,plan)values(current_setting('earvins.test_sha'),current_setting('earvins.test_plan')::jsonb);
set local role authenticated;
select pg_temp.expect_error($q$select private.finalize_local_catalog_import(current_setting('earvins.test_sha'))$q$,'40001','direct finalizer rejects partial/mismatched state');
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.test_sha'))->>'applied')::boolean,'atomic existing-product import works');
select pg_temp.assert_true((select name='Edited fixture' and not price_is_approved from public.products where id='babb0009-0000-4000-8000-000000000001'),'existing editor path preserves unapproved state');
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.test_sha'))->>'idempotent')::boolean,'identical import retry is no-op');
reset role;
select pg_temp.assert_true((select count(*)=1 from local_ordering.catalog_import_runs where sha256=current_setting('earvins.test_sha')),'exact import receipt recorded');
select pg_temp.assert_true((select manifest_sha256=current_setting('earvins.test_sha')from local_ordering.products where product_id='babb0009-0000-4000-8000-000000000001'),'only reviewed product registered');
set local role authenticated;
update public.products set name='Intervening edit'where id='babb0009-0000-4000-8000-000000000001';
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.test_sha'))$q$,'40001','retry cannot overwrite intervening edit');
reset role;
update public.user_roles set role='cafe_admin' where user_id=current_setting('earvins.test_user')::uuid;
set local role authenticated;
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,'[]','[]','{"alt_text":"Fixture"}')$q$,'42501','cafe admin creation denied');
select pg_temp.expect_error($q$insert into public.products(slug,category_id,name,base_price)select 'forbidden-admin-create',category_id,'Denied',1 from public.products limit 1$q$,'42501','cafe admin direct insert denied');
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.test_sha'))$q$,'42501','cafe admin import denied');
select pg_temp.expect_error($q$select private.finalize_local_catalog_import(current_setting('earvins.test_sha'))$q$,'42501','cafe admin direct finalizer denied');
select pg_temp.expect_error($q$insert into public.product_images(product_id,storage_path,alt_text)values('babb0009-0000-4000-8000-000000000099','products/babb0009-0000-4000-8000-000000000099/main.webp','Denied')$q$,'42501','cafe admin cannot create new image metadata');
select pg_temp.expect_error($q$delete from public.products where id='babb0009-0000-4000-8000-000000000001'$q$,'42501','cafe admin permanent deletion denied');
-- Migration 012 makes this newly created fixture Developer-only, not a published existing product.
select pg_temp.expect_error($q$select public.save_existing_product('babb0009-0000-4000-8000-000000000001',clock_timestamp(),'{}','[]','[]',false,null,null)$q$,'42501','cafe admin cannot edit new unpublished fixture; published editor covered by section suite');
reset role;
update public.user_roles set role='developer' where user_id=current_setting('earvins.test_user')::uuid;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.test_user'),'role','authenticated','aal','aal1')::text,true);
set local role authenticated;
select pg_temp.expect_error($q$select public.create_catalog_product(current_setting('earvins.test_product')::jsonb,'[]','[]','{"alt_text":"Fixture"}')$q$,'42501','AAL1 developer denied');
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.test_user'),'role','authenticated','aal','aal2')::text,true);
update auth.users set banned_until=clock_timestamp()+interval '1 hour' where id=current_setting('earvins.test_user')::uuid;
set local role authenticated;
select pg_temp.expect_error($q$select private.lock_catalog_developer()$q$,'42501','existing AAL2 claims cannot bypass ban');
reset role;
update auth.users set banned_until=null,deleted_at=clock_timestamp()where id=current_setting('earvins.test_user')::uuid;
set local role authenticated;
select pg_temp.expect_error($q$select private.lock_catalog_developer()$q$,'42501','existing AAL2 claims cannot bypass soft deletion');
reset role;
update auth.users set deleted_at=null where id=current_setting('earvins.test_user')::uuid;
update public.user_roles set is_active=false where user_id=current_setting('earvins.test_user')::uuid;
set local role authenticated;
select pg_temp.expect_error($q$select private.lock_catalog_developer()$q$,'42501','revoked role denied');
reset role;
update public.user_roles set is_active=true where user_id=current_setting('earvins.test_user')::uuid;
select set_config('request.jwt.claims','{}',true);
set local role authenticated;
select pg_temp.expect_error($q$select private.lock_catalog_developer()$q$,'42501','unprivileged missing identity denied');
reset role;
set local role anon;
select pg_temp.expect_error($q$select public.create_catalog_product('{}','[]','[]','{}')$q$,'42501','anonymous RPC execution denied');
select pg_temp.expect_error($q$select public.apply_local_catalog_import(repeat('a',64))$q$,'42501','anonymous import execution denied');
reset role;
select pg_temp.assert_true(not has_table_privilege('authenticated','local_ordering.catalog_import_plans','SELECT,INSERT,UPDATE,DELETE'),'manifest plans have no browser table privileges');
select pg_temp.assert_true(not has_table_privilege('authenticated','local_ordering.catalog_import_runs','SELECT,INSERT,UPDATE,DELETE'),'manifest receipts have no browser table privileges');
select pg_temp.assert_true(not has_schema_privilege('authenticated','local_ordering','USAGE'),'local schema remains unexposed to browser role');
select pg_temp.assert_true(not has_function_privilege('earvins_guest_server','public.create_catalog_product(jsonb,jsonb,jsonb,jsonb)','EXECUTE'),'production guest cannot execute creation');
select pg_temp.assert_true(not has_function_privilege('earvins_local_order_server','public.apply_local_catalog_import(text)','EXECUTE'),'local guest cannot execute import');
select pg_temp.assert_true(not has_function_privilege('service_role','private.finalize_local_catalog_import(text)','EXECUTE'),'service role not granted manifest finalization');
select pg_temp.assert_true(not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname in('lock_catalog_developer','create_catalog_product','get_local_catalog_import_plan','finalize_local_catalog_import','apply_local_catalog_import','local_import_state')and n.nspname in('public','private')and not coalesce(p.proconfig,'{}')@>array['search_path=""']),'all new function search paths fixed empty');

-- Multi-entry tests, still using only disposable rows in this ROLLBACK.
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.test_user'),'role','authenticated','aal','aal2')::text,true);
set local role authenticated;
select public.create_catalog_product(current_setting('earvins.test_product')::jsonb||'{"id":"babb0009-0000-4000-8000-000000000005","slug":"phase5i-archive-fixture"}','[]','[]','{"alt_text":"Archive fixture"}');
reset role;
select set_config('earvins.multi_plan',jsonb_build_object('version',1,'entries',jsonb_build_array(
 jsonb_build_object('action','create','target',jsonb_build_object('id','babb0009-0000-4000-8000-000000000004','slug','phase5i-new-fixture','details',jsonb_build_object('name','New import fixture','description','','category_id',(current_setting('earvins.test_product')::jsonb)->'category_id','base_price',25,'is_available',false,'is_archived',false),'sizes','[]'::jsonb,'sweetness','[]'::jsonb,'image',jsonb_build_object('storage_path','products/babb0009-0000-4000-8000-000000000004/main.webp','alt_text','New fixture'))),
 jsonb_build_object('action','hold','before',private.local_import_state(array['babb0009-0000-4000-8000-000000000001'::uuid],false)->0,'target',private.local_import_state(array['babb0009-0000-4000-8000-000000000001'::uuid],false)->0,'expected_updated_at',(select updated_at from public.products where id='babb0009-0000-4000-8000-000000000001')),
 jsonb_build_object('action','archive','before',private.local_import_state(array['babb0009-0000-4000-8000-000000000005'::uuid],false)->0,'target',jsonb_set(private.local_import_state(array['babb0009-0000-4000-8000-000000000005'::uuid],false)->0,'{details,is_archived}','true'),'expected_updated_at',(select updated_at from public.products where id='babb0009-0000-4000-8000-000000000005'))
 ))::text,true);
select set_config('earvins.multi_sha',encode(extensions.digest(current_setting('earvins.multi_plan')::jsonb::text,'sha256'),'hex'),true);
insert into local_ordering.catalog_import_plans(sha256,plan)values(current_setting('earvins.multi_sha'),current_setting('earvins.multi_plan')::jsonb);
set local role authenticated;
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.multi_sha'))->>'applied')::boolean,'multi-entry creation/archive/hold succeeds atomically');
select pg_temp.assert_true((select is_archived from public.products where id='babb0009-0000-4000-8000-000000000005'),'fixture archive applied');
select pg_temp.assert_true((select not is_archived and not is_available and name='Intervening edit'from public.products where id='babb0009-0000-4000-8000-000000000001'),'hold preserves identity and remains unavailable');
reset role;
select pg_temp.assert_true(not exists(select 1 from local_ordering.products where product_id='babb0009-0000-4000-8000-000000000001'),'held fixture publication registration removed only');
select pg_temp.assert_true(exists(select 1 from local_ordering.products where product_id='babb0009-0000-4000-8000-000000000004'),'new fixture registered with receipt');
select pg_temp.expect_error($q$update local_ordering.catalog_import_plans set plan='{}'where sha256=current_setting('earvins.multi_sha')$q$,'42501','staged manifest cannot be rewritten');
-- Stage a two-create fixture whose SECOND product is invalid. The first must
-- roll back too, including options, image slots and local registration.
select set_config('earvins.failure_plan',jsonb_build_object('version',1,'entries',jsonb_build_array(
 jsonb_build_object('action','create','target',jsonb_build_object('id','babb0009-0000-4000-8000-000000000010','slug','phase5i-first-rollback','details',jsonb_build_object('name','First rollback','description','','category_id',(current_setting('earvins.test_product')::jsonb)->'category_id','base_price',25,'is_available',false,'is_archived',false),'sizes','[]'::jsonb,'sweetness','[]'::jsonb,'image',jsonb_build_object('storage_path','products/babb0009-0000-4000-8000-000000000010/main.webp','alt_text','Rollback'))),
 jsonb_build_object('action','create','target',jsonb_build_object('id','babb0009-0000-4000-8000-000000000011','slug','phase5i-second-rollback','details',jsonb_build_object('name','Second rollback','description','','category_id',(current_setting('earvins.test_product')::jsonb)->'category_id','base_price',-1,'is_available',false,'is_archived',false),'sizes','[]'::jsonb,'sweetness','[]'::jsonb,'image',jsonb_build_object('storage_path','products/babb0009-0000-4000-8000-000000000011/main.webp','alt_text','Rollback')))
 ))::text,true);
select set_config('earvins.failure_sha',encode(extensions.digest(current_setting('earvins.failure_plan')::jsonb::text,'sha256'),'hex'),true);
insert into local_ordering.catalog_import_plans(sha256,plan)values(current_setting('earvins.failure_sha'),current_setting('earvins.failure_plan')::jsonb);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.failure_sha'))$q$,'22023','second-product failure rolls back entire import');
select pg_temp.assert_true(not exists(select 1 from public.products where id in('babb0009-0000-4000-8000-000000000010','babb0009-0000-4000-8000-000000000011')),'neither failed batch product persists');
select pg_temp.assert_true(not exists(select 1 from public.product_images where product_id in('babb0009-0000-4000-8000-000000000010','babb0009-0000-4000-8000-000000000011')),'failed batch leaves no image slots');
reset role;
select pg_temp.assert_true(not exists(select 1 from local_ordering.catalog_import_runs where sha256=current_setting('earvins.failure_sha')),'failed batch leaves no applied receipt');
select pg_temp.assert_true(not exists(select 1 from local_ordering.products where product_id in('babb0009-0000-4000-8000-000000000010','babb0009-0000-4000-8000-000000000011')),'failed batch leaves no registrations');
select pg_temp.expect_error($q$insert into local_ordering.catalog_import_plans(sha256,plan)values(repeat('a',64),'{"version":1,"entries":[]}')$q$,'23514','wrong manifest hash rejected at storage boundary');
-- A staged but stale existing-product edit must fail before any writes.
select set_config('earvins.stale_plan',jsonb_build_object('version',1,'entries',jsonb_build_array(jsonb_build_object('action','update','before',private.local_import_state(array['babb0009-0000-4000-8000-000000000004'::uuid],false)->0,'target',private.local_import_state(array['babb0009-0000-4000-8000-000000000004'::uuid],false)->0,'expected_updated_at','2000-01-01T00:00:00Z')))::text,true);
select set_config('earvins.stale_sha',encode(extensions.digest(current_setting('earvins.stale_plan')::jsonb::text,'sha256'),'hex'),true);
insert into local_ordering.catalog_import_plans(sha256,plan)values(current_setting('earvins.stale_sha'),current_setting('earvins.stale_plan')::jsonb);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.stale_sha'))$q$,'40001','initial stale version rejected before import writes');
reset role;
