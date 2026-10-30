import {readFile} from 'node:fs/promises';
import {ROOT,assert} from './local-guest-db-tools.mjs';
export async function localOrderWorkflow(){
 let source=await readFile(new URL('supabase/migrations/20261015000200_security_and_workflow.sql',ROOT),'utf8');
 source=source.slice(source.indexOf('create function private.place_order('),source.indexOf('create function private.read_guest_order('));
 const replace=(old,next)=>{assert(source.includes(old),'Workflow source changed');source=source.replace(old,()=>next);};
 replace('private.place_order(','private.local_place_order(');
 replace('  guest:=private.require_guest',`  if not private.local_order_capability() then raise exception 'Local capability required' using errcode='42501';end if;
  if exists(select 1 from jsonb_array_elements(p_items) x where not exists(select 1 from local_ordering.products a join public.products p on p.id=a.product_id where a.product_id=(x->>'product_id')::uuid and a.manifest_sha256=p.catalog_review->>'manifestSha256')) then raise exception 'Product not eligible' using errcode='22023';end if;
  guest:=private.require_guest`);
 replace('    return old_order;',"    if not old_order.is_local_test then raise exception 'Order channel mismatch' using errcode='42501';end if;\n    return old_order;");
 replace('request_payload,total_amount,created_at,status_updated_at,unpaid_expires_at)','request_payload,total_amount,created_at,status_updated_at,unpaid_expires_at,is_local_test)');
 replace('queue.allocated_at+cfg.unpaid_ttl) returning','queue.allocated_at+cfg.unpaid_ttl,true) returning');
 replace('prod.id,line,prod.name,',"prod.id,line,regexp_replace(prod.name,' — (photo P[0-9]+ [(]presentation review[)]|identity review|name review)$',''),");
 return source;
}
