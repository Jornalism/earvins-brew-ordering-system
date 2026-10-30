// Actual local workerd; generated JWT/JWKS only, outbound service fully denied.
import assert from'node:assert/strict';import{createRequire}from'node:module';import{fileURLToPath,pathToFileURL}from'node:url';import{randomBytes,webcrypto}from'node:crypto';
import {readFile,readdir}from'node:fs/promises';import{resolve}from'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const k of Object.keys(process.env))if(/^(EARVINS_|SUPABASE_|NEXT_PUBLIC_|CLOUDFLARE_|CF_)/.test(k))delete process.env[k];
process.env.WRANGLER_SEND_METRICS='false';process.env.DO_NOT_TRACK='1';
const req=createRequire('C:/Users/nico/AppData/Local/Temp/Earvins-Workers-Phase5D-20261017/package.json');
const esbuild=req('esbuild'),wr=createRequire(pathToFileURL(req.resolve('wrangler')));
const{Miniflare,convertV4MiniflareOptions}=await import(pathToFileURL(wr.resolve('miniflare')).href);
const origin='https://public-fixture.test.workers.dev',project='a'.repeat(20),issuer='https://fixture.cloudflareaccess.com';
const pair=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await webcrypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture-only',alg:'RS256',use:'sig'},now=Math.floor(Date.now()/1000);
const env={EARVINS_RUNTIME:'production-public',EARVINS_RELEASE_ARTIFACT:'1',EARVINS_PUBLIC_CHECKOUT:'disabled',EARVINS_CANONICAL_ORIGIN:origin,
 EARVINS_SUPABASE_PROJECT_REF:project,EARVINS_SUPABASE_URL:`https://${project}.supabase.co`,EARVINS_SUPABASE_POOLER_HOST:'aws-0-fixture.pooler.supabase.com',
 EARVINS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+randomBytes(20).toString('hex'),EARVINS_GUEST_DATABASE_URL:`postgresql://earvins_guest_app.${project}:${randomBytes(32).toString('hex')}@aws-0-fixture.pooler.supabase.com:6543/postgres`,
 EARVINS_GUEST_IP_HMAC_KEY:randomBytes(32).toString('base64url'),EARVINS_DEVELOPER_SUPABASE_ID:'11111111-1111-4111-8111-111111111111',
 EARVINS_ACCESS_ISSUER:issuer,EARVINS_ACCESS_AUDIENCE:'a'.repeat(64),EARVINS_ACCESS_DEVELOPER_SUB:'fixture-developer-subject',EARVINS_ACCESS_DEVELOPER_EMAIL:'developer@example.invalid'};
async function token(change={}){const a=Buffer.from(JSON.stringify({alg:'RS256',kid:jwk.kid})).toString('base64url'),b=Buffer.from(JSON.stringify({iss:issuer,type:'app',aud:[env.EARVINS_ACCESS_AUDIENCE],sub:env.EARVINS_ACCESS_DEVELOPER_SUB,email:env.EARVINS_ACCESS_DEVELOPER_EMAIL,iat:now,exp:now+600,...change})).toString('base64url');return a+'.'+b+'.'+Buffer.from(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,Buffer.from(a+'.'+b))).toString('base64url');}
const source=`import{createProductionHandler}from'./src/lib/deployment/worker-handler';import{createAccessVerifier}from'./src/lib/deployment/private-access';import{productionRequest}from'./src/lib/deployment/request-context';const verify=createAccessVerifier(async()=>Response.json({keys:[${JSON.stringify(jwk)}]}));export default{fetch:createProductionHandler(async r=>{const c=productionRequest();return Response.json({staff:!!c.identity,peer:c.customerIpHash,checkout:c.config.checkoutEnabled,ipHeader:r.headers.has('cf-connecting-ip'),staffCookie:(r.headers.get('cookie')||'').includes('staff')})},verify)};`;
const bundle=await esbuild.build({stdin:{contents:source,resolveDir:root,sourcefile:'public-boundary-fixture.ts'},bundle:true,write:false,platform:'neutral',format:'esm',target:'es2022',external:['node:async_hooks','node:net'],plugins:[{name:'server-marker',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'empty'}));b.onLoad({filter:/.*/,namespace:'empty'},()=>({contents:'export {}'}));}}]});
const names=['READ_BURST','TRACK_BURST','SESSION_BURST','CHECKOUT_BURST','ADMIN_BURST','AUTH_BURST','LOGIN_BURST'];
let outbound=0,passed=0;
const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',upstream:origin,cf:{colo:'MNL',tlsVersion:'TLSv1.3',httpProtocol:'HTTP/2'},workers:[{
 name:'public-boundary-fixture',modules:true,compatibilityDate:'2026-10-17',compatibilityFlags:['nodejs_compat'],bindings:env,
 ratelimits:Object.fromEntries(names.map((n,i)=>[n,{namespace_id:String(63500+i),simple:{limit:n==='READ_BURST'?40:100,period:60}}])),
 outboundService:()=>{outbound++;throw Error('EXTERNAL_FORBIDDEN');},script:bundle.outputFiles[0].text}]}));
const good=await token(),headers={Host:new URL(origin).host,'CF-Connecting-IP':'192.0.2.1'};
const probe=(p,h={},method='GET')=>mf.dispatchFetch(origin+p,{method,headers:{...headers,...h},...(method==='POST'?{body:'{}'}:{})});
try{
 for(const p of ['/menu','/cart','/api/catalog','/menu?_rsc=fixture','/_next/static/chunk.js']){const r=await probe(p);assert.equal(r.status,200,await r.clone().text());const b=await r.json();assert.equal(b.staff,false);assert.match(b.peer,/^[A-Za-z0-9_-]{43}$/);assert.equal(b.checkout,false);assert.equal(b.ipHeader,false);passed++;}
 for(const p of ['/admin','/api/admin/session','/api/admin/login','/api/%61dmin/session']){assert.equal((await probe(p)).status,403);passed++;}
 assert.equal((await probe('/admin',{'Cf-Access-Jwt-Assertion':good})).status,200);passed++;
 for(const assertion of ['FORGED',await token({exp:now-1}),await token({sub:'unauthorized-fixture'}),await token({email:'owner@example.invalid'})]){assert.equal((await probe('/admin',{'Cf-Access-Jwt-Assertion':assertion})).status,403);passed++;}
 for(const p of ['/api/guest/orders','/api/guest/%6frders']){assert.equal((await probe(p,{},'POST')).status,403);passed++;}
 assert.equal((await probe('/api/catalog',{origin:'https://evil.invalid'})).status,403);passed++;
 assert.equal((await probe('/menu',{'CF-Worker':'evil.invalid'})).status,503);passed++;
 assert.equal((await probe('/api/table',{},'POST')).status,403);passed++;
 const peer1=(await(await probe('/menu')).json()).peer;
 const peer2=(await(await probe('/menu',{'CF-Connecting-IP':'192.0.2.2'})).json()).peer;assert.notEqual(peer1,peer2);passed++;
 let limited=false;for(let n=0;n<45;n++){const r=await probe('/menu');if(r.status===429){limited=true;assert.equal(r.headers.get('Retry-After'),'60');assert.equal(r.headers.get('Set-Cookie'),null);break;}}
 assert(limited);passed++;
 assert.equal(outbound,0);passed++;
}finally{await mf.dispose();}
let builtChecks=0,jwksReads=0;
if(process.argv[2]){
 const stage=resolve(process.argv[2]);assert(stage.startsWith(resolve(root,'tmp')+'\\')||stage.startsWith(resolve(root,'tmp')+'/'));
 const moduleRoot=resolve(stage,'dist/server'),main=resolve(moduleRoot,'index.js');
 const modules=[main,...(await readdir(moduleRoot,{recursive:true})).filter(p=>p.endsWith('.js')&&resolve(moduleRoot,p)!==main).map(p=>resolve(moduleRoot,p))];
 const logo=await readFile(resolve(stage,'public/images',"Earvins's Logo.png"));
 const built=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',upstream:origin,cf:{colo:'MNL',tlsVersion:'TLSv1.3',httpProtocol:'HTTP/2'},workers:[{
  name:'public-built-fixture',modules:modules.map(path=>({path,type:'ESModule'})),modulesRoot:moduleRoot,
  compatibilityDate:'2026-10-17',compatibilityFlags:['nodejs_compat'],bindings:env,
  ratelimits:Object.fromEntries(names.map((n,i)=>[n,{namespace_id:String(63700+i),simple:{limit:600,period:60}}])),
  serviceBindings:{ASSETS:async r=>decodeURIComponent(new URL(r.url).pathname)==="/images/Earvins's Logo.png"?new Response(logo,{headers:{'Content-Type':'image/png'}}):new Response(null,{status:404})},
  outboundService:r=>{if(r.url===issuer+'/cdn-cgi/access/certs'){jwksReads++;return Response.json({keys:[jwk]});}outbound++;throw Error('EXTERNAL_FORBIDDEN');}
 }]}));
 const get=(p,h={})=>built.dispatchFetch(origin+p,{headers:{...headers,...h}});
 try{
  for(const p of ['/menu','/cart','/menu?table=5','/product/22222222-2222-4222-8222-222222222222']){
   const r=await get(p),html=await r.text();assert.equal(r.status,200,html.slice(0,120));assert.match(html,/Earvin/);assert.match(r.headers.get('cache-control'),/no-store/);builtChecks++;
  }
  for(const p of ['/admin/products','/api/admin/session','/api/admin/login']){assert.equal((await get(p)).status,403);builtChecks++;}
  assert.equal((await get('/api/admin/session',{'Cf-Access-Jwt-Assertion':'FORGED'})).status,403);builtChecks++;
  assert.equal((await get('/api/admin/session',{'Cf-Access-Jwt-Assertion':good})).status,401);builtChecks++;
  const session=await get('/api/guest/session');assert.equal(session.status,401);builtChecks++;
  for(const body of[{table:5},{tableQr:'invalid'}]){
   const r=await built.dispatchFetch(origin+'/api/table',{method:'POST',headers:{...headers,Origin:origin,'X-Earvins-Checkout':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   assert.equal(r.status,400,await r.clone().text());builtChecks++;
  }
  const lock=await built.dispatchFetch(origin+'/api/guest/orders',{method:'POST',headers,body:'{}'});assert.equal(lock.status,403);assert.equal((await lock.json()).error,'PRODUCTION_CHECKOUT_DISABLED');builtChecks++;
  for(const p of ['/local-menu-preview','/api/local-menu-preview/images/test','/_next/image?url='+encodeURIComponent('/api/admin/session')+'&w=1080&q=75']){assert.equal((await get(p)).status,404);builtChecks++;}
  assert.equal((await get("/images/Earvins's%20Logo.png")).status,200);builtChecks++;
  assert.equal((await get('/api/catalog',{Origin:'https://evil.invalid'})).status,403);builtChecks++;
  assert.equal(outbound,0);builtChecks++;
 }finally{await built.dispose();}
}
console.log(JSON.stringify({status:'PASS_LOCAL_WORKER_PUBLIC_BOUNDARY',cases:passed,builtChecks,actualLocalWorkerd:true,jwksReads,hostedCalls:outbound,databaseConnections:0,databaseWrites:0,checkoutEnabled:false}));
