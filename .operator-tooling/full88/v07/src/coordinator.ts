import {CONTRACT,initialReadiness,successfulReadiness} from './readiness.ts';
import {loadPacket,rowKey,sameRow,id,hash,TABLES} from './packet.ts';
import {need,Stop} from './types.ts';
import {isDeepStrictEqual} from 'node:util';
import {publicFailureCode} from './failure-codes.ts';
import type {Adapter,ApprovalPort,Counters,Grant,Lease,Packet,Phase,RequestBinding,Result,Row} from './types.ts';

const locks=new Set<string>(); // Process-local only. Protected port MUST enforce cross-process exclusion.
const version=(p:Row)=>{need(typeof p.updated_at==='string'&&Number.isFinite(Date.parse(p.updated_at)),'DB_REVISION_REQUIRED');return p.updated_at;};
const revision=(p:Row)=>{need(Number.isSafeInteger(Number(p.price_revision))&&Number(p.price_revision)>=0,'DB_PRICE_REVISION_REQUIRED');return Number(p.price_revision);};
const same=(a:unknown,b:unknown)=>isDeepStrictEqual(a,b);

export class Coordinator {
 private terminal=false;
 private running=false;
 private readonly adapter:Adapter;
 private readonly port:ApprovalPort|null;
 private readonly clock:()=>number;
 private readonly packageHash:string;
 constructor(options:{adapter:Adapter;approvalPort?:ApprovalPort|null;reviewedV07PackageSha256:string;clock?:()=>number}){
  this.adapter=options.adapter;this.port=options.approvalPort??null;this.clock=options.clock??Date.now;this.packageHash=options.reviewedV07PackageSha256;
 }
 async run(phase:Phase,attemptId:string,approvalReference:unknown):Promise<Result>{
  const counts:Counters={authChecks:0,reads:0,mutationAttempts:0,confirmedWrites:0};
  const base=(status:Result['status'],code:string,readiness:Row={}):Result=>({version:7,phase,status,code,counters:{...counts},requiresReconciliation:counts.mutationAttempts>0&&status!=='PASS',readiness});
  if(this.running)return base('BLOCKED','CONCURRENT_INITIALIZATION');
  if(this.terminal)return base('BLOCKED','STOPPED_NO_RETRY');
  if(!this.port){this.terminal=true;return base('BLOCKED','PROTECTED_APPROVAL_PORT_UNCONFIGURED');}
  this.running=true;let lease:Lease|undefined,request:RequestBinding|undefined,resource='',acquired=false,finishAttempted=false,consumptionUnconfirmed=false;
  let ready:Row={};let grant:Grant|undefined;
  try{
   need(CONTRACT.phases.includes(phase),'UNSUPPORTED_PHASE');
   need(typeof attemptId==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(attemptId),'ATTEMPT_REQUIRED');
   need(approvalReference!==null&&approvalReference!==undefined,'APPROVAL_REFERENCE');
   const loaded=loadPacket(this.packageHash),{packet,binding}=loaded;ready=initialReadiness(packet);
   request=Object.freeze({...binding,phase,attemptId});resource=binding.projectRef+':full88';
   need(!locks.has(resource),'CONCURRENT_INITIALIZATION');locks.add(resource);acquired=true;
   grant=await this.port.inspect(approvalReference,request);
   need(grant&&same(grant.binding,request),'APPROVAL_SCOPE_OR_ARTIFACT_MISMATCH');
   need(typeof grant.grantId==='string'&&grant.grantId.length>=8,'APPROVAL_REFERENCE');
   const time=this.clock();
   need(Number.isSafeInteger(grant.issuedAt)&&Number.isSafeInteger(grant.expiresAt)&&grant.issuedAt<=time&&time<grant.expiresAt&&grant.expiresAt>grant.issuedAt&&grant.expiresAt-grant.issuedAt<=CONTRACT.maximumGrantMilliseconds,'APPROVAL_EXPIRED_OR_INVALID');
   need(grant.attestations?.schema==='ACCEPTED'&&grant.attestations.schemaSqlSha256===CONTRACT.selectorSqlSha256&&grant.attestations.backupRecovery==='ACCEPTED'&&grant.attestations.ownerCatalogRules==='APPROVED','INDEPENDENT_ADMISSION_REQUIRED');
   const approvedDeadline=grant.expiresAt;
   consumptionUnconfirmed=true;
   lease=await this.port.consumeOnce(grant,request);
   need(lease&&lease.grantId===grant.grantId&&lease.resource===resource&&typeof lease.leaseId==='string'&&lease.leaseId.length>=8&&lease.expiresAt===approvedDeadline,'EXCLUSIVE_CONSUMED_LEASE_REQUIRED');
   consumptionUnconfirmed=false;
   const deadline=approvedDeadline,port=this.port,held=lease,bound=request;
   let lastObserved=time;
   const checkTime=()=>{const now=this.clock();need(Number.isSafeInteger(now)&&now>=lastObserved&&now<deadline,'DEADLINE');lastObserved=now;};
   const guard=async()=>{checkTime();await port.assertLease(held,bound);checkTime();};
   const auth=async()=>{await guard();counts.authChecks++;await this.adapter.authorizeDeveloperMfa();await guard();};
   const read=async<T>(fn:()=>Promise<T>)=>{await guard();counts.reads++;const value=await fn();await guard();return value;};
   const write=async(fn:()=>Promise<unknown>,confirm:()=>Promise<void>)=>{
    await auth();await guard();counts.mutationAttempts++;
    await fn();await guard();await confirm();await guard();counts.confirmedWrites++;
   };
   const optionReadback=async(productId:string)=>{
    for(const table of TABLES.filter(t=>!['categories','menu_sections','products'].includes(t))){
     const expected=packet.insertOnlyRows[table].filter(r=>r.product_id===productId);
     const actual=await read(()=>this.adapter.list(table,productId));
     need(Array.isArray(actual)&&actual.length===expected.length,'PRODUCT_OPTIONS_CHANGED');
     const seen=new Set<string>();
     for(const r of actual){const key=rowKey(table,r),wanted=expected.find(e=>rowKey(table,e)===key);need(wanted&&!seen.has(key)&&sameRow(wanted,r),'PRODUCT_OPTIONS_CHANGED');seen.add(key);}
    }
   };
   // No catalog/Storage dispatch can precede protected admission and exact AAL2 identity.
   await auth();
   if(phase==='INITIALIZE_8_DB_GENERATED_TABLES'){
    const before=structuredClone(await read(()=>this.adapter.tableRows()));this.tables(before,false);
    for(let n=1;n<=8;n++)if(!before.some(r=>r.table_number===n)){
     await write(()=>this.adapter.insert('cafe_tables',{table_number:n,is_active:true}),async()=>{const current=await read(()=>this.adapter.tableRows());this.tables(current,false);need(current.some(r=>r.table_number===n),'TABLE_INSERT_UNCONFIRMED');this.preserveTables(before,current);});
    }
    const final=await read(()=>this.adapter.tableRows());this.tables(final,true);this.preserveTables(before,final);
   }else{
    const inventory:Record<string,Row[]>={};
    // Preflight the ENTIRE catalog and all existing image bytes before first mutation.
    for(const table of TABLES){const rows=await read(()=>this.adapter.inventory(table));need(Array.isArray(rows),'CATALOG_READ_UNCONFIRMED');inventory[table]=rows;this.rows(packet,table,rows,phase,phase==='STAGE_88_DRAFTS_IMAGES_INSERT_ONLY');}
    const existingImages=new Set<string>();
    for(const im of packet.images){const b=await read(()=>this.adapter.image(im.storagePath));if(b!==null){need(Buffer.isBuffer(b)&&b.length===im.bytes&&hash(b)===im.sha256,'HOSTED_IMAGE_CONFLICT');existingImages.add(im.productId);}else need(phase==='STAGE_88_DRAFTS_IMAGES_INSERT_ONLY','HOSTED_IMAGE_MISSING');}
    if(phase==='STAGE_88_DRAFTS_IMAGES_INSERT_ONLY'){
     for(const table of TABLES)for(const expected of packet.insertOnlyRows[table])if(!inventory[table].some(r=>rowKey(table,r)===rowKey(table,expected))){
      await write(()=>this.adapter.insert(table,structuredClone(expected)),async()=>{
       const row=await read(()=>this.lookup(table,expected));need(row&&sameRow(expected,row),'INSERT_READBACK_MISMATCH');if(table==='products'){version(row);revision(row);}
      });
     }
     for(const im of packet.images)if(!existingImages.has(im.productId)){
      const b=loaded.sourceImage(im.productId);
      await write(()=>this.adapter.upload(im.storagePath,b),async()=>{const after=await read(()=>this.adapter.image(im.storagePath));need(after&&after.length===im.bytes&&hash(after)===im.sha256,'IMAGE_UPLOAD_UNCONFIRMED');});
     }
    }else for(const wanted of packet.insertOnlyRows.products){
     const current=await read(()=>this.adapter.get('products',id(wanted.id)));need(current,'PRODUCT_MISSING');this.product(wanted,current,phase);
     const beforeVersion=version(current),beforePriceRevision=revision(current);
     await optionReadback(id(wanted.id));
     const fence=await read(()=>this.adapter.get('products',id(wanted.id)));
     need(fence&&version(fence)===beforeVersion&&revision(fence)===beforePriceRevision,'PRODUCT_CHANGED_DURING_READBACK');
     if(phase==='APPROVE_88_OWNER_PRICES'&&current.price_is_approved!==true){
      await write(()=>this.adapter.rpc('approve_product_prices',{p_product_id:id(wanted.id),p_expected_revision:revision(current),p_expected_base_price:Number(wanted.base_price),p_confirm_owner_prices:true,p_reason:'Owner-approved full88 packet '+binding.packetSha256}),async()=>{const after=await read(()=>this.adapter.get('products',id(wanted.id)));need(after&&after.price_is_approved===true&&after.price_is_test_placeholder===false,'PRICE_APPROVAL_UNCONFIRMED');this.product(wanted,after,phase);await optionReadback(id(wanted.id));});
     }
     if(phase==='PUBLISH_88_STILL_UNAVAILABLE'&&current.catalog_publication_state==='draft'){
      await write(()=>this.adapter.rpc('publish_product',{p_product_id:id(wanted.id),p_expected_updated_at:version(current),p_expected_price_revision:revision(current),p_reason:'Owner-approved full88 publication '+binding.packetSha256}),async()=>{const after=await read(()=>this.adapter.get('products',id(wanted.id)));need(after&&after.catalog_publication_state==='published'&&after.is_available===false,'PUBLICATION_UNCONFIRMED');this.product(wanted,after,phase);});
     }
     if(phase==='SET_88_OWNER_AVAILABILITY'){
      const decision=packet.ownerDecisions.find(d=>d.productId===wanted.id);need(decision&&typeof decision.available==='boolean','OWNER_AVAILABILITY');
      if(current.is_available!==decision.available)await write(()=>this.adapter.setAvailabilityVersioned(id(wanted.id),version(current),decision.available as boolean),async()=>{const after=await read(()=>this.adapter.get('products',id(wanted.id)));need(after&&after.is_available===decision.available,'AVAILABILITY_UNCONFIRMED');this.product(wanted,after,phase);});
     }
    }
    // Final exact readback, including extra/duplicate records and selector keys.
    for(const table of TABLES){const rows=await read(()=>this.adapter.inventory(table));this.rows(packet,table,rows,phase,false);if(table==='products')for(const p of rows){
     if(phase==='APPROVE_88_OWNER_PRICES')need(p.price_is_approved===true,'PRICE_PHASE_INCOMPLETE');
     if(phase==='PUBLISH_88_STILL_UNAVAILABLE')need(p.catalog_publication_state==='published'&&p.is_available===false,'PUBLICATION_PHASE_INCOMPLETE');
     if(phase==='SET_88_OWNER_AVAILABILITY')need(p.is_available===packet.ownerDecisions.find(d=>d.productId===p.id)?.available,'AVAILABILITY_PHASE_INCOMPLETE');
    }}
    for(const im of packet.images){const b=await read(()=>this.adapter.image(im.storagePath));need(b&&b.length===im.bytes&&hash(b)===im.sha256,'FINAL_IMAGE_READBACK');}
   }
   await guard();const result=base('PASS','PHASE_READBACK_COMPLETE',successfulReadiness(packet,phase));
   // finish must atomically enforce its own deadline and record the terminal
   // outcome before releasing exclusivity. No database work follows it.
   finishAttempted=true;await this.port.finish(lease,result);return result;
  }catch(error){
   this.terminal=true;
   const code=publicFailureCode(error);
   const result=base(counts.mutationAttempts>0||consumptionUnconfirmed?'STOP_RECONCILIATION_REQUIRED':'BLOCKED',code,ready);
   if(consumptionUnconfirmed)result.requiresReconciliation=true;
   // Terminal marker/hold must survive failures and lease expiry. No rollback or retry.
   if(lease&&!finishAttempted)try{finishAttempted=true;await this.port.finish(lease,result);}catch{/* No second attempt or raw error output. */}
   return result;
  }finally{this.running=false;if(acquired)locks.delete(resource);}
 }
 private lookup(table:string,row:Row){
  if(table==='product_selection_rules')return this.adapter.getRule(id(row.product_id));
  if(table==='product_size_selector_choices')return this.adapter.getPair({product_id:row.product_id,size_option_id:row.size_option_id,kind:row.kind,flavor_option_id:row.flavor_option_id,temperature_option_id:row.temperature_option_id});
  return this.adapter.get(table,id(row.id));
 }
 private product(expected:Row,actual:Row,phase:Phase){
  const stable={...expected};delete stable.is_available;delete stable.price_is_approved;delete stable.catalog_publication_state;
  need(sameRow(stable,actual),'PRODUCT_CONFLICT');version(actual);revision(actual);
  need(actual.price_is_test_placeholder===false,'UNAPPROVED_TEST_PRICE');
  if(phase==='STAGE_88_DRAFTS_IMAGES_INSERT_ONLY')need(actual.catalog_publication_state==='draft'&&actual.is_available===false&&actual.price_is_approved===false,'STAGING_STATE_CONFLICT');
  if(phase==='APPROVE_88_OWNER_PRICES')need(actual.catalog_publication_state==='draft'&&actual.is_available===false&&typeof actual.price_is_approved==='boolean','PRICE_STATE_CONFLICT');
  if(phase==='PUBLISH_88_STILL_UNAVAILABLE')need(['draft','published'].includes(String(actual.catalog_publication_state))&&actual.is_available===false&&actual.price_is_approved===true,'PUBLICATION_STATE_CONFLICT');
  if(phase==='SET_88_OWNER_AVAILABILITY')need(actual.catalog_publication_state==='published'&&actual.price_is_approved===true&&typeof actual.is_available==='boolean','AVAILABILITY_STATE_CONFLICT');
 }
 private rows(packet:Packet,table:string,rows:Row[],phase:Phase,allowMissing:boolean){
  need(Array.isArray(rows),'INVALID_CATALOG_ROWS');const expected=packet.insertOnlyRows[table],seen=new Set<string>();
  need(rows.length<=expected.length&&(allowMissing||rows.length===expected.length),'CATALOG_COUNT_CONFLICT');
  for(const r of rows){const key=rowKey(table,r);need(!seen.has(key),'DUPLICATE_RECORD');seen.add(key);const target=expected.find(e=>rowKey(table,e)===key);need(target,'OUT_OF_PLAN_RECORD');if(table==='products')this.product(target,r,phase);else need(sameRow(target,r),'CATALOG_OPTION_CONFLICT');}
 }
 private tables(rows:Row[],complete:boolean){
  need(Array.isArray(rows)&&rows.length<=8&&(!complete||rows.length===8),'TABLE_COUNT_CONFLICT');const numbers=new Set(),ids=new Set(),tokens=new Set();
  for(const r of rows){need(Number.isInteger(r.table_number)&&Number(r.table_number)>=1&&Number(r.table_number)<=8&&r.is_active===true,'TABLE_STATE_CONFLICT');const rid=id(r.id),token=id(r.qr_identifier);need(!numbers.has(r.table_number)&&!ids.has(rid)&&!tokens.has(token),'TABLE_DUPLICATE');numbers.add(r.table_number);ids.add(rid);tokens.add(token);}
 }
 private preserveTables(before:Row[],after:Row[]){for(const old of before){const now=after.find(r=>r.table_number===old.table_number);need(now&&now.id===old.id&&now.qr_identifier===old.qr_identifier&&now.is_active===old.is_active,'EXISTING_TABLE_IDENTITY_CHANGED');}}
}

/** Intentionally no live client, environment loader, credentials or approval store. */
export function productionCoordinator():never {throw new Stop('PROTECTED_APPROVAL_PORT_UNCONFIGURED');}
