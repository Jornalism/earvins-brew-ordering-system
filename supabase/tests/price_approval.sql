-- Entire fixture is rollback-only. No real catalog rows or counters are changed.
begin;
create function pg_temp.pa_assert(ok boolean,label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Price gate assertion: %',label;end if;end $$;
create function pg_temp.pa_denied(statement text,expected text) returns void language plpgsql as $$
begin begin execute statement;exception when others then
  if sqlstate=expected then return;end if;raise exception 'Unexpected SQLSTATE %, expected %',sqlstate,expected;end;
  raise exception 'Expected denial';end $$;
insert into auth.users(id,is_anonymous) values('aa000000-0000-0000-0000-000000000001',false),('aa000000-0000-0000-0000-000000000002',false);
insert into public.user_roles(user_id,role) values('aa000000-0000-0000-0000-000000000001','developer'),('aa000000-0000-0000-0000-000000000002','cafe_admin');
insert into public.categories(id,slug,name) values('aa000000-0000-0000-0000-000000000010','price-gate-fixture','Price gate fixture');
insert into public.products(id,slug,name,category_id,base_price,is_available,price_is_test_placeholder) values
 ('aa000000-0000-0000-0000-000000000020','price-gate-fixture','Price gate fixture','aa000000-0000-0000-0000-000000000010',1,true,true);
insert into public.cafe_tables(id,table_number) select 'aa000000-0000-0000-0000-000000000030',n from generate_series(9900,9999)n where not exists(select 1 from public.cafe_tables where table_number=n)limit 1;
create function pg_temp.pa_qr() returns uuid language sql security definer set search_path='' as $$select qr_identifier from public.cafe_tables where id='aa000000-0000-0000-0000-000000000030'$$;
create function pg_temp.pa_submit(key uuid) returns public.orders language sql security invoker as $$
select private.place_order(sha256('pa-guest'::bytea),pg_temp.pa_qr(),key,'[{"product_id":"aa000000-0000-0000-0000-000000000020","quantity":1}]',sha256('pa-ip'::bytea));$$;
set local role earvins_guest_server;
select private.create_guest_session(sha256('pa-guest'::bytea),sha256('pa-ip'::bytea));
select pg_temp.pa_denied($q$select pg_temp.pa_submit('aa000000-0000-0000-0000-000000000040')$q$,'22023');
select pg_temp.pa_denied($q$select public.approve_product_prices(null,0,1,true,'Unauthorized approval attempt')$q$,'42501');
reset role;
select pg_temp.pa_assert((select count(*)=0 from public.orders where table_id='aa000000-0000-0000-0000-000000000030'),'failed checkout leaves no order');
select pg_temp.pa_assert(not has_column_privilege('authenticated','public.products','price_is_approved','UPDATE'),'no direct approval column UPDATE');
select pg_temp.pa_assert(not has_column_privilege('authenticated','public.products','price_is_test_placeholder','UPDATE'),'no direct placeholder-clear UPDATE');
select pg_temp.pa_assert(not has_function_privilege('anon','public.approve_product_prices(uuid,bigint,numeric,boolean,text)','EXECUTE'),'anonymous approval forbidden');
select set_config('request.jwt.claim.sub','aa000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
set local role authenticated;
select pg_temp.pa_denied($q$select public.approve_product_prices('aa000000-0000-0000-0000-000000000020',0,1,true,'Owner reviewed these actual prices')$q$,'42501');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select pg_temp.pa_denied($q$update public.products set price_is_approved=true,price_is_test_placeholder=false$q$,'42501');
select pg_temp.pa_denied($q$insert into public.products(slug,name,category_id,base_price) values('cafe-must-not-create','No','aa000000-0000-0000-0000-000000000010',1)$q$,'42501');
select pg_temp.pa_denied($q$select public.approve_product_prices('aa000000-0000-0000-0000-000000000020',0,1,false,'Owner reviewed these actual prices')$q$,'22023');
select pg_temp.pa_denied($q$select public.approve_product_prices('aa000000-0000-0000-0000-000000000020',999,1,true,'Owner reviewed these actual prices')$q$,'40001');
-- An explicit real-price declaration may approve a genuinely legitimate PHP 1.
select public.approve_product_prices('aa000000-0000-0000-0000-000000000020',0,1,true,'Owner reviewed these actual prices');
reset role;
select pg_temp.pa_assert((select price_is_approved and not price_is_test_placeholder and price_approved_by='aa000000-0000-0000-0000-000000000002' from public.products where id='aa000000-0000-0000-0000-000000000020'),'explicit MFA staff approval recorded');
set local role earvins_guest_server;
select pg_temp.pa_submit('aa000000-0000-0000-0000-000000000041');
reset role;
update public.products set base_price=2 where id='aa000000-0000-0000-0000-000000000020';
select pg_temp.pa_assert((select not price_is_approved and price_revision=1 and price_approved_by is null from public.products where id='aa000000-0000-0000-0000-000000000020'),'base edit invalidates approval');
set local role earvins_guest_server;
select pg_temp.pa_denied($q$select pg_temp.pa_submit('aa000000-0000-0000-0000-000000000042')$q$,'22023');
select pg_temp.pa_submit('aa000000-0000-0000-0000-000000000041');
reset role;
select pg_temp.pa_assert((select unit_price=1 from public.order_items where product_id='aa000000-0000-0000-0000-000000000020'),'history/idempotent retry retain approved original price');
insert into public.product_sizes(product_id,label,price)values('aa000000-0000-0000-0000-000000000020','Fixture size',3);
set local role authenticated;
select public.approve_product_prices('aa000000-0000-0000-0000-000000000020',2,2,true,'Owner reviewed current size and base prices');
update public.product_sizes set price=4 where product_id='aa000000-0000-0000-0000-000000000020';
-- Existing MFA cafe-admin grants support option creation/editing; no elevation.
insert into public.product_sweetness_options(product_id,label)values('aa000000-0000-0000-0000-000000000020','Fixture sweetness');
select public.approve_product_prices('aa000000-0000-0000-0000-000000000020',3,2,true,'Synthetic fixture options reviewed');
reset role;
create function pg_temp.pa_options() returns jsonb language sql security definer set search_path='' as $$
select jsonb_build_array(jsonb_build_object('product_id','aa000000-0000-0000-0000-000000000020','quantity',1,
 'size_option_id',(select id from public.product_sizes where product_id='aa000000-0000-0000-0000-000000000020'),
 'sweetness_option_id',(select id from public.product_sweetness_options where product_id='aa000000-0000-0000-0000-000000000020')));$$;
set local role earvins_guest_server;
select private.place_order(sha256('pa-guest'::bytea),pg_temp.pa_qr(),'aa000000-0000-0000-0000-000000000043',
 pg_temp.pa_options(),sha256('pa-ip'::bytea));
reset role;
set local role authenticated;
update public.product_sizes set label='Renamed size',price=5 where product_id='aa000000-0000-0000-0000-000000000020';
update public.product_sweetness_options set label='Renamed sweetness',is_active=false where product_id='aa000000-0000-0000-0000-000000000020';
reset role;
select pg_temp.pa_assert((select not price_is_approved and price_revision=4 from public.products where id='aa000000-0000-0000-0000-000000000020'),'size edit invalidates whole price approval');
select pg_temp.pa_assert((select unit_price=4 from public.order_items i join public.orders o on o.id=i.order_id where o.idempotency_key='aa000000-0000-0000-0000-000000000043'),'selected size controls authoritative price and historical price survives edits');
select pg_temp.pa_assert((select count(*)=2 from public.order_item_customizations c join public.order_items i on i.id=c.order_item_id join public.orders o on o.id=i.order_id where o.idempotency_key='aa000000-0000-0000-0000-000000000043' and c.label_snapshot in('Fixture size','Fixture sweetness')),'historical size and sweetness labels survive edits');
update public.user_roles set is_active=false where user_id='aa000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.pa_denied($q$select public.approve_product_prices('aa000000-0000-0000-0000-000000000020',3,2,true,'Owner reviewed all current prices')$q$,'42501');
reset role;
select set_config('request.jwt.claim.sub','aa000000-0000-0000-0000-000000000001',true);
set local role authenticated;
insert into public.products(slug,name,category_id,base_price,price_is_approved,price_is_test_placeholder)
values('developer-price-gate-fixture','Developer fixture','aa000000-0000-0000-0000-000000000010',1,true,true);
select pg_temp.pa_assert((select not price_is_approved and price_is_test_placeholder from public.products where slug='developer-price-gate-fixture'),'developer INSERT cannot self-preapprove');
select pg_temp.pa_denied('delete from public.products where slug=''developer-price-gate-fixture''','42501');
reset role;
select pg_temp.pa_assert((select count(*)=0 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef),'public RPC remains invoker only');
rollback;
