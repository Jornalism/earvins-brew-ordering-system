// Operator-only read-only verification. No .env.local, API keys or write queries.
import { guardLocal, adminSql, assert } from './local-guest-db-tools.mjs';
await guardLocal();
const before = await adminSql("select jsonb_build_array((select count(*)from public.categories),(select count(*)from public.products),(select count(*)from public.cafe_tables),(select count(*)from public.orders),(select sum(last_number)from public.daily_queue_counters));");
const result = JSON.parse(await adminSql(`begin read only;set local role anon;
select jsonb_build_object(
 'categories',(select count(*)from public.categories),
 'products',(select count(*)from public.products),
 'sizes',(select count(*)from public.product_sizes),
 'sweetness',(select count(*)from public.product_sweetness_options),
 'image_metadata',(select count(*)from public.product_images),
 'invalid_qr_rows',(select count(*)from public.resolve_table_qr('00000000-0000-0000-0000-000000000000')),
 'can_insert_product',has_table_privilege(current_user,'public.products','INSERT'),
 'can_update_product',has_table_privilege(current_user,'public.products','UPDATE'),
 'can_read_table_list',has_table_privilege(current_user,'public.cafe_tables','SELECT'),
 'can_insert_table',has_table_privilege(current_user,'public.cafe_tables','INSERT'),
 'can_read_order',has_table_privilege(current_user,'public.orders','SELECT'),
 'can_create_guest',has_function_privilege(current_user,'private.create_guest_session(bytea,bytea,boolean)','EXECUTE'),
 'can_place_order',has_function_privilege(current_user,'private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean)','EXECUTE'));
rollback;`));
assert(result.invalid_qr_rows===0,'invalid-qr-resolved');
for(const [key,value]of Object.entries(result))if(key.startsWith('can_'))assert(value===false,'unexpected-anon-capability');
const after = await adminSql("select jsonb_build_array((select count(*)from public.categories),(select count(*)from public.products),(select count(*)from public.cafe_tables),(select count(*)from public.orders),(select sum(last_number)from public.daily_queue_counters));");
assert(before===after,'database-counts-changed');
console.log('PASS local anon catalog/option/image-metadata SELECT and invalid-QR resolution');
console.log('PASS anon cannot modify products/tables, enumerate table rows, read orders or execute privileged guest submission');
console.log('PASS all catalog/table/order counts and historical queue counters unchanged; no grant or migration required');
console.log('LIMITATION: role-level read checks only; no new HTTP routes, no fixture insertion, no live frontend integration');
