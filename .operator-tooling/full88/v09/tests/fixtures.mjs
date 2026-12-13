// SYNTHETIC MODEL ONLY. No durable database, actual approval or live session.
import assert from 'node:assert/strict';
import {fixture as catalogFixture,input,PHASE,SYNTHETIC_PACKAGE} from '../../v07/tests/fixtures.mjs';
import {CONTRACT} from '../../v07/src/readiness.ts';
import {prepareInjectedCoordinator} from '../src/wiring.ts';
export {input,PHASE,SYNTHETIC_PACKAGE};
export const SYNTHETIC_ADAPTER='9'.repeat(64);
const clone=x=>structuredClone(x);
export function fixture(mode='empty',options={}){
 const f=catalogFixture(mode,options.catalog||{}),used=new Set();let held=null,hold=false,serial=0,inspections=0,consumes=0,terminals=0,sessions=0,driverCalls=0;const grants=new Map();
 const backend={
  async inspect(reference,request,digest){inspections++;assert.equal(digest,SYNTHETIC_ADAPTER);if(options.inspectError)throw Error('SYNTHETIC_PRIVATE_FAILURE');const grant={grantId:reference,binding:clone(request),issuedAt:f.clock.now()-1,expiresAt:f.clock.now()+10000,attestations:{schema:'ACCEPTED',schemaSqlSha256:CONTRACT.selectorSqlSha256,backupRecovery:'ACCEPTED',ownerCatalogRules:'APPROVED'}};options.grantHook?.(grant);grants.set(reference,clone(grant));return{state:used.has(reference)?'USED':options.approvalState||'AUTHORIZED',authorityVerified:options.authorityVerified??true,grant};},
  async atomicConsume(grant,request,digest,now){consumes++;assert.equal(digest,SYNTHETIC_ADAPTER);assert(!held&&!hold&&!used.has(grant.grantId)&&!options.externalLease);assert.deepEqual(grant,grants.get(grant.grantId));assert(now<grant.expiresAt);used.add(grant.grantId);held={leaseId:'SYNTHETIC_DURABLE_LEASE_'+(++serial),grantId:grant.grantId,resource:request.projectRef+':full88',expiresAt:grant.expiresAt};if(options.consumeError){hold=true;throw Error('SYNTHETIC_CONSUME_RESPONSE_LOST');}return{state:'CONSUMED',binding:clone(request),lease:clone(held)};},
  async assertExclusive(lease,request,digest,now){assert.equal(digest,SYNTHETIC_ADAPTER);assert(!hold&&!options.revokeLease&&held&&held.leaseId===lease.leaseId&&now<lease.expiresAt);return{state:'ACTIVE',binding:clone(request),lease:clone(held)};},
  async atomicTerminal(lease,request,digest,outcome,result){terminals++;assert.equal(digest,SYNTHETIC_ADAPTER);assert.deepEqual(lease,held);if(options.terminalError){hold=true;throw Error('SYNTHETIC_TERMINAL_RESPONSE_LOST');}if(outcome==='COMPLETE')assert(f.clock.now()<held.expiresAt&&!result.requiresReconciliation);hold=outcome==='HOLD';const answer={state:outcome,binding:clone(request),lease:clone(held)};if(!hold)held=null;return answer;}
 };
 const issued=f.clock.now()-1,expires=f.clock.now()+9000;
 const sessionVerifier={async verify(request,mode){sessions++;const e={independentlyVerified:true,binding:clone(request),identityReference:'SYNTHETIC_PINNED_IDENTITY',admissionReference:'SYNTHETIC_SESSION_ADMISSION',accountActive:true,roleActive:true,identityConfirmed:true,isAnonymous:false,activeRole:'developer',aal:'aal2',factorCounts:{total:1,verifiedTotp:1,unverifiedTotp:0,unexpected:0},issuedAt:issued,expiresAt:expires};options.sessionHook?.(e,mode,sessions);if(options.sessionError)throw Error('SYNTHETIC_SESSION_UNAVAILABLE');return e;}};
 const boundary={projectRef:input.packet.projectRef,databaseRole:'authenticated',credentialClass:'PINNED_DEVELOPER_AAL2',automaticRetries:0,automaticRefresh:false,automaticReauthentication:false,...options.driverBoundary};
 const driver={boundary,async execute(call,context){
  driverCalls++;const {operation,args,mutating}=call,origin='https://'+input.packet.projectRef+'.supabase.co';
  let path='/rest/v1/'+(operation==='tableRows'?'cafe_tables':operation==='getRule'?'product_selection_rules':operation==='getPair'?'product_size_selector_choices':operation==='setAvailabilityVersioned'?'products':args[0]);
  if(operation==='rpc')path='/rest/v1/rpc/'+args[0];
  if(operation==='image'||operation==='upload')path='/storage/v1/object/'+(mutating?'':'authenticated/')+'earvins-product-images/'+args[0];
  const event={method:operation==='setAvailabilityVersioned'?'PATCH':mutating?'POST':'GET',origin,path};options.beforeDispatch?.(call,event,context,f);
  if(!options.noDispatch)context.beforeDispatch({...event,...options.eventOverride});
  if(options.duplicateDispatch||options.duplicateOnlyWrites&&mutating)context.beforeDispatch(event);
  if(options.hangOperation===operation)return new Promise(()=>{});
  if(options.delayWriteMs&&mutating)await new Promise(resolve=>setTimeout(resolve,options.delayWriteMs));
  const fn=f.adapter[operation];assert.equal(typeof fn,'function');const data=await fn(...args);options.afterOperation?.(call,f);
  return{operation:options.wrongReply||options.wrongWriteReply&&mutating?'WRONG':operation,data:mutating?null:data};
 }};
 const policy={projectRef:input.packet.projectRef,pinnedIdentityReference:'SYNTHETIC_PINNED_IDENTITY',maximumLifetimeMs:10000};
 const settings={backend,sessionVerifier,driver,sessionPolicy:policy,reviewedV07PackageSha256:SYNTHETIC_PACKAGE,reviewedV09ArtifactSha256:SYNTHETIC_ADAPTER,clock:()=>f.clock.now(),timeoutMs:1000};
 return{f,backend,sessionVerifier,driver,policy,settings,create:()=>prepareInjectedCoordinator(settings),used,get held(){return clone(held);},get hold(){return hold;},get inspections(){return inspections;},get consumes(){return consumes;},get terminals(){return terminals;},get sessions(){return sessions;},get driverCalls(){return driverCalls;}};
}
