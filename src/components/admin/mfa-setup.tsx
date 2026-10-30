'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {adminRequest} from '@/lib/admin/client-request';
import {canEnrollMfa,factorUuid,type MfaFactorState} from '@/lib/admin/mfa-factor-state';
import {EnrollmentQr} from './enrollment-qr';

export const MFA_STOP_KEY='earvins-admin-mfa-enrollment-stop-v1';
const STOP='STOP. MFA state or QR delivery is uncertain. Do not retry, clear browser storage or enroll again. Obtain separately approved read-only reconciliation.';
export function MfaSetup({state,verifiedFactors,onVerified}:{state:MfaFactorState;verifiedFactors:{id:string}[];onVerified:()=>Promise<void>}){
 const [blocked,setBlocked]=useState(true),[terminal,setTerminal]=useState(false),[busy,setBusy]=useState(false),[approval,setApproval]=useState(false),[verifyApproval,setVerifyApproval]=useState(false),[enrollment,setEnrollment]=useState<{id:string;qr:string}|null>(null),[loaded,setLoaded]=useState(false),[scanned,setScanned]=useState(false),[error,setError]=useState('');
 const held=useRef(false),stopped=useRef(false),deadline=useRef<number|null>(null);
 useEffect(()=>{queueMicrotask(()=>{try{const old=localStorage.getItem(MFA_STOP_KEY);setBlocked(old!==null);if(old==='STOP_RECONCILIATION_REQUIRED'){stopped.current=true;setTerminal(true);}}catch{setError(STOP);}});},[]);
 const stop=useCallback(()=>{stopped.current=true;setTerminal(true);setEnrollment(null);setLoaded(false);setScanned(false);setApproval(false);setVerifyApproval(false);setBlocked(true);setError(STOP);try{localStorage.setItem(MFA_STOP_KEY,'STOP_RECONCILIATION_REQUIRED');}catch{}},[]);
 useEffect(()=>{const timer=setTimeout(stop,1800000);return()=>clearTimeout(timer);},[stop]);
 useEffect(()=>{if(!enrollment?.qr&&!busy)return;const end=deadline.current??Date.now();const timer=enrollment?.qr?setTimeout(stop,Math.max(0,end-Date.now())):null;const hidden=()=>{if(document.hidden)stop();};const leaving=()=>stop();document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',leaving);return()=>{if(timer!==null)clearTimeout(timer);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',leaving);};},[enrollment?.qr,busy,stop]);
 async function enroll(){if(held.current||!approval||blocked||!canEnrollMfa(state))return;held.current=true;setBusy(true);setError('');
  try{if(!navigator.locks)throw Error('LOCK_REQUIRED');await navigator.locks.request('earvins-admin-mfa-enroll',{ifAvailable:true},async lock=>{if(!lock||localStorage.getItem(MFA_STOP_KEY)!==null)throw Error('ALREADY_ATTEMPTED');localStorage.setItem(MFA_STOP_KEY,'ENROLLMENT_ATTEMPTED');setBlocked(true);const data=await adminRequest('enroll',{confirmation:'ENROLL_ONCE_AFTER_SEPARATE_APPROVAL'});if(stopped.current||!data||!factorUuid.test(data.id)||typeof data.qr!=='string')throw Error('UNCONFIRMED');deadline.current=Date.now()+120000;setEnrollment({id:data.id,qr:data.qr});setLoaded(false);setScanned(false);setApproval(false);});}
  catch{stop();}finally{held.current=false;setBusy(false);}
 }
 async function verify(event:React.FormEvent<HTMLFormElement>){event.preventDefault();if(held.current||stopped.current||!verifyApproval)return;const form=event.currentTarget;let code=String(new FormData(form).get('code')||'');form.reset();if(!/^\d{6}$/.test(code))return;
  const id=enrollment?.id||verifiedFactors[0]?.id;if(!id||!factorUuid.test(id)||(enrollment&&!scanned))return;held.current=true;setBusy(true);setError('');try{const data=await adminRequest('verify',{factorId:id,code,confirmation:'VERIFY_ONCE_AFTER_SEPARATE_APPROVAL'});if(stopped.current||data?.verified!==true)throw Error('UNCONFIRMED');setEnrollment(null);setVerifyApproval(false);await onVerified();}catch{stop();}finally{code='';held.current=false;setBusy(false);}
 }
 const hasPending=state.unverifiedTotp>0&&!enrollment;
 const invalid=state.unexpected>0||state.total>1;
 const existingVerified=state.total===1&&state.verifiedTotp===1&&verifiedFactors.length===1;
 const displayed=enrollment?{total:1,unverifiedTotp:1,verifiedTotp:0,unexpected:0}:state;
 return <section className="admin-editor" aria-label="MFA setup"><h1>Verify authenticator</h1><p>Factors: {displayed.total} total · {displayed.unverifiedTotp} unverified TOTP · {displayed.verifiedTotp} verified TOTP · {displayed.unexpected} unexpected.</p>
  {(hasPending||invalid)&&<p role="alert">STOP. Existing or unexpected MFA state requires separately approved read-only reconciliation. No new enrollment is allowed.</p>}
  {!enrollment&&canEnrollMfa(state)&&!blocked&&<><label><input type="checkbox" checked={approval} onChange={e=>setApproval(e.target.checked)}/>I have received separate approval for ONE enrollment and private QR/seed display.</label><button className="admin-button" disabled={!approval||busy} onClick={()=>void enroll()}>Set up authenticator once</button><button className="admin-button secondary" disabled={busy} onClick={()=>setApproval(false)}>Cancel before enrollment</button></>}
  {enrollment?.qr&&<><p>PRIVATE enrollment QR. Scan with your trusted authenticator within two minutes. Do not capture or share it. No code verification is authorized by enrollment.</p><EnrollmentQr key={enrollment.id} value={enrollment.qr} onReady={()=>setLoaded(true)} onFailure={stop}/><button className="admin-button" disabled={!loaded||busy} onClick={()=>{deadline.current=null;setScanned(true);setEnrollment(v=>v?{id:v.id,qr:''}:null);}}>Scanned privately — hide QR</button><button className="admin-button secondary" onClick={stop}>Stop setup locally</button></>}
  {(scanned||existingVerified)&&!terminal&&!invalid&&<form onSubmit={event=>void verify(event)}><p>Verification is a separate operation. Continue only after its independent approval.</p><label><input type="checkbox" checked={verifyApproval} onChange={e=>setVerifyApproval(e.target.checked)}/>I have received separate approval for ONE challenge and verification.</label><label>Authenticator code<input name="code" type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} required disabled={busy||!verifyApproval}/></label><button className="admin-button" disabled={busy||!verifyApproval}>Verify MFA once</button></form>}
  {blocked&&!enrollment&&!existingVerified&&!hasPending&&!invalid&&<p role="alert">{STOP}</p>}{error&&<p className="admin-error" role="alert">{error}</p>}
 </section>;
}
