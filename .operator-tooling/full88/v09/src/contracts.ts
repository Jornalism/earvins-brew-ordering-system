import type {Binding,RequestBinding,Grant,Lease,Result,Row} from '../../v07/src/types.ts';
export type {Binding,RequestBinding,Grant,Lease,Result,Row};
export type Clock=()=>number;
/** These are trusted injected boundaries, NOT caller-provided authentication claims. */
export interface ProtectedBackend {
 inspect(reference:unknown,request:RequestBinding,adapterDigest:string):Promise<{state:'AUTHORIZED';authorityVerified:true;grant:Grant}>;
 atomicConsume(grant:Grant,request:RequestBinding,adapterDigest:string,now:number):Promise<{state:'CONSUMED';binding:RequestBinding;lease:Lease}>;
 assertExclusive(lease:Lease,request:RequestBinding,adapterDigest:string,now:number):Promise<{state:'ACTIVE';binding:RequestBinding;lease:Lease}>;
 /** Must durably hold unresolved/unknown outcomes across crashes and lease expiry. */
 atomicTerminal(lease:Lease,request:RequestBinding,adapterDigest:string,outcome:'COMPLETE'|'CLOSED_NO_WRITE'|'HOLD',result:Result):Promise<{state:'COMPLETE'|'CLOSED_NO_WRITE'|'HOLD';binding:RequestBinding;lease:Lease}>;
}
export interface SessionPolicy {projectRef:string;pinnedIdentityReference:string;maximumLifetimeMs:number}
export interface SessionEvidence {independentlyVerified:true;binding:RequestBinding;identityReference:string;admissionReference:string;accountActive:true;roleActive:true;identityConfirmed:true;isAnonymous:false;activeRole:'developer';aal:'aal2';factorCounts:{total:1;verifiedTotp:1;unverifiedTotp:0;unexpected:0};issuedAt:number;expiresAt:number}
export interface SessionVerifier {verify(request:RequestBinding,mode:'admit'|'revalidate'):Promise<SessionEvidence>}
export type Operation='inventory'|'list'|'get'|'getRule'|'getPair'|'insert'|'image'|'upload'|'rpc'|'setAvailabilityVersioned'|'tableRows';
export interface Call {operation:Operation;args:unknown[];mutating:boolean}
export interface Dispatch {method:'GET'|'POST'|'PATCH';origin:string;path:string}
export interface WireContext {signal:AbortSignal;beforeDispatch(event:Dispatch):void}
export interface TransportDriver {
 boundary:{projectRef:string;databaseRole:'authenticated';credentialClass:'PINNED_DEVELOPER_AAL2';automaticRetries:0;automaticRefresh:false;automaticReauthentication:false};
 /** One SDK HTTP operation, fully read body, no hidden refresh/retry/redirect. */
 execute(call:Call,context:WireContext):Promise<{operation:Operation;data:unknown}>;
}
export interface Accounting {authorizedDispatches:number;readDispatches:number;writeDispatches:number;blockedDispatches:number;timeouts:number;uncertainWrites:number}
export class BoundaryStop extends Error {constructor(){super('ADAPTER_BOUNDARY_STOP_NO_RETRY');}}
export function requireBoundary(value:unknown):asserts value {if(!value)throw new BoundaryStop();}
export function monotonic(clock:Clock):Clock {let last=-Infinity;return()=>{const now=clock();requireBoundary(Number.isSafeInteger(now)&&now>=last);last=now;return now;};}
