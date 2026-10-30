import type {RuntimeEnv} from './policy';

export type PreviewIdentity={subject:string;email:string};
type AccessConfig={issuer:string;audience:string;subject:string;email:string;origin:string};
export function privateAccessConfig(env:RuntimeEnv):AccessConfig {
 const issuer=env.EARVINS_ACCESS_ISSUER||'',audience=env.EARVINS_ACCESS_AUDIENCE||'',subject=env.EARVINS_ACCESS_DEVELOPER_SUB||'',email=env.EARVINS_ACCESS_DEVELOPER_EMAIL||'',origin=env.EARVINS_CANONICAL_ORIGIN||'';
 if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/.test(issuer)||
  !/^[a-f0-9]{64}$/.test(audience)||!/^[A-Za-z0-9_-]{10,256}$/.test(subject)||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email!==email.toLowerCase()||/YOUR_|REPLACE_/i.test([issuer,subject,email].join(' ')))throw Error('PRIVATE_ACCESS_NOT_READY');
 const url=new URL(origin);if(url.origin!==origin||url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||url.port||url.username||url.password)throw Error('PRIVATE_ACCESS_NOT_READY');
 return{issuer,audience,subject,email,origin};
}
function decode(value:string){
 if(!/^[A-Za-z0-9_-]+$/.test(value))throw Error();
 const raw=atob(value.replaceAll('-','+').replaceAll('_','/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
function object(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
/** Only public signing keys are cached, never an authorization decision/token.
 * Injectable transport is for isolated tests; the Worker uses the fixed HTTPS
 * issuer endpoint, manual redirects and no client-selected JKU/JWK URL. */
export function createAccessVerifier(transport:typeof fetch=fetch){
 let cache:{issuer:string;until:number;keys:JsonWebKey[]}|undefined;
 let pending:Promise<JsonWebKey[]>|undefined,pendingIssuer='',retryAfter=0;
 async function keys(c:AccessConfig){
  if(cache?.issuer===c.issuer&&cache.until>Date.now())return cache.keys;
  if(pending){if(pendingIssuer!==c.issuer)throw Error();return pending;}
  if(Date.now()<retryAfter)throw Error();pendingIssuer=c.issuer;
  pending=(async()=>{
   const r=await transport(c.issuer+'/cdn-cgi/access/certs',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(3000)});
   if(r.status!==200||!r.headers.get('content-type')?.includes('application/json')){await r.body?.cancel();throw Error();}
   const reader=r.body?.getReader();if(!reader)throw Error();let size=0;const chunks:Uint8Array[]=[];
   try{for(;;){const n=await reader.read();if(n.done)break;size+=n.value.length;if(size>65536)throw Error();chunks.push(n.value);}}
   catch(e){await reader.cancel().catch(()=>{});throw e;}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   const body:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   if(!object(body)||!Array.isArray(body.keys)||body.keys.length<1||body.keys.length>10)throw Error();
   const values=body.keys.filter((k):k is JsonWebKey=>object(k)&&k.kty==='RSA'&&k.alg==='RS256'&&k.use==='sig'&&typeof k.kid==='string'&&!('d'in k));
   if(!values.length)throw Error();cache={issuer:c.issuer,until:Date.now()+60000,keys:values};return values;
  })();
  try{return await pending;}catch{retryAfter=Date.now()+5000;throw Error();}finally{pending=undefined;}
 }
 return async(request:Request,env:RuntimeEnv):Promise<PreviewIdentity>=>{
  const c=privateAccessConfig(env),url=new URL(request.url);
  if(url.origin!==c.origin)throw Error('PRIVATE_ACCESS_DENIED');
  const token=request.headers.get('Cf-Access-Jwt-Assertion');if(!token||token.length>16384)throw Error('PRIVATE_ACCESS_DENIED');
  try{
   const parts=token.split('.');if(parts.length!==3)throw Error();
   const head:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(parts[0]))),claim:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(parts[1])));
   if(!object(head)||head.alg!=='RS256'||typeof head.kid!=='string'||head.kid.length>256||head.crit||head.jku||head.jwk||!object(claim))throw Error();
   const now=Math.floor(Date.now()/1000);
   // Configure an Access application session of 15 minutes. No leeway for
   // expired assertions, service tokens or caller-supplied role claims.
   if(claim.iss!==c.issuer||claim.type!=='app'||claim.sub!==c.subject||claim.email!==c.email||
    !Array.isArray(claim.aud)||!claim.aud.includes(c.audience)||
    !Number.isSafeInteger(claim.exp)||!Number.isSafeInteger(claim.iat)||Number(claim.exp)<=now||Number(claim.iat)>now+30||
    Number(claim.exp)<=Number(claim.iat)||Number(claim.exp)-Number(claim.iat)>900||
    (claim.nbf!==undefined&&(!Number.isSafeInteger(claim.nbf)||Number(claim.nbf)>now)))throw Error();
   const matching=(await keys(c)).filter(k=>(k as JsonWebKey&{kid?:string}).kid===head.kid);if(matching.length!==1)throw Error();
   const key=await crypto.subtle.importKey('jwk',matching[0],{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
   if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error();
   return{subject:c.subject,email:c.email};
  }catch{throw Error('PRIVATE_ACCESS_DENIED');}
 };
}
