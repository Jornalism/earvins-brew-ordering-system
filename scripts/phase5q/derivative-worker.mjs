// ISOLATED PROOF ONLY. Not imported by app routes. No Auth, Storage or DB access.
// Tests verification of offline-decoded derivatives; NOT a WebP decoder.
const encoder=new TextEncoder();
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const derivativeWorker={async fetch(request,env){
 const headers={'Cache-Control':'private, no-store','Content-Type':'application/json'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(new URL(request.url).pathname==='/health')return reply(200,{isolated:true});
 if(request.method!=='POST')return reply(405,{error:'METHOD'});
 try{
  const raw=request.headers.get('x-derivative');
  if(!raw||raw.length>2048)return reply(422,{error:'MANIFEST'});
  const m=JSON.parse(raw),now=Date.now();
  if(Object.keys(m).sort().join()!=='bytes,digest,expires,height,issued,productId,requestId,version,width'
   ||m.version!==1||!Number.isInteger(m.bytes)||m.bytes<12||m.bytes>1048576
   ||!Number.isInteger(m.width)||!Number.isInteger(m.height)||m.width<1||m.height<1
   ||m.width>1600||m.height>1600||!Number.isFinite(m.issued)||!Number.isFinite(m.expires)
   ||m.issued>now+5000||m.expires<=now||m.expires-m.issued>120000
   ||!/^[0-9a-f]{64}$/.test(m.digest)||m.productId!==request.headers.get('x-product-id')
   ||m.requestId!==request.headers.get('x-request-id'))return reply(422,{error:'MANIFEST'});
  const message=encoder.encode(JSON.stringify([m.version,m.productId,m.requestId,m.digest,m.bytes,m.width,m.height,m.issued,m.expires]));
  const key=await crypto.subtle.importKey('jwk',JSON.parse(env.PUBLIC_JWK),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(request.headers.get('x-signature')||''),message))return reply(403,{error:'SIGNATURE'});
  if(request.headers.get('content-type')!=='image/webp')return reply(422,{error:'MIME'});
  const reader=request.body?.getReader();if(!reader)return reply(422,{error:'BODY'});
  const chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1048576||size>m.bytes){await reader.cancel();return reply(413,{error:'SIZE'});}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  if(size!==m.bytes||new TextDecoder().decode(bytes.subarray(0,4))!=='RIFF'
   ||new TextDecoder().decode(bytes.subarray(8,12))!=='WEBP'
   ||new DataView(bytes.buffer).getUint32(4,true)+8!==size||await digest(bytes)!==m.digest)return reply(422,{error:'BYTES'});
  return reply(200,{verified:true,bytes:size,privateOnly:true});
 }catch{return reply(422,{error:'INVALID'});}
}};
export default derivativeWorker;
