import 'server-only';
import {createAccessVerifier,privateAccessConfig} from './private-access';
import {nativeBurst,burstClass,type BurstBindings} from './burst';
import {productionConfig} from './production-config';
import {withProductionRequest} from './request-context';
import {rejectPreparationRequest,type RuntimeEnv} from './policy';
import {routeBoundary,publicPeerHash,customerMetadataAllowed,boundaryHeaders} from './public-boundary';
import type {SignalNamespace} from '../order-signals';
type Bindings=BurstBindings&RuntimeEnv;
function signalContext(env:Bindings,ctx:unknown){const ns=(env as unknown as{ORDER_SIGNALS?:SignalNamespace}).ORDER_SIGNALS;const lifetime=ctx as{waitUntil?:(work:Promise<unknown>)=>void};return{orderSignals:ns&&typeof ns.idFromName==='function'&&typeof ns.get==='function'?ns:undefined,waitUntil:typeof lifetime?.waitUntil==='function'?(work:Promise<unknown>)=>lifetime.waitUntil!(work):undefined};}
function closed(status:number,error:string){return privateResponse(Response.json({error},{status,headers:{...(status===429?{'Retry-After':'60'}:{})}}));}
export function privateResponse(result:Response){const headers=new Headers(result.headers);headers.set('Cache-Control','private, no-store');headers.set('CDN-Cache-Control','no-store');headers.set('Cloudflare-CDN-Cache-Control','no-store');headers.set('X-Robots-Tag','noindex, nofollow');headers.set('Vary',[headers.get('Vary'),'Cf-Access-Jwt-Assertion','Cookie'].filter(Boolean).join(', '));
 // Pages/assets must not leak QR bearer query strings through Referer.
 headers.set('Referrer-Policy','no-referrer');headers.set('X-Content-Type-Options','nosniff');headers.set('X-Frame-Options','DENY');headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 return new Response(result.body,{status:result.status,statusText:result.statusText,headers});}
/** Dependency injection substitutes only test transports/dispatch, not runtime
 * activation flags. Production entry uses the real verifier and framework. */
export function createPrivateHandler(dispatch:(request:Request,env:Bindings,ctx:unknown)=>Promise<Response>,verify=createAccessVerifier()){
 const handle=async(request:Request,env:Bindings,ctx:unknown):Promise<Response>=>{
  const burst=await nativeBurst(request,env);if(burst)return privateResponse(burst);
  try{privateAccessConfig(env);}catch{return closed(503,'PRIVATE_ACCESS_NOT_READY');}
  let identity;try{identity=await verify(request,env);}catch{return closed(403,'PRIVATE_ACCESS_DENIED');}
  // Immutable checkout lock before dispatch/body parsing/DB/session writes.
  const path=decodeURIComponent(new URL(request.url).pathname).replace(/\/+/g,'/').replace(/\/+$/,'');
  if(path==='/api/guest/orders'&&request.method!=='GET'&&request.method!=='HEAD')return closed(403,'PRODUCTION_CHECKOUT_DISABLED');
  let config;try{config=productionConfig(env);}catch{return closed(503,'PRODUCTION_CONFIGURATION_NOT_READY');}
  try{
   const keyHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity.subject))),x=>String.fromCharCode(x)).join('');
   const limiter=env[burstClass(request)]!;
   if(!(await limiter.limit({key:'staff:'+btoa(keyHash).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')})).success)return closed(429,'REQUEST_LIMIT');
   // Do not forward caller-selected internal context or Access token to routes.
   const headers=new Headers(request.headers);headers.delete('Cf-Access-Jwt-Assertion');headers.delete('Cf-Access-Authenticated-User-Email');headers.delete('x-earvins-private-verified');
   const safe=new Request(request,{headers});
   return await withProductionRequest({config,identity,...signalContext(env,ctx)},async()=>privateResponse(await dispatch(safe,env,ctx)));
  }catch{return closed(503,'PRIVATE_APPLICATION_UNAVAILABLE');}
 };
 return async(request:Request,env:Bindings,ctx:unknown)=>{
  const result=await handle(request,env,ctx);
  // Preserve bounded rejection-body handling demonstrated in Phase 6B.
  if(result.status>=400&&request.body&&!request.bodyUsed&&!request.body.locked)await rejectPreparationRequest(request);
  return result;
 };
}

/** Public preparation is a distinct route envelope, NOT checkout activation.
 * Existing production-private deployments keep their all-private behavior.
 * Staff paths always reuse the original Access gate plus live Admin MFA/RLS. */
export function createProductionHandler(dispatch:(request:Request,env:Bindings,ctx:unknown)=>Promise<Response>,verify=createAccessVerifier()){
 const staff=createPrivateHandler(dispatch,verify);
 return async(request:Request,env:Bindings,ctx:unknown):Promise<Response>=>{
  if(env.EARVINS_RUNTIME!=='production-public')return staff(request,env,ctx);
  const handle=async()=>{
   let boundary;try{boundary=routeBoundary(request);}catch{return closed(400,'INVALID_REQUEST_PATH');}
   if(boundary==='staff')return staff(request,env,ctx);
   // No request body, Auth/DB call or guest session can precede this lock.
   if(boundary==='checkout-closed')return closed(403,'PRODUCTION_CHECKOUT_DISABLED');
   if(boundary==='denied')return closed(404,'NOT_FOUND');
   const burst=await nativeBurst(request,env);if(burst)return privateResponse(burst);
   let config;try{privateAccessConfig(env);config=productionConfig(env);}catch{return closed(503,'PRODUCTION_CONFIGURATION_NOT_READY');}
   if(!customerMetadataAllowed(request,config.origin))return closed(403,'REQUEST_REJECTED');
   let customerIpHash;try{customerIpHash=await publicPeerHash(request,config.hmacKey);}catch{return closed(503,'PUBLIC_PEER_UNAVAILABLE');}
   try{
    if(!(await env[burstClass(request)]!.limit({key:'guest:'+customerIpHash})).success)return closed(429,'REQUEST_LIMIT');
   }catch{return closed(503,'BURST_PROTECTION_UNAVAILABLE');}
   try{
    const safe=new Request(request,{headers:boundaryHeaders(request,true)});
    return await withProductionRequest({config,customerIpHash,...signalContext(env,ctx)},async()=>privateResponse(await dispatch(safe,env,ctx)));
   }catch{return closed(503,'PUBLIC_APPLICATION_UNAVAILABLE');}
  };
  const result=await handle();
  if(result.status>=400&&request.body&&!request.bodyUsed&&!request.body.locked)await rejectPreparationRequest(request);
  return result;
 };
}
