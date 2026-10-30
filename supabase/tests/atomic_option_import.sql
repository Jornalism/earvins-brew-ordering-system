-- Appended to catalog_import_security.sql inside its ROLLBACK-only fixture.
create function pg_temp.stage_option_plan(entries jsonb)returns text language plpgsql as $$
declare p jsonb:=jsonb_build_object('version',1,'entries',entries);h text;
begin h:=encode(extensions.digest(p::text,'sha256'),'hex');insert into local_ordering.catalog_import_plans(sha256,plan)values(h,p);return h;end $$;
create function pg_temp.option_entry(pid uuid)returns jsonb language sql as $$
 select jsonb_build_object('action','update','before',private.local_import_state(array[pid],false)->0,
 'target',private.local_import_state(array[pid],false)->0,'expected_updated_at',(select updated_at from public.products where id=pid));
$$;
set local role authenticated;
select public.create_catalog_product(current_setting('earvins.test_product')::jsonb||'{"id":"cabb0010-0000-4000-8000-000000000001","slug":"option-fix-parent"}',
 '[{"id":"cabb0010-0000-4000-8000-000000000011","label":"16oz","price":1,"is_active":true},{"id":"cabb0010-0000-4000-8000-000000000012","label":"22oz","price":1,"is_active":true}]','[]','{"alt_text":"Fixture"}');
select public.create_catalog_product(current_setting('earvins.test_product')::jsonb||'{"id":"cabb0010-0000-4000-8000-000000000002","slug":"option-fix-other"}',
 '[{"id":"cabb0010-0000-4000-8000-000000000099","label":"Foreign","price":1,"is_active":true}]','[]','{"alt_text":"Fixture"}');
reset role;
select set_config('earvins.option_entry',jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes}',
 '[{"id":"cabb0010-0000-4000-8000-000000000013","label":"8oz","price":70,"is_active":true},{"id":"cabb0010-0000-4000-8000-000000000014","label":"12oz","price":90,"is_active":true},{"id":"cabb0010-0000-4000-8000-000000000011","label":"16oz","price":1,"is_active":false},{"id":"cabb0010-0000-4000-8000-000000000012","label":"22oz","price":1,"is_active":false}]')::text,true);
select set_config('earvins.option_sha',pg_temp.stage_option_plan(jsonb_build_array(current_setting('earvins.option_entry')::jsonb)),true);
set local role authenticated;
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.option_sha'))->>'applied')::boolean,'missing pinned sizes inserted and editor uses refreshed parent version');
select pg_temp.assert_true((select count(*)=4 from public.product_sizes where product_id='cabb0010-0000-4000-8000-000000000001'),'exact two missing rows added without duplicates');
select pg_temp.assert_true((select count(*)=2 from public.product_sizes where id in('cabb0010-0000-4000-8000-000000000011','cabb0010-0000-4000-8000-000000000012')and not is_active and price=1),'old option IDs and prices retained inactive');
select pg_temp.assert_true((select price*3=270 from public.product_sizes where id='cabb0010-0000-4000-8000-000000000014'),'size-specific price and quantity total correct');
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.option_sha'))->>'idempotent')::boolean,'new-option import retry is idempotent');
select pg_temp.assert_true((select count(*)=4 from public.product_sizes where product_id='cabb0010-0000-4000-8000-000000000001'),'retry creates no duplicate options');
reset role;
select set_config('earvins.option_sha2',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes,0,price}','80'))),true);
set local role authenticated;
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.option_sha2'))->>'applied')::boolean,'existing pinned size prices update');
select pg_temp.assert_true((select price=80 from public.product_sizes where id='cabb0010-0000-4000-8000-000000000013'),'updated size price persists within transaction');
reset role;
select set_config('earvins.duplicate_sha',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes}',
 (private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid],false)->0->'sizes')||jsonb_build_array(private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid],false)->0->'sizes'->0)))),true);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.duplicate_sha'))$q$,'22023','duplicate pinned option identifiers rejected');
reset role;
select set_config('earvins.foreign_sha',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes}',
 (private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid],false)->0->'sizes')||'[{"id":"cabb0010-0000-4000-8000-000000000099","label":"Foreign","price":1,"is_active":true}]'))),true);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.foreign_sha'))$q$,'40001','another product option cannot be claimed');
reset role;
select set_config('earvins.bad_price_sha',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes,0,price}','-1'))),true);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.bad_price_sha'))$q$,'22023','invalid incoming option price rejected in batch preflight');
reset role;
select set_config('earvins.invalid_id_sha',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,id}','"not-a-uuid"'))),true);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.invalid_id_sha'))$q$,'22P02','invalid pinned product identifier rejected');
reset role;
-- Both entries pass option validation; the second has a mismatched image path
-- caught by the independent finalizer AFTER inserts/saves. Everything rolls back.
select set_config('earvins.late_sha',pg_temp.stage_option_plan(jsonb_build_array(
 jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes}',
 (private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid],false)->0->'sizes')||'[{"id":"cabb0010-0000-4000-8000-000000000015","label":"14oz","price":95,"is_active":true}]'),
 jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000002'),'{target,image,storage_path}','"products/wrong/main.webp"'))),true);
select set_config('earvins.late_preimage',private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid,'cabb0010-0000-4000-8000-000000000002'::uuid],true)::text,true);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.late_sha'))$q$,'40001','late finalizer failure rolls back new option inserts and prior saves');
select pg_temp.assert_true(not exists(select 1 from public.product_sizes where id='cabb0010-0000-4000-8000-000000000015'),'failed batch leaves no inserted option');
reset role;
select pg_temp.assert_true(private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid,'cabb0010-0000-4000-8000-000000000002'::uuid],true)=current_setting('earvins.late_preimage')::jsonb,'late failure restores exact parent and child preimages');
select pg_temp.assert_true(not exists(select 1 from local_ordering.catalog_import_runs where sha256=current_setting('earvins.late_sha')),'failed option batch leaves no successful receipt');
select set_config('earvins.label_duplicate_sha',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes}',
 (private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid],false)->0->'sizes')||'[{"id":"cabb0010-0000-4000-8000-000000000077","label":" 8OZ ","price":1,"is_active":true}]'))),true);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.label_duplicate_sha'))$q$,'22023','normalized duplicate labels rejected despite different IDs');
reset role;
select set_config('earvins.id_duplicate_sha',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sizes}',
 (private.local_import_state(array['cabb0010-0000-4000-8000-000000000001'::uuid],false)->0->'sizes')||'[{"id":"cabb0010-0000-4000-8000-000000000013","label":"Different label","price":1,"is_active":true}]'))),true);
set local role authenticated;
select pg_temp.expect_error($q$select public.apply_local_catalog_import(current_setting('earvins.id_duplicate_sha'))$q$,'22023','duplicate IDs rejected despite different labels');
reset role;
select set_config('earvins.sweet_sha',pg_temp.stage_option_plan(jsonb_build_array(jsonb_set(pg_temp.option_entry('cabb0010-0000-4000-8000-000000000001'),'{target,sweetness}',
 '[{"id":"cabb0010-0000-4000-8000-000000000088","label":"Fixture choice","is_active":true}]'))),true);
set local role authenticated;
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.sweet_sha'))->>'applied')::boolean,'missing pinned sweetness path refreshes parent version too');
select pg_temp.assert_true((public.apply_local_catalog_import(current_setting('earvins.sweet_sha'))->>'idempotent')::boolean,'sweetness option retry is idempotent');
select pg_temp.assert_true((select count(*)=1 from public.product_sweetness_options where product_id='cabb0010-0000-4000-8000-000000000001'),'sweetness option has no duplicate');
reset role;
