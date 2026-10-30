// No hosted I/O, real credentials, Auth users or database connection. Real
// WebCrypto signatures + actual LOCAL workerd; disposable fixture only.
import assert from'node:assert/strict';import{readFile,readdir}from'node:fs/promises';import{createRequire}from'node:module';import{pathToFileURL}from'node:url';import{resolve}from'node:path';import{webcrypto,randomBytes}from'node:crypto';import ts from'typescript';
const root=resolve(new URL('../',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')),require=createRequire(import.meta.url);
const depRequire=createRequire('C:/Users/nico/AppData/Local/Temp/Earvins-Workers-Phase5D-20261017/package.json');
const wranglerRequire=createRequire(pathToFileURL(depRequire.resolve('wrangler'))),{Miniflare,convertV4MiniflareOptions}=await import(pathToFileURL(wranglerRequire.resolve('miniflare')).href);
const esbuild=depRequire('esbuild');let passed=0;
const pair=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await webcrypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture-key',alg:'RS256',use:'sig'};
const origin='https://private-fixture.test.workers.dev',project='a'.repeat(20),host='aws-0-fixture.pooler.supabase.com',issuer='https://private-fixture.cloudflareaccess.com';
const values={EARVINS_RUNTIME:'production-private',EARVINS_RELEASE_ARTIFACT:'1',EARVINS_PUBLIC_CHECKOUT:'disabled',EARVINS_CANONICAL_ORIGIN:origin,EARVINS_SUPABASE_PROJECT_REF:project,EARVINS_SUPABASE_URL:`https://${project}.supabase.co`,EARVINS_SUPABASE_POOLER_HOST:host,EARVINS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+randomBytes(20).toString('hex'),EARVINS_GUEST_DATABASE_URL:`postgresql://earvins_guest_app.${project}:${randomBytes(32).toString('hex')}@${host}:6543/postgres`,EARVINS_GUEST_IP_HMAC_KEY:randomBytes(32).toString('base64url'),EARVINS_DEVELOPER_SUPABASE_ID:'11111111-1111-4111-8111-111111111111',EARVINS_ACCESS_ISSUER:issuer,EARVINS_ACCESS_AUDIENCE:'a'.repeat(64),EARVINS_ACCESS_DEVELOPER_SUB:'developer-fixture-subject',EARVINS_ACCESS_DEVELOPER_EMAIL:'developer@example.invalid'};
const now=Math.floor(Date.now()/1000),base={iss:issuer,aud:[values.EARVINS_ACCESS_AUDIENCE],sub:values.EARVINS_ACCESS_DEVELOPER_SUB,email:values.EARVINS_ACCESS_DEVELOPER_EMAIL,type:'app',iat:now,exp:now+600};
async function token(change={},header={}){const h=Buffer.from(JSON.stringify({alg:'RS256',kid:jwk.kid,...header})).toString('base64url'),c=Buffer.from(JSON.stringify({...base,...change})).toString('base64url'),data=h+'.'+c;return data+'.'+Buffer.from(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(data))).toString('base64url');}
const good=await token();
const fixture=`import{createPrivateHandler}from'./src/lib/deployment/worker-handler';import{createAccessVerifier}from'./src/lib/deployment/private-access';import{productionRequest}from'./src/lib/deployment/request-context';const verify=createAccessVerifier(async(url,options)=>{if(url!==${JSON.stringify(issuer+'/cdn-cgi/access/certs')}||options.redirect!=='manual')throw Error();return Response.json({keys:[${JSON.stringify(jwk)}]})});const dispatch=async(r)=>{if(new URL(r.url).pathname==='/fixture-error')throw Error();await Promise.resolve();return Response.json({path:new URL(r.url).pathname,context:!!productionRequest(),assertionForwarded:r.headers.has('Cf-Access-Jwt-Assertion'),checkout:productionRequest()?.config.checkoutEnabled},{headers:{'Cache-Control':'public, max-age=3600'}})};export default{fetch:createPrivateHandler(dispatch,verify)};`;
const bundle=await esbuild.build({stdin:{contents:fixture,resolveDir:root,sourcefile:'phase6f-fixture.ts'},bundle:true,write:false,platform:'neutral',format:'esm',target:'es2022',external:['node:async_hooks','node:net'],plugins:[{name:'server-only-test',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'server-only',namespace:'empty'}));b.onLoad({filter:/.*/,namespace:'empty'},()=>({contents:'export {}'}));}}]});
const limitNames=['READ_BURST','TRACK_BURST','SESSION_BURST','CHECKOUT_BURST','ADMIN_BURST','AUTH_BURST','LOGIN_BURST'];
const worker=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',workers:[{name:'phase6f-private',modules:true,compatibilityDate:'2026-10-17',compatibilityFlags:['nodejs_compat'],bindings:values,ratelimits:Object.fromEntries(limitNames.map((n,i)=>[n,{namespace_id:String(62000+i),simple:{limit:600,period:60}}])),outboundService:()=>{throw Error('External I/O forbidden');},script:bundle.outputFiles[0].text}]}));
async function probe(path,assertion=good,method='GET',extra={}){const headers={...extra,...(assertion?{'Cf-Access-Jwt-Assertion':assertion}:{})};return worker.dispatchFetch(origin+path,{method,headers,...(method==='POST'?{body:'{}'}:{})});}
try{
 for(const path of ['/menu','/cart','/admin/products','/api/catalog','/api/admin/session','/_next/static/private.js','/images/logo.png','/local-menu-preview','/menu?_rsc=fixture']){
  let r=await probe(path,null);assert.equal(r.status,403);assert.match(r.headers.get('cache-control'),/no-store/);passed++;
  r=await probe(path);assert.equal(r.status,200);const body=await r.json();assert(body.context);assert.equal(body.assertionForwarded,false);assert.equal(body.checkout,false);assert.match(r.headers.get('cache-control'),/no-store/);passed++;
 }
 for(const change of [{exp:now-1},{iat:now+100},{exp:now+3600},{iss:'https://evil.invalid'},{aud:['b'.repeat(64)]},{sub:'owner-fixture'},{email:'owner@example.invalid'},{type:'service'},{nbf:now+600}]){assert.equal((await probe('/menu',await token(change))).status,403);passed++;}
 for(const h of [{alg:'none'},{alg:'HS256'},{kid:'unknown'},{jku:'https://evil.invalid'},{jwk}]){assert.equal((await probe('/menu',await token({},h))).status,403);passed++;}
 for(const bad of ['broken',good.slice(0,-8)+'AAAAAAAA',good+'.extra']){assert.equal((await probe('/menu',bad)).status,403);passed++;}
 assert.equal((await probe('/menu',null,'GET',{'x-earvins-private-verified':'1','Cf-Access-Authenticated-User-Email':values.EARVINS_ACCESS_DEVELOPER_EMAIL})).status,403);passed++;
 for(const p of ['/api/guest/orders','/api/guest/orders/','//api//guest/orders','/api/guest/%6frders']){const r=await probe(p,good,'POST');assert.equal(r.status,403);assert.equal((await r.json()).error,'PRODUCTION_CHECKOUT_DISABLED');passed++;}
 assert.equal((await probe('/fixture-error')).status,503);passed++;
 assert.equal((await worker.dispatchFetch('https://alternate.invalid/menu',{headers:{'Cf-Access-Jwt-Assertion':good}})).status,403);passed++;
 const results=await Promise.all(Array.from({length:4},()=>probe('/menu')));assert(results.every(r=>r.status===200));passed++;
}finally{await worker.dispose();}
// Focused server wiring checks using mocked PG/Auth, no persistent fixtures.
const modules=new Map(),mock=new Map();function load(path){path=resolve(root,path);if(mock.has(path))return mock.get(path);if(modules.has(path))return modules.get(path);const exp={};modules.set(path,exp);const code=ts.transpileModule(require('node:fs').readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','exports',code)(id=>{if(id==='server-only')return{};if(id.startsWith('@/'))return load('src/'+id.slice(2)+'.ts');if(id.startsWith('.'))return load(resolve(path,'..',id)+'.ts');return require(id);},exp);return exp;}
const context=load('src/lib/deployment/request-context.ts'),config=load('src/lib/deployment/production-config.ts').productionConfig(values),identity={subject:base.sub,email:base.email};
const guest=load('src/lib/guest/config.ts');assert.throws(()=>context.withProductionRequest({config,identity},()=>{throw Error('fixture');}));assert.equal(context.productionRequest(),undefined);passed++;
context.withProductionRequest({config,identity},()=>{const c=guest.guestConfig();assert(c.production&&!c.localTest&&c.secure);assert.equal(c.cookieName,'__Host-earvins_guest');});passed++;
let queries=0,pools=0;mock.set(resolve(root,'src/lib/guest/database.ts'),{guestTransaction:async()=>{queries++;throw Error('Forbidden database access');}});
const checkout=load('src/lib/guest/checkout.ts');const denied=await context.withProductionRequest({config,identity},()=>checkout.submit(new(require('next/server').NextRequest)(origin+'/api/guest/orders',{method:'POST'})));assert.equal(denied.status,403);assert.equal(queries,0);passed++;
// Real DB wrapper, fake connection: assert TLS and exact intended-role audit.
modules.delete(resolve(root,'src/lib/guest/database.ts'));mock.delete(resolve(root,'src/lib/guest/database.ts'));
const pg=require('pg'),originalPool=pg.Pool;let options,commands=[];
class FakePool{constructor(o){options=o;pools++;}on(){}async connect(){return{on(){},removeListener(){},release(){},query:async(sql)=>{commands.push(sql);return sql.startsWith('select session_user')?{rows:[{login:'earvins_guest_app',login_enabled:true,elevated:false,extra_roles:0,table_grants:0,functions:['private.create_guest_session','private.place_order','private.read_customer_catalog','private.read_guest_order','private.resolve_table_qr']}]}:{rows:[]};}};}async end(){pools--;}}
pg.Pool=FakePool;try{const db=load('src/lib/guest/database.ts');await context.withProductionRequest({config,identity},()=>db.guestTransaction(guest.guestConfig(),async()=>42));assert(options.ssl.rejectUnauthorized);assert.equal(options.ssl.servername,host);assert(commands.includes('SET LOCAL ROLE earvins_guest_server'));assert.equal(pools,0);passed++;}finally{pg.Pool=originalPool;}
// Real admin handler with fake Auth transport: verify private Owner denial and
// Developer AAL1/AAL2 boundaries without creating/changing an Auth account.
let role='developer',aal='aal1',userId=config.developerId;
function query(){const q={select:()=>q,eq:()=>q,limit:()=>q,maybeSingle:async()=>({data:{role,is_active:true}}),then:resolve=>resolve({data:[{id:'fixture'}]})};return q;}
mock.set(resolve(root,'src/lib/admin/product-image.ts'),{prepareDraftImage:async()=>{throw Error();},DraftImageError:class extends Error{}});
mock.set(resolve(root,'src/lib/admin/product-draft-routes.ts'),{productDraftRoute:async()=>{throw Error();}});
// Intercept only the Supabase factory while retaining the actual handler.
const adminSource=ts.transpileModule(await readFile(resolve(root,'src/lib/admin/server.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,admin={};
new Function('require','exports',adminSource)(id=>id==='@supabase/ssr'?{createServerClient:(url,key,opts)=>{assert.equal(url,config.apiUrl);assert(opts.cookieOptions.httpOnly&&opts.cookieOptions.secure&&opts.cookieOptions.sameSite==='strict');return{auth:{getUser:async()=>({data:{user:{id:userId,email:identity.email}}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal}}),listFactors:async()=>({data:{totp:[]}})}},from:query};}}:id==='server-only'?{}:id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):id.startsWith('.')?load('src/lib/admin/'+id.slice(2)+'.ts'):require(id),admin);
const adminRequest=()=>new(require('next/server').NextRequest)(origin+'/api/admin/catalog',{headers:{Host:new URL(origin).host}});
for(const[r,a,u,status]of[['cafe_admin','aal2',config.developerId,403],['developer','aal1',config.developerId,403],['developer','aal2','22222222-2222-4222-8222-222222222222',403]]){role=r;aal=a;userId=u;const result=await context.withProductionRequest({config,identity},()=>admin.adminRoute(adminRequest(),['catalog']));assert.equal(result.status,status);passed++;}
role='developer';aal='aal2';userId=config.developerId;assert.equal((await context.withProductionRequest({config,identity},()=>admin.adminRoute(adminRequest(),['session']))).status,200);passed++;
const access=load('src/lib/deployment/private-access.ts');for(const field of ['EARVINS_ACCESS_ISSUER','EARVINS_ACCESS_AUDIENCE','EARVINS_ACCESS_DEVELOPER_SUB','EARVINS_ACCESS_DEVELOPER_EMAIL','EARVINS_CANONICAL_ORIGIN']){assert.throws(()=>access.privateAccessConfig({...values,[field]:''}));passed++;}
// Optional actual vinext release bundle, no remote traffic: outbound fetch can
// reach only the synthetic public JWKS; no database/API call is permitted.
let builtChecks=0,jwksReads=0,blockedOutbound=0,authReads=0,roleReads=0;
if(process.argv[2]){
 const stage=resolve(process.argv[2]);assert(stage.startsWith(resolve(root,'tmp')+'/')||stage.startsWith(resolve(root,'tmp')+'\\'));
 const ratelimits=Object.fromEntries(limitNames.map((n,i)=>[n,{namespace_id:String(62100+i),simple:{limit:600,period:60}}]));
 const moduleRoot=resolve(stage,'dist/server'),main=resolve(moduleRoot,'index.js'),moduleFiles=[main,...(await readdir(moduleRoot,{recursive:true})).filter(p=>p.endsWith('.js')&&resolve(moduleRoot,p)!==main).map(p=>resolve(moduleRoot,p))];
 const api=values.EARVINS_SUPABASE_URL,sessions=new Map();
 async function staffFixture(role='developer',aal='aal2',mode='normal'){
  // These are disposable transport fixtures, NOT Supabase accounts or usable
  // hosted credentials. The fake upstream accepts ONLY these in-memory values.
  const user={id:values.EARVINS_DEVELOPER_SUPABASE_ID,email:values.EARVINS_ACCESS_DEVELOPER_EMAIL,role:'authenticated',aud:'authenticated',factors:[{id:'33333333-3333-4333-8333-333333333333',factor_type:'totp',status:'verified'}]};
  const accessToken=await token({iss:api+'/auth/v1',aud:'authenticated',sub:user.id,role:'authenticated',aal,fixture:randomBytes(8).toString('hex')});
  sessions.set(accessToken,{role,aal,mode,user});
  const session={access_token:accessToken,token_type:'bearer',expires_in:600,expires_at:now+600,refresh_token:randomBytes(24).toString('base64url'),user};
  return '__Host-earvins_staff=base64-'+Buffer.from(JSON.stringify(session)).toString('base64url');
 }
 const upstream=async request=>{
  if(request.url===issuer+'/cdn-cgi/access/certs'){jwksReads++;return Response.json({keys:[jwk]});}
  const url=new URL(request.url),record=sessions.get((request.headers.get('authorization')||'').replace(/^Bearer /,''));
  if(url.origin===api&&request.method==='GET'&&record){
   if(url.pathname==='/auth/v1/user'){authReads++;return record.mode==='invalid'?Response.json({code:'bad_jwt',msg:'Invalid fixture session'},{status:401}):Response.json(record.user);}
   if(url.pathname==='/rest/v1/user_roles'){roleReads++;return record.mode==='outage'?Response.json({message:'Fixture unavailable'},{status:503}):Response.json(record.mode==='revoked'?[]:[{role:record.role,is_active:true,can_cancel_paid:false,can_record_refund:false}]);}
   if(url.pathname==='/rest/v1/cafe_tables')return Response.json([{id:'44444444-4444-4444-8444-444444444444'}]);
  }
  blockedOutbound++;return new Response(null,{status:503});
 };
 // dispatchFetch routes through a loopback HTTP transport. The installed
 // Miniflare restores MF-Original-URL but not Host without upstream rewriting.
 // This LOCAL option restores BOTH to the fixed synthetic canonical origin;
 // it does not open an upstream connection (all outbound I/O is intercepted).
 // Never change application host/origin validation to accommodate that proxy.
 const builtOptions=(bindings=values,limits=ratelimits)=>convertV4MiniflareOptions({host:'127.0.0.1',upstream:origin,workers:[{name:'phase6f-built',modules:moduleFiles.map(path=>({path,type:'ESModule'})),modulesRoot:moduleRoot,compatibilityDate:'2026-10-17',compatibilityFlags:['nodejs_compat'],bindings,ratelimits:limits,serviceBindings:{ASSETS:async()=>new Response(null,{status:404})},outboundService:upstream}]});
 const built=new Miniflare(builtOptions());
 const signed=(cookie,more={})=>({Host:new URL(origin).host,'Cf-Access-Jwt-Assertion':good,...(cookie?{Cookie:cookie}:{}),...more});
 try{
  for(const path of ['/menu','/admin/products','/api/catalog','/api/admin/session','/_next/static/fixture.js',"/images/Earvins's%20Logo.png",'/local-menu-preview']){
   const r=await built.dispatchFetch(origin+path);assert.equal(r.status,403,path);assert.match(r.headers.get('Cache-Control'),/no-store/);builtChecks++;
  }
  for(const path of ['/menu','/admin/products','/cart']){
   const r=await built.dispatchFetch(origin+path,{headers:{'Cf-Access-Jwt-Assertion':good}}),html=await r.text();assert.equal(r.status,200,path+': '+html.slice(0,120));assert.match(html,/Earvin/);assert.match(r.headers.get('Cache-Control'),/no-store/);builtChecks++;
  }
  const r=await built.dispatchFetch(origin+'/api/guest/orders',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':good},body:'{}'});assert.equal(r.status,403);assert.equal((await r.json()).error,'PRODUCTION_CHECKOUT_DISABLED');builtChecks++;
  const auth=await built.dispatchFetch(origin+'/api/admin/session',{headers:{Host:new URL(origin).host,'Cf-Access-Jwt-Assertion':good}}),authBody=await auth.json();assert.equal(auth.status,401,'Built auth denial: '+authBody.error);assert.equal(authBody.error,'LOGIN_REQUIRED');builtChecks++;
  assert.equal(authReads,0,'Missing staff cookie must not contact Auth');builtChecks++;
  const developer=await staffFixture();
  const valid=await built.dispatchFetch(origin+'/api/admin/session',{headers:signed(developer)}),validBody=await valid.json();assert.equal(valid.status,200);assert.equal(validBody.user.role,'developer');assert.equal(validBody.user.verified,true);assert(authReads>0&&roleReads>0);builtChecks++;
  const staleAccess=await token({exp:now-1}),ownerAccess=await token({sub:'owner-fixture-subject',email:'owner@example.invalid'});
  for(const assertion of ['invalid',staleAccess,ownerAccess]){const r=await built.dispatchFetch(origin+'/api/admin/session',{headers:signed(developer,{'Cf-Access-Jwt-Assertion':assertion})});assert.equal(r.status,403);assert.equal((await r.json()).error,'PRIVATE_ACCESS_DENIED');builtChecks++;}
  for(const [role,aal,mode,path,status,code]of[
   ['cafe_admin','aal2','normal','session',403,'DEVELOPER_REQUIRED'],
   ['developer','aal1','normal','tables',403,'MFA_REQUIRED'],
   ['developer','aal2','revoked','session',403,'STAFF_REQUIRED'],
   ['developer','aal2','invalid','session',401,'LOGIN_REQUIRED'],
   ['developer','aal2','outage','session',503,'AUTHORIZATION_UNAVAILABLE'],
  ]){const cookie=await staffFixture(role,aal,mode),r=await built.dispatchFetch(origin+'/api/admin/'+path,{headers:signed(cookie)});assert.equal(r.status,status);assert.equal((await r.json()).error,code);if(mode==='outage')assert.equal(r.headers.get('set-cookie'),null,'Transient outage must not delete the valid staff session');builtChecks++;}
  const restored=await built.dispatchFetch(origin+'/api/admin/session',{headers:signed(developer)});assert.equal(restored.status,200);builtChecks++;
  for(const extra of [{Origin:'https://foreign.invalid','x-earvins-admin':'1'},{Origin:origin}]){const r=await built.dispatchFetch(origin+'/api/admin/fixture-readonly',{method:'POST',headers:signed(developer,{'Content-Type':'application/json',...extra}),body:'{}'});assert.equal(r.status,403);assert.equal((await r.json()).error,'REQUEST_REJECTED');builtChecks++;}
  const permitted=await built.dispatchFetch(origin+'/api/admin/fixture-readonly',{method:'POST',headers:signed(developer,{Origin:origin,'x-earvins-admin':'1','Content-Type':'application/json'}),body:'{}'});assert.equal(permitted.status,404);assert.equal((await permitted.json()).error,'NOT_FOUND');builtChecks++;
  assert.equal(blockedOutbound,0);assert(jwksReads>0);builtChecks++;
 }finally{await built.dispose();}
 // Missing infrastructure/configuration stays closed in the actual bundle.
 const missingLimit={...ratelimits};delete missingLimit.AUTH_BURST;
 for(const [bindings,limits,status,code]of[[values,missingLimit,503,'BURST_PROTECTION_UNAVAILABLE'],[{...values,EARVINS_ACCESS_AUDIENCE:''},ratelimits,503,'PRIVATE_ACCESS_NOT_READY']]){
  const incomplete=new Miniflare(builtOptions(bindings,limits));try{const r=await incomplete.dispatchFetch(origin+'/api/admin/session',{headers:signed()});assert.equal(r.status,status);assert.equal((await r.json()).error,code);builtChecks++;}finally{await incomplete.dispose();}
 }
}
console.log(JSON.stringify({passed,builtChecks,actualLocalWorkerd:true,jwksReads,syntheticAuthReads:authReads,syntheticRoleReads:roleReads,blockedOutbound,hostedNetworkCalls:0,databaseConnections:0,databaseWrites:0,checkoutLocked:true,realHostedIdentityNotTested:true}));
