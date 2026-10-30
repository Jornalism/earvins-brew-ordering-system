import {productionEnvelopeRequired,type RuntimeEnv} from './deployment/policy';
/** Presentation data is admitted only by a loopback local runtime, never live ordering. */
export function localFullMenuAllowed(request:Request,env:RuntimeEnv):boolean {
 if(productionEnvelopeRequired(env)||env.EARVINS_LOCAL_ORDERING==='1'||env.VERCEL||env.CF_PAGES)return false;
 const url=new URL(request.url),loopback=(host:string)=>['localhost','127.0.0.1','[::1]'].includes(host);
 if(!loopback(url.hostname)||request.headers.get('host')!==url.host)return false;
 if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return false;
 return !['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')||'');
}
