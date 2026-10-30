'use client';

export class AdminRequestError extends Error {
 constructor(public status:number,public code:string,public retryAfter=0){
  super(status===401?'Your session has expired. Please sign in again.':status===403?'Access denied. Verify MFA or contact your administrator.':status===409?'This product was updated elsewhere. Refresh its details before saving again.':status===429?'Too many requests. Please wait a moment before trying again.':status===422||status===400?'Check the entered fields and price confirmation. No changes were saved.':"We couldn't confirm the result. Please refresh and check before trying again.");
 }
}
// No automatic write retries. Serialize cookie-bearing API calls within this tab.
let tail:Promise<unknown>=Promise.resolve();
const retryAt=new Map<string,{until:number;status:number}>();
export function adminRequest(path:string,body?:unknown):Promise<any>{ // eslint-disable-line @typescript-eslint/no-explicit-any
 const task=tail.catch(()=>{}).then(async()=>{
  const mfa=path==='enroll'||path==='verify';
  const uncertain=()=>{const e=new AdminRequestError(0,'MFA_RESULT_UNCONFIRMED');e.message='STOP. MFA result is unconfirmed. Do not retry; obtain separately approved read-only reconciliation.';return e;};
  const blocked=retryAt.get(path),wait=(blocked?.until||0)-Date.now();if(wait>0){const error=new AdminRequestError(blocked!.status,'WAIT_BEFORE_RETRY',wait);if(mfa)error.message='STOP. Do not retry MFA; obtain separately approved read-only reconciliation.';throw error;}
  let r:Response;
  try{r=await fetch('/api/admin/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(20000),headers:body===undefined?{}:{'Content-Type':'application/json','x-earvins-admin':'1'},body:body===undefined?undefined:JSON.stringify(body)});}
  catch{throw mfa?uncertain():new AdminRequestError(0,'NETWORK_UNCERTAIN');}
  const data=await r.json().catch(()=>null);
  if(!r.ok){const delay=Math.min(300000,Math.max(0,Number(r.headers.get('retry-after'))||0)*1000);if([429,503].includes(r.status))retryAt.set(path,{until:Date.now()+delay,status:r.status});const error=new AdminRequestError(r.status,data?.error||'UNAVAILABLE',delay);
   if(path==='delete-section'&&r.status===422)error.message=data?.error==='EXACT_NAME_REQUIRED'?'Type the exact category name.':'This category contains products or protected references and cannot be deleted.';
   if(path==='section'&&r.status===409)error.message='Category changed, or that name/order is already in use. Refresh categories and review.';
   if(path==='publish-product')error.message=data?.error==='PUBLICATION_NOT_INSTALLED'?'Publication is not installed in this environment. No publication was performed.':data?.error==='VALID_PRODUCT_IMAGE_REQUIRED'?'A valid uploaded WebP product image (maximum 1 MiB) is required.':r.status===409?'Product changed. Close publication, refresh products and review again.':r.status===422?'Review approved prices, active category/section, identity holds and the product image before publishing.':error.message;
   if(mfa)error.message='STOP. MFA was blocked or its outcome is unconfirmed. Do not retry; obtain separately approved read-only reconciliation.';
   throw error;
  }
  if(!data)throw mfa?uncertain():new AdminRequestError(0,'INVALID_RESPONSE');return data;
 });
 tail=task.catch(()=>{});return task;
}
