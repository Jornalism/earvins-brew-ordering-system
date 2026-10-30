// READ ONLY against the existing LOCAL database; no credentials/output rows.
import {guardLocal,adminSql} from './local-guest-db-tools.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
await guardLocal();
const expected=JSON.parse(await readFile(new URL('deployment/catalog-transfer/manifest.json',root),'utf8')).sourceFingerprint;
const actual=JSON.parse(await adminSql(`begin read only;select jsonb_build_object(
'products',(select md5(string_agg(to_jsonb(p)::text,'|'order by id))from public.products p),
'orders',(select md5(string_agg(to_jsonb(o)::text,'|'order by id))from public.orders o),
'orderCount',(select count(*)from public.orders),
'tables',(select md5(string_agg(to_jsonb(t)::text,'|'order by id))from public.cafe_tables t),
'queues',(select md5(string_agg(to_jsonb(q)::text,'|'order by business_date))from public.daily_queue_counters q),
'images',(select md5(string_agg(to_jsonb(i)::text,'|'order by id))from public.product_images i));rollback;`));
assert.deepEqual(actual,expected,'Persistent LOCAL source changed; stop preparation');
assert.equal(actual.orderCount,4);
await writeFile(new URL('deployment/catalog-transfer/preservation.json',root),JSON.stringify({checkedAt:new Date().toISOString(),status:'MATCH',hostedConnections:0,persistentWrites:0,fourOrdersUnchanged:true,sourceFingerprint:actual,limitation:'Current preparation window only; not a retrospective historical fingerprint audit.'},null,2)+'\n');
console.log('PASS: LOCAL products, four orders, table QR rows, queue counters and image metadata unchanged.');
