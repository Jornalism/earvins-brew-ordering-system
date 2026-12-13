// Connection-free, hash-pinned LOCAL preparation. Never executes SQL.
import assert from'node:assert/strict';
import{readSelectorSqlPackage}from'./selector-sql-package.v03.mjs';
export function localOrderWorkflow(){
 const packageSql=readSelectorSqlPackage(),sql=packageSql.proposal.replaceAll('\r\n','\n');
 const start='create or replace function private.place_order(',end='create or replace function private.read_customer_catalog(';
 assert(sql.indexOf(start)>=0&&sql.indexOf(start)===sql.lastIndexOf(start)&&sql.indexOf(end)>sql.indexOf(start),'SELECTOR_SQL_FUNCTION_BOUNDARY');
 let source=sql.slice(sql.indexOf(start),sql.indexOf(end));
 const replace=(old,next)=>{assert(source.includes(old)&&source.indexOf(old)===source.lastIndexOf(old),'SELECTOR_SQL_WORKFLOW_DRIFT');source=source.replace(old,()=>next);};
 replace('private.place_order(','private.local_place_order(');
 replace('  guest:=private.require_guest',`  if not private.local_order_capability()then raise exception 'Local capability required'using errcode='42501';end if;
  if exists(select 1 from jsonb_array_elements(p_items)x where not exists(select 1 from local_ordering.products a join public.products p on p.id=a.product_id where a.product_id=(x->>'product_id')::uuid and a.manifest_sha256=p.catalog_review->>'manifestSha256'))then raise exception 'Product not eligible'using errcode='22023';end if;
  guest:=private.require_guest`);
 replace('    return old_order;',"    if not old_order.is_local_test then raise exception 'Order channel mismatch'using errcode='42501';end if;\n    return old_order;");
 replace('request_payload,total_amount,created_at,status_updated_at,unpaid_expires_at)','request_payload,total_amount,created_at,status_updated_at,unpaid_expires_at,is_local_test)');
 replace('queue.allocated_at+cfg.unpaid_ttl) returning','queue.allocated_at+cfg.unpaid_ttl,true) returning');
 return packageSql.catalog+'\n'+source+`
 revoke all on function private.local_place_order(bytea,uuid,uuid,jsonb,bytea,boolean)from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance,earvins_local_order_server;
 grant execute on function private.local_place_order(bytea,uuid,uuid,jsonb,bytea,boolean)to earvins_local_order_server;
 `;
}
