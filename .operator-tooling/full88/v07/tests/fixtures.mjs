// SYNTHETIC ONLY. No genuine approvals, sessions, identifiers or persistence.
import assert from 'node:assert/strict';
import {loadPacket,rowKey,TABLES} from '../src/packet.ts';
import {CONTRACT} from '../src/readiness.ts';
import {Stop} from '../src/types.ts';
export const SYNTHETIC_PACKAGE='d'.repeat(64);
export const input=loadPacket(SYNTHETIC_PACKAGE);
export const PHASE=CONTRACT.phases;
const clone=x=>structuredClone(x);
export function fixture(mode='empty',options={}){
 const clock={value:100000,now(){return this.value;},advance(n){this.value+=n;}};
 const rows=Object.fromEntries(TABLES.map(t=>[t,mode==='empty'?[]:clone(input.packet.insertOnlyRows[t])]));
 let serial=1,mutations=0;const operations=[],historicalOrders=[{id:'SYNTHETIC_HISTORICAL_ORDER',total:321}];
 const stamp=p=>{p.updated_at='2026-10-30T00:00:'+String(serial++%60).padStart(2,'0')+'.123456Z';p.price_revision??=1;};
 for(const p of rows.products){stamp(p);if(mode==='priced'||mode==='published'||mode==='available')p.price_is_approved=true;if(mode==='published'||mode==='available')p.catalog_publication_state='published';if(mode==='available')p.is_available=true;}
 const images=new Map(mode==='empty'?[]:input.packet.images.map(i=>[i.storagePath,input.sourceImage(i.productId)]));
 const tables=clone(options.tables||[]);
 const auth={role:'developer',aal:'aal2',identity:true,active:true};
 async function mutation(name,fn){operations.push({kind:'write',name});mutations++;if(options.failBeforeWriteAt===mutations)throw Error('SYNTHETIC_BEFORE_DISPATCH_FAILURE');fn();if(options.afterWrite)options.afterWrite(mutations);if(options.ambiguousAt===mutations)throw Error('SYNTHETIC_RESPONSE_LOST');}
 const adapter={
  async authorizeDeveloperMfa(){operations.push({kind:'auth'});if(options.authHook)await options.authHook();assert(auth.identity&&auth.active&&auth.role==='developer'&&auth.aal==='aal2');},
  async inventory(t){operations.push({kind:'read',name:t});if(options.inventoryHook)await options.inventoryHook(t);return clone(rows[t]);},
  async list(t,id){operations.push({kind:'read',name:t});return clone(rows[t].filter(r=>r.product_id===id));},
  async get(t,id){operations.push({kind:'read',name:t});assert(!['product_selection_rules','product_size_selector_choices'].includes(t));return clone(rows[t].find(r=>r.id===id)||null);},
  async getRule(id){operations.push({kind:'read',name:'rule'});return clone(rows.product_selection_rules.find(r=>r.product_id===id)||null);},
  async getPair(key){operations.push({kind:'read',name:'pair'});return clone(rows.product_size_selector_choices.find(r=>rowKey('product_size_selector_choices',r)===rowKey('product_size_selector_choices',key))||null);},
  async insert(t,row){await mutation(t,()=>{if(t==='cafe_tables'){assert.deepEqual(Object.keys(row).sort(),['is_active','table_number']);const n=row.table_number;tables.push({...row,id:`11111111-1111-4111-8111-${String(n).padStart(12,'0')}`,qr_identifier:`22222222-2222-4222-8222-${String(n).padStart(12,'0')}`});}else{const r=clone(row);if(t==='products')stamp(r);rows[t].push(r);}});},
  async image(p){operations.push({kind:'read',name:'image'});return images.has(p)?Buffer.from(images.get(p)):null;},
  async upload(p,b){await mutation('upload',()=>{assert(!images.has(p));images.set(p,Buffer.from(b));});},
  async rpc(name,args){await mutation(name,()=>{const p=rows.products.find(p=>p.id===args.p_product_id);assert(p);if(name==='approve_product_prices'){assert.equal(Number(p.price_revision),args.p_expected_revision);p.price_is_approved=true;p.price_is_test_placeholder=false;}else{assert.equal(name,'publish_product');assert.equal(p.updated_at,args.p_expected_updated_at);p.catalog_publication_state='published';}stamp(p);});},
  async setAvailabilityVersioned(id,version,value){await mutation('availability',()=>{const p=rows.products.find(p=>p.id===id);assert.equal(p.updated_at,version);p.is_available=value;stamp(p);});},
  async tableRows(){operations.push({kind:'read',name:'tables'});return clone(tables);}
 };
 const used=new Set();let held=null,needsReconciliation=false;let finishCalls=0;
 const port={
  async inspect(reference,request){if(options.inspectError)throw Error('SYNTHETIC_INSPECTION_UNAVAILABLE');const binding=clone(request);const grant={grantId:String(reference||''),binding,issuedAt:clock.value-1,expiresAt:clock.value+10000,attestations:{schema:'ACCEPTED',schemaSqlSha256:CONTRACT.selectorSqlSha256,backupRecovery:'ACCEPTED',ownerCatalogRules:'APPROVED'}};if(options.grantHook)options.grantHook(grant);return grant;},
  async consumeOnce(grant,request){if(used.has(grant.grantId))throw new Stop('APPROVAL_REUSED');if(held||needsReconciliation||options.externalLease)throw new Stop('PROTECTED_PROJECT_LEASE_CONFLICT');used.add(grant.grantId);held={leaseId:'SYNTHETIC_LEASE_'+used.size,grantId:grant.grantId,resource:request.projectRef+':full88',expiresAt:grant.expiresAt};if(options.consumeError)throw Error('SYNTHETIC_CONSUMPTION_UNCONFIRMED');return clone(held);},
  async assertLease(lease){assert(held&&held.leaseId===lease.leaseId&&!needsReconciliation&&clock.value<lease.expiresAt);},
  async finish(lease,result){finishCalls++;assert(held&&held.leaseId===lease.leaseId);if(options.finishError)throw Error('SYNTHETIC_TERMINAL_RECORD_LOST');if(result.status==='PASS')assert(clock.value<lease.expiresAt);needsReconciliation=result.requiresReconciliation;held=null;}
 };
 return{adapter,port,clock,auth,rows,images,tables,operations,historicalOrders,used,get mutations(){return mutations;},get finishCalls(){return finishCalls;},get needsReconciliation(){return needsReconciliation;}};
}
