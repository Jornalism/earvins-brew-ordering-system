import {isDeepStrictEqual as equal} from 'node:util';
import {requireBoundary} from './contracts.ts';
import type {Clock,RequestBinding,SessionVerifier,SessionPolicy,SessionEvidence} from './contracts.ts';
export class SessionBoundary {
 private evidence:SessionEvidence|null=null;
 private stopped=false;
 private original:SessionEvidence|null=null;
 private readonly policy:Readonly<SessionPolicy>;
 private readonly verifier:SessionVerifier|null;
 private readonly clock:Clock;
 constructor(verifier:SessionVerifier|null,policy:SessionPolicy,clock:Clock){
  this.verifier=verifier;this.clock=clock;
  requireBoundary(policy?.projectRef==='yzcyhxokibfyprpbkrkv'&&typeof policy.pinnedIdentityReference==='string'&&policy.pinnedIdentityReference.length>=8&&Number.isSafeInteger(policy.maximumLifetimeMs)&&policy.maximumLifetimeMs>0&&policy.maximumLifetimeMs<=900000);
  this.policy=Object.freeze({...policy});
 }
 assertCurrent(request:RequestBinding){
  requireBoundary(!this.stopped&&this.evidence);const e=this.evidence,now=this.clock();
  requireBoundary(e.accountActive===true&&e.roleActive===true&&e.identityConfirmed===true&&e.isAnonymous===false&&equal(e.factorCounts,{total:1,verifiedTotp:1,unverifiedTotp:0,unexpected:0}));
  requireBoundary(equal(e.binding,request)&&e.independentlyVerified===true&&e.identityReference===this.policy.pinnedIdentityReference&&typeof e.admissionReference==='string'&&e.admissionReference.length>=8&&e.activeRole==='developer'&&e.aal==='aal2'&&request.projectRef===this.policy.projectRef&&Number.isSafeInteger(e.issuedAt)&&Number.isSafeInteger(e.expiresAt)&&e.issuedAt<=now&&now<e.expiresAt&&e.expiresAt-e.issuedAt>0&&e.expiresAt-e.issuedAt<=this.policy.maximumLifetimeMs);
  if(this.original)requireBoundary(e.admissionReference===this.original.admissionReference&&e.issuedAt===this.original.issuedAt&&e.expiresAt<=this.original.expiresAt);
 }
 deadline(request:RequestBinding){this.assertCurrent(request);return this.evidence!.expiresAt;}
 async verify(request:RequestBinding,mode:'admit'|'revalidate'){
  try{requireBoundary(!this.stopped&&this.verifier&&(mode!=='admit'||!this.original));this.evidence=structuredClone(await this.verifier.verify(structuredClone(request),mode));this.assertCurrent(request);this.original??=structuredClone(this.evidence);}catch{this.stopped=true;this.evidence=null;requireBoundary(false);}
 }
}
