import {isDeepStrictEqual as equal} from 'node:util';
import type {ApprovalPort} from '../../v07/src/types.ts';
import {CONTRACT} from '../../v07/src/readiness.ts';
import {requireBoundary} from './contracts.ts';
import type {Binding,RequestBinding,Grant,Lease,Result,ProtectedBackend,Clock} from './contracts.ts';
import type {SessionBoundary} from './session.ts';
export class ProtectedApprovalAdapter implements ApprovalPort {
 private inspected:Grant|null=null;
 private lease:Lease|null=null;
 private bound:RequestBinding|null=null;
 private consumed=false;
 private terminal=false;
 private readonly base:Readonly<Binding>;
 private readonly backend:ProtectedBackend|null;
 private readonly adapterDigest:string;
 private readonly session:SessionBoundary;
 private readonly clock:Clock;
 constructor(backend:ProtectedBackend|null,base:Binding,adapterDigest:string,session:SessionBoundary,clock:Clock){
  this.backend=backend;this.adapterDigest=adapterDigest;this.session=session;this.clock=clock;
  requireBoundary(/^[a-f0-9]{64}$/.test(adapterDigest));this.base=Object.freeze(structuredClone(base));
 }
 request(){requireBoundary(this.bound&&this.lease&&!this.terminal);return structuredClone(this.bound);}
 deadline(){this.request();return this.lease!.expiresAt;}
 private scope(request:RequestBinding){
  const {phase,attemptId,...base}=request;
  requireBoundary(equal(base,this.base)&&CONTRACT.phases.includes(phase)&&/^[A-Za-z0-9_-]{8,100}$/.test(attemptId));
 }
 private grant(grant:Grant,request:RequestBinding){
  const now=this.clock();requireBoundary(grant&&equal(grant.binding,request)&&typeof grant.grantId==='string'&&grant.grantId.length>=8&&Number.isSafeInteger(grant.issuedAt)&&Number.isSafeInteger(grant.expiresAt)&&grant.issuedAt<=now&&now<grant.expiresAt&&grant.expiresAt>grant.issuedAt&&grant.expiresAt-grant.issuedAt<=CONTRACT.maximumGrantMilliseconds&&grant.attestations?.schema==='ACCEPTED'&&grant.attestations.schemaSqlSha256===CONTRACT.selectorSqlSha256&&grant.attestations.backupRecovery==='ACCEPTED'&&grant.attestations.ownerCatalogRules==='APPROVED');
 }
 async inspect(reference:unknown,request:RequestBinding):Promise<Grant>{
  requireBoundary(this.backend&&!this.terminal&&!this.inspected&&reference!==undefined&&reference!==null);this.scope(request);
  await this.session.verify(request,'admit');const found=await this.backend.inspect(reference,structuredClone(request),this.adapterDigest);
  requireBoundary(found?.state==='AUTHORIZED'&&found.authorityVerified===true);this.grant(found.grant,request);this.session.assertCurrent(request);
  this.bound=structuredClone(request);this.inspected=structuredClone(found.grant);return structuredClone(found.grant);
 }
 async consumeOnce(grant:Grant,request:RequestBinding):Promise<Lease>{
  requireBoundary(this.backend&&!this.terminal&&!this.consumed&&this.inspected&&equal(grant,this.inspected)&&equal(request,this.bound));this.scope(request);this.grant(grant,request);this.session.assertCurrent(request);
  this.consumed=true; // An unknown consumption result is never retried.
  const result=await this.backend.atomicConsume(structuredClone(grant),structuredClone(request),this.adapterDigest,this.clock());
  requireBoundary(result?.state==='CONSUMED'&&equal(result.binding,request));const l=result.lease;
  requireBoundary(l&&l.grantId===grant.grantId&&l.resource===request.projectRef+':full88'&&l.expiresAt===grant.expiresAt&&typeof l.leaseId==='string'&&l.leaseId.length>=8);
  this.lease=structuredClone(l);await this.assertLease(l,request);return structuredClone(l);
 }
 async assertLease(lease:Lease,request:RequestBinding){
  requireBoundary(this.backend&&!this.terminal&&equal(this.bound,request)&&equal(this.lease,lease)&&this.clock()<lease.expiresAt);this.session.assertCurrent(request);
  const state=await this.backend.assertExclusive(structuredClone(lease),structuredClone(request),this.adapterDigest,this.clock());
  requireBoundary(state?.state==='ACTIVE'&&equal(state.binding,request)&&equal(state.lease,lease)&&this.clock()<lease.expiresAt);this.session.assertCurrent(request);
 }
 async guard(){const request=this.request();requireBoundary(this.lease);await this.assertLease(this.lease,request);}
 async finish(lease:Lease,result:Result){
  requireBoundary(this.backend&&!this.terminal&&this.bound&&equal(lease,this.lease)&&result.phase===this.bound.phase);this.terminal=true;
  let outcome:'COMPLETE'|'CLOSED_NO_WRITE'|'HOLD'=result.requiresReconciliation||result.counters.mutationAttempts>0&&result.status!=='PASS'?'HOLD':'CLOSED_NO_WRITE';
  if(result.status==='PASS'){
   try{requireBoundary(this.clock()<lease.expiresAt&&result.counters.confirmedWrites===result.counters.mutationAttempts);this.session.assertCurrent(this.bound);outcome='COMPLETE';}catch{outcome='HOLD';}
  }
  const stored=await this.backend.atomicTerminal(structuredClone(lease),structuredClone(this.bound),this.adapterDigest,outcome,structuredClone(result));
  requireBoundary(stored?.state===outcome&&equal(stored.binding,this.bound)&&equal(stored.lease,lease)&&!(result.status==='PASS'&&outcome!=='COMPLETE'));
 }
}
