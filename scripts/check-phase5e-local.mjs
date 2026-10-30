// Read-only local evidence. Never emit order identifiers or customer data.
import {readFile} from 'node:fs/promises';
import {guardLocal,adminSql} from './local-guest-db-tools.mjs';
await guardLocal();
const rows=JSON.parse(await adminSql(`select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'hash',md5(to_jsonb(o)::text||coalesce((select jsonb_agg(to_jsonb(i) order by i.id)::text from public.order_items i where i.order_id=o.id),'')||coalesce((select jsonb_agg(to_jsonb(c) order by c.id)::text from public.order_item_customizations c join public.order_items i on i.id=c.order_item_id where i.order_id=o.id),'')||coalesce((select jsonb_agg(to_jsonb(h) order by h.id)::text from public.order_status_history h where h.order_id=o.id),'')))),'[]') from public.orders o;`));
const journal=JSON.parse(await readFile(new URL('../tmp/load25-2107a7f3-d3b3-45e0-a65b-03449a68f13d/journal.json',import.meta.url),'utf8'));
// The baseline journal is private; only publish an aggregate comparison.
const findBaseline=value=>{if(Array.isArray(value)&&value.length===3&&value.every(v=>v&&typeof v.id==='string'&&typeof v.hash==='string'))return value;if(value&&typeof value==='object')for(const v of Object.values(value)){const found=findBaseline(v);if(found)return found;}};
const baseline=findBaseline(journal);
if(!baseline)throw Error('Protected baseline format needs review');
if(!baseline.every(b=>rows.some(r=>r.id===b.id&&r.hash===b.hash)))throw Error('Protected original order mismatch');
console.log(JSON.stringify({protectedOriginalOrders:baseline.length,allOriginalFingerprintsMatch:true}));
console.log(await adminSql(`select jsonb_build_object('orders',(select count(*) from public.orders),'products',(select count(*) from public.products),'images',(select count(*) from storage.objects where bucket_id='earvins-product-images'),'tables',(select count(*) from public.cafe_tables),'ssl',current_setting('ssl'),'app_connections',(select count(*) from pg_stat_activity where application_name='earvins-local-guest-http'));`));
