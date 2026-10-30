// Native limiter integration; caller supplies only server-verified identity.
export type NativeLimiter={limit(input:{key:string}):Promise<{success:boolean}>};
export type BurstBindings={READ_BURST?:NativeLimiter;TRACK_BURST?:NativeLimiter;SESSION_BURST?:NativeLimiter;CHECKOUT_BURST?:NativeLimiter;ADMIN_BURST?:NativeLimiter;AUTH_BURST?:NativeLimiter;LOGIN_BURST?:NativeLimiter};
export type VerifiedActor={kind:'guest'|'staff';keyHash:string};
export function burstClass(request:Request):keyof BurstBindings{
 const p=decodeURIComponent(new URL(request.url).pathname).replace(/\/+/g,'/').replace(/\/+$/,'')||'/';
 if(p==='/api/guest/orders'&&request.method==='POST')return'CHECKOUT_BURST';
 if(p.startsWith('/api/guest/orders/'))return'TRACK_BURST';
 if(p.startsWith('/api/guest/session'))return'SESSION_BURST';
 if(p==='/api/admin/login')return'LOGIN_BURST';
 if(/^\/api\/admin\/(mfa|verify|enroll|challenge|session)(\/|$)/.test(p))return'AUTH_BURST';
 if(p.startsWith('/api/admin/'))return'ADMIN_BURST';
 return'READ_BURST';
}
export async function nativeBurst(request:Request,bindings:BurstBindings,verified?:VerifiedActor):Promise<Response|null>{
 const denied=(status:number,code:string)=>Response.json({error:code},{status,headers:{'Cache-Control':'private, no-store','Retry-After':status===429?'60':'3'}});
 let kind:keyof BurstBindings;
 try{kind=burstClass(request);}catch{return denied(400,'INVALID_REQUEST_PATH');}
 const limiter=bindings[kind];
 if(!limiter)return denied(503,'BURST_PROTECTION_UNAVAILABLE');
 try{
  // Coarse class budget bounds pre-auth work. Never key on unverified cookies,
  // query IDs, forwarded IP headers or an assumed one-customer-per-Wi-Fi IP.
  if(!(await limiter.limit({key:'route:'+kind})).success)return denied(429,'REQUEST_LIMIT');
  if(verified){
   if(!/^[A-Za-z0-9_-]{43}$/.test(verified.keyHash))return denied(503,'BURST_PROTECTION_UNAVAILABLE');
   if(!(await limiter.limit({key:verified.kind+':'+verified.keyHash})).success)return denied(429,'REQUEST_LIMIT');
  }
  return null;
 }catch{return denied(503,'BURST_PROTECTION_UNAVAILABLE');}
}
