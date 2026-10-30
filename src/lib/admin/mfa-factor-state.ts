export type MfaFactor = {id:string;factor_type:string;status:string};
export type MfaFactorState = {total:number;unverifiedTotp:number;verifiedTotp:number;unexpected:number};
export const factorUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export class MfaSafetyError extends Error {
 constructor(public status:number,public code:string,public mutationPossible=false){super(code);}
}
export function mfaFactorState(value:unknown):{state:MfaFactorState;all:MfaFactor[];verified:{id:string}[]} {
 if(!Array.isArray(value)||value.some(f=>!f||typeof f!=='object'||!factorUuid.test(f.id)||typeof f.factor_type!=='string'||typeof f.status!=='string')||new Set(value.map(f=>f.id)).size!==value.length)throw new MfaSafetyError(503,'MFA_STATE_UNAVAILABLE');
 const all=value as MfaFactor[];
 const unverified=all.filter(f=>f.factor_type==='totp'&&f.status==='unverified');
 const verified=all.filter(f=>f.factor_type==='totp'&&f.status==='verified');
 return{state:{total:all.length,unverifiedTotp:unverified.length,verifiedTotp:verified.length,unexpected:all.length-unverified.length-verified.length},all,verified:verified.map(f=>({id:f.id}))};
}
export function canEnrollMfa(s:MfaFactorState){return s.total===0&&s.unverifiedTotp===0&&s.verifiedTotp===0&&s.unexpected===0;}
