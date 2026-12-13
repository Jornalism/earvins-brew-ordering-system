import 'server-only';
import {isIP} from 'node:net';

const uuid='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const page=new RegExp(`^/(?:product/${uuid}|order/${uuid}(?:/status)?)$`);
const image=new RegExp(`^/api/catalog-image/${uuid}$`);
const order=new RegExp(`^/api/guest/orders/${uuid}(?:/events)?$`);
export type RouteBoundary='staff'|'customer'|'checkout-closed'|'denied';

/** One canonical path shared with the method classifier; never forward a path
 * containing encoded separators, double encoding or ambiguous normalization. */
export function boundaryPath(request:Request):string {
 const raw=new URL(request.url).pathname;
 if(/%2f|%5c|%25|%00/i.test(raw)||raw.includes('\\'))throw Error('INVALID_REQUEST_PATH');
 const path=decodeURIComponent(raw);
 if(path.includes('//')||/[\x00-\x1f\x7f]/.test(path)||path.split('/').some(p=>p==='.'||p==='..'))throw Error('INVALID_REQUEST_PATH');
 return path.length>1?path.replace(/\/$/,''):path;
}
export function routeBoundary(request:Request):RouteBoundary {
 const p=boundaryPath(request),read=request.method==='GET'||request.method==='HEAD';
 if(p==='/admin'||p.startsWith('/admin/')||p==='/api/admin'||p.startsWith('/api/admin/'))return 'staff';
 if(p==='/api/guest/orders'&&!read)return 'checkout-closed';
 if(request.headers.has('next-action'))return 'denied';
 if(read&&(['/', '/menu','/cart','/api/catalog','/api/guest/session',"/images/Earvins's Logo.png",'/favicon.ico'].includes(p)||page.test(p)||image.test(p)||order.test(p)))return 'customer';
 if(read&&/^\/_next\/static\/[A-Za-z0-9_./-]+$/.test(p)&&!p.endsWith('.map'))return 'customer';
 // BrandHeader's optimized local logo only; never expose an arbitrary image
 // optimizer as a proxy for protected API routes or remote URLs.
 if(read&&p==='/_next/image'){
  const q=new URL(request.url).searchParams;
  if(q.size===3&&q.get('url')==="/images/Earvins's Logo.png"&&
    ['16','32','48','64','96','128','256','384','640','750','828','1080','1200','1920','2048','3840'].includes(q.get('w')||'')&&
    q.get('q')==='75')return 'customer';
 }
 if(request.method==='POST'&&['/api/table','/api/guest/session'].includes(p))return 'customer';
 return 'denied';
}

/** Trust contract: direct deployed Cloudflare ingress only, not a Node origin,
 * service binding, chained Worker or arbitrary forwarded-header middleware.
 * cf metadata cannot be supplied as HTTP headers. Local tests inject fixtures.
 * Require Pseudo IPv4 OFF; no guessing/fallback if visitor metadata is absent. */
export async function publicPeerHash(request:Request,key:string):Promise<string>{
 const cf=(request as Request&{cf?:{colo?:unknown;tlsVersion?:unknown;httpProtocol?:unknown}}).cf;
 if(!cf||typeof cf.colo!=='string'||!/^[A-Z]{3}$/.test(cf.colo)||
   !['TLSv1.2','TLSv1.3'].includes(String(cf.tlsVersion))||
   !['HTTP/1.0','HTTP/1.1','HTTP/2','HTTP/3'].includes(String(cf.httpProtocol)))throw Error('PUBLIC_PEER_UNAVAILABLE');
 if(['cf-worker','cf-ew-via','cf-connecting-ipv6','cf-pseudo-ipv4'].some(h=>request.headers.has(h)))throw Error('PUBLIC_PEER_UNAVAILABLE');
 const raw=request.headers.get('cf-connecting-ip')||'';
 if(raw.length>45||raw!==raw.trim()||raw.includes('%'))throw Error('PUBLIC_PEER_UNAVAILABLE');
 const family=isIP(raw);if(!family)throw Error('PUBLIC_PEER_UNAVAILABLE');
 const canonical=family===4?raw:new URL(`http://[${raw}]/`).hostname.slice(1,-1);
 if(canonical==='2a06:98c0:3600::103'||family===4&&Number(raw.split('.')[0])>=240)throw Error('PUBLIC_PEER_UNAVAILABLE');
 const bytes=Buffer.from(key,'base64url');if(bytes.length!==32)throw Error('PUBLIC_PEER_UNAVAILABLE');
 const hmac=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Buffer.from(await crypto.subtle.sign('HMAC',hmac,new TextEncoder().encode('earvins:public-ip:v1:'+canonical))).toString('base64url');
}

export function customerMetadataAllowed(request:Request,origin:string):boolean {
 const url=new URL(request.url);
 if(url.origin!==origin||request.headers.get('host')!==url.host)return false;
 const from=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 const navigation=(request.method==='GET'||request.method==='HEAD')&&
   !boundaryPath(request).startsWith('/api/')&&request.headers.get('sec-fetch-mode')==='navigate'&&request.headers.get('sec-fetch-dest')==='document';
 if(from!==null&&from!==origin||site!==null&&!['same-origin','none'].includes(site)&&!navigation)return false;
 return request.method!=='POST'||from===origin&&request.headers.get('x-earvins-checkout')==='1';
}
export function boundaryHeaders(request:Request,customer:boolean):Headers {
 const h=new Headers(request.headers);
 for(const name of [...h.keys()])if(/^cf-access-|^x-earvins-private-|^x-middleware-|^x-nextjs-/i.test(name)||
   ['cf-connecting-ip','cf-connecting-ipv6','x-real-ip','x-forwarded-for','forwarded','authorization','apikey','next-url'].includes(name.toLowerCase()))h.delete(name);
 if(customer){
  // A public page/API cannot carry a staff session into a framework subrequest.
  const guest=(h.get('cookie')||'').split(';').map(c=>c.trim()).filter(c=>c.startsWith('__Host-earvins_guest='));
  if(guest.length)h.set('cookie',guest.join('; '));else h.delete('cookie');
 }
 return h;
}
