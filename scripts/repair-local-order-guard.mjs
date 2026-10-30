// One-time local forward correction; no production migration is edited.
import {readFile} from 'node:fs/promises';
import {ROOT,guardLocal,adminSql} from './local-guest-db-tools.mjs';
await guardLocal();
const base=await readFile(new URL('supabase/migrations/20261016000600_product_price_approval.sql',ROOT),'utf8');
const original=base.slice(base.indexOf('create function private.require_approved_order_item_price()'),base.indexOf('create trigger approved_order_item_price')).replace('create function','create or replace function');
const overlay=await readFile(new URL('supabase/local-only/customer-ordering.sql',ROOT),'utf8');
const guard=overlay.slice(overlay.indexOf('create function private.local_order_item_price()'),overlay.indexOf('create function private.local_catalog()'));
await adminSql(`begin;${original}\n${guard}\nrevoke all on function private.local_order_item_price() from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;commit;`);
console.log('PASS original 006 function restored; local-only trigger guard uses consistent ownership without broad grants');
