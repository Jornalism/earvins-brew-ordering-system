import type {SupabaseClient,User} from '@supabase/supabase-js';
import {enrollmentQrSource} from './enrollment-qr';
import {canEnrollMfa,factorUuid,mfaFactorState,MfaSafetyError,type MfaFactorState} from './mfa-factor-state';

export function requireMfaIdentity(user:Pick<User,'id'|'email'|'email_confirmed_at'|'is_anonymous'>,expected?:{id:string;email:string}):asserts user is Pick<User,'id'|'email'|'email_confirmed_at'|'is_anonymous'>&{email:string}{
 if(!factorUuid.test(user.id)||!user.email||!user.email_confirmed_at||user.is_anonymous!==false||(expected&&(user.id!==expected.id||user.email!==expected.email)))throw new MfaSafetyError(403,'MFA_IDENTITY_REQUIRED');
}
export async function enrollMfaOnce(client:SupabaseClient,state:MfaFactorState,aal:string|null,confirmation:unknown){
 if(confirmation!=='ENROLL_ONCE_AFTER_SEPARATE_APPROVAL')throw new MfaSafetyError(409,'MFA_APPROVAL_CONFIRMATION_REQUIRED');
 if(aal!=='aal1'||!canEnrollMfa(state))throw new MfaSafetyError(409,'MFA_RECONCILIATION_REQUIRED');
 let sensitive:{uri:string;secret:string;qr_code:string}|null=null;
 try{
  // Official installed SDK, one invocation. No cleanup, retry or custom response transport.
  const result=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'Earvins Developer TOTP'});const data=result.data;sensitive=data?.totp??null;
  if(result.error||!data||data.type!=='totp'||!factorUuid.test(data.id)||!data.totp?.qr_code)throw Error('UNCERTAIN');
  const qr=enrollmentQrSource(data.totp.qr_code);if(!qr)throw Error('UNRENDERABLE');
  return{id:data.id,qr};
 }catch{throw new MfaSafetyError(503,'MFA_ENROLLMENT_UNCERTAIN',true);}
 finally{if(sensitive){sensitive.uri='';sensitive.secret='';sensitive.qr_code='';}}
}
export async function verifyMfaOnce(client:SupabaseClient,state:ReturnType<typeof mfaFactorState>,aal:string|null,expected:{id:string;email:string;role:string},factorId:string,code:string,confirmation:unknown){
 if(confirmation!=='VERIFY_ONCE_AFTER_SEPARATE_APPROVAL')throw new MfaSafetyError(409,'MFA_APPROVAL_CONFIRMATION_REQUIRED');
 if(aal!=='aal1'||state.state.total!==1||state.state.unexpected!==0||state.all[0]?.id!==factorId||!/^\d{6}$/.test(code))throw new MfaSafetyError(409,'MFA_STATE_CHANGED');
 try{
  const result=await client.auth.mfa.challengeAndVerify({factorId,code});if(result.error)throw Error('UNCERTAIN');
  const user=await client.auth.getUser();if(user.error||!user.data.user)throw Error('IDENTITY');requireMfaIdentity(user.data.user,expected);
  const role=await client.from('user_roles').select('role,is_active').eq('user_id',expected.id).eq('is_active',true).maybeSingle();if(role.error||role.data?.role!==expected.role||role.data?.is_active!==true)throw Error('ROLE');
  const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();if(assurance.error||assurance.data.currentLevel!=='aal2')throw Error('ASSURANCE');
  const factors=await client.auth.mfa.listFactors();if(factors.error||!factors.data)throw Error('FACTORS');const fresh=mfaFactorState(factors.data.all);
  if(fresh.state.total!==1||fresh.state.verifiedTotp!==1||fresh.state.unexpected!==0||fresh.all[0].id!==factorId)throw Error('FACTOR');
  return{verified:true};
 }catch{throw new MfaSafetyError(503,'MFA_VERIFICATION_UNCERTAIN',true);}
 finally{code='';}
}
