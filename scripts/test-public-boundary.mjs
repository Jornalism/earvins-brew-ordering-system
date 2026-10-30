// Local inert fixtures only. Actual handlers + TS + NextRequest; no Auth/PG I/O.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import ts from 'typescript';
const root=fileURLToPath(new URL('../',import.meta.url)),require=createRequire(import.meta.url);
globalThis.fetch=()=>{throw Error('EXTERNAL_NETWORK_FORBIDDEN');};
const cache=new Map(),mocks=new Map();
function load(p){p=resolve(root,p);if(mocks.has(p))return mocks.get(p);if(cache.has(p))return cache.get(p);const out={};cache.set(p,out);
 const code=ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports',code)(id=>id==='server-only'?{}:id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):id.startsWith('.')?load(resolve(dirname(p),id)+'.ts'):require(id),out);return out;
}
const origin='https://public-fixture.test.workers.dev',uid='11111111-1111-4111-8111-111111111111',pid='22222222-2222-4222-8222-222222222222',project='a'.repeat(20);
const env={EARVINS_RUNTIME:'production-public',EARVINS_PUBLIC_CHECKOUT:'disabled',EARVINS_CANONICAL_ORIGIN:origin,
 EARVINS_SUPABASE_PROJECT_REF:project,EARVINS_SUPABASE_URL:`https://${project}.supabase.co`,EARVINS_SUPABASE_POOLER_HOST:'aws-0-fixture.pooler.supabase.com',
 EARVINS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+randomBytes(20).toString('hex'),EARVINS_GUEST_DATABASE_URL:`postgresql://earvins_guest_app.${project}:${randomBytes(32).toString('hex')}@aws-0-fixture.pooler.supabase.com:6543/postgres`,
 EARVINS_GUEST_IP_HMAC_KEY:randomBytes(32).toString('base64url'),EARVINS_DEVELOPER_SUPABASE_ID:uid,
 EARVINS_ACCESS_ISSUER:'https://fixture.cloudflareaccess.com',EARVINS_ACCESS_AUDIENCE:'a'.repeat(64),EARVINS_ACCESS_DEVELOPER_SUB:'fixture-developer-subject',EARVINS_ACCESS_DEVELOPER_EMAIL:'developer@example.invalid'};
const names=['READ_BURST','TRACK_BURST','SESSION_BURST','CHECKOUT_BURST','ADMIN_BURST','AUTH_BURST','LOGIN_BURST'];
const keys=[];let denyPeer=false,denyCoarse=false,limiterThrows=false;
const limiter={limit:async({key})=>{keys.push(key);if(limiterThrows)throw Error('fixture');return{success:!(denyPeer&&key.startsWith('guest:')||denyCoarse&&key.startsWith('route:'))};}};
const bindings=()=>({...env,...Object.fromEntries(names.map(n=>[n,limiter]))});
const context=load('src/lib/deployment/request-context.ts');
const boundary=load('src/lib/deployment/public-boundary.ts');
const worker=load('src/lib/deployment/worker-handler.ts');
let dispatches=0,verifies=0;
const identity={subject:env.EARVINS_ACCESS_DEVELOPER_SUB,email:env.EARVINS_ACCESS_DEVELOPER_EMAIL};
const handler=worker.createProductionHandler(async r=>{dispatches++;const c=context.productionRequest();await Promise.resolve();return Response.json({
 path:new URL(r.url).pathname,staff:!!c.identity,peer:c.customerIpHash,checkout:c.config.checkoutEnabled,
 assertion:r.headers.has('Cf-Access-Jwt-Assertion'),internal:r.headers.has('x-earvins-private-verified'),ip:r.headers.has('CF-Connecting-IP'),
 auth:r.headers.has('authorization'),staffCookie:(r.headers.get('cookie')||'').includes('earvins_staff'),
 middleware:r.headers.has('x-middleware-rewrite'),nextUrl:r.headers.has('next-url')},{headers:{'Cache-Control':'public, max-age=3600'}});
},async r=>{verifies++;if(r.headers.get('Cf-Access-Jwt-Assertion')!=='SYNTHETIC_APPROVED_ACCESS')throw Error('denied');return identity;});
function req(path,method='GET',extra={},cf={colo:'MNL',tlsVersion:'TLSv1.3',httpProtocol:'HTTP/2'}){
 const headers=new Headers({Host:new URL(origin).host,'CF-Connecting-IP':'192.0.2.1'});for(const[k,v]of Object.entries(extra))headers.set(k,v);
 const r=new Request(origin+path,{method,headers,...(method==='POST'?{body:'{}'}:{})});
 if(cf!==null)Object.defineProperty(r,'cf',{value:cf});return r;
}
const results=[];async function test(name,fn){await fn();results.push({name,status:'PASS'});}
for(const p of ['/','/menu','/menu?table=5','/menu?_rsc=fixture','/cart',`/product/${pid}`,`/order/${pid}`,`/order/${pid}/status`,
 '/api/catalog','/api/guest/session',`/api/guest/orders/${pid}`,`/api/catalog-image/${pid}`,'/_next/static/chunks/app.js',"/images/Earvins's%20Logo.png",'/_next/image?url='+encodeURIComponent("/images/Earvins's Logo.png")+'&w=1080&q=75'])await test('anonymous customer allowlist '+p.split('?')[0],async()=>{
 const old=verifies,r=await handler(req(p),bindings());assert.equal(r.status,200);const b=await r.json();assert.equal(b.staff,false);assert.equal(b.checkout,false);assert.equal(b.ip,false);assert.equal(verifies,old);assert.match(r.headers.get('cache-control'),/no-store/);
});
for(const p of ['/admin','/admin/products','/api/admin/session','/api/admin/login','/api/%61dmin/session'])await test('anonymous staff access blocked '+p,async()=>{
 const n=dispatches;assert.equal((await handler(req(p),bindings())).status,403);assert.equal(dispatches,n);
});
await test('valid Access staff identity remains required and forwarded only in context',async()=>{
 const r=await handler(req('/admin/products','GET',{'Cf-Access-Jwt-Assertion':'SYNTHETIC_APPROVED_ACCESS'}),bindings());assert.equal(r.status,200);const d=await r.json();assert.equal(d.staff,true);assert.equal(d.assertion,false);
});
await test('forged Access/internal/staff credentials cannot elevate a public request',async()=>{
 const r=await handler(req('/menu','GET',{'Cf-Access-Jwt-Assertion':'FORGED','Cf-Access-Authenticated-User-Email':identity.email,
 'x-earvins-private-verified':'1',authorization:'Bearer SYNTHETIC','x-middleware-rewrite':origin+'/admin','next-url':'/admin',
 cookie:'__Host-earvins_staff=FAKE; __Host-earvins_guest='+'x'.repeat(43)}),bindings());
 const d=await r.json();for(const k of ['staff','assertion','internal','auth','staffCookie','middleware','nextUrl'])assert.equal(d[k],false);
});
for(const p of ['/local-menu-preview','/api/local-menu-preview/images/a','/api/adminish','/api/catalog/extra','/_next/data/a/admin.json',
 '/_next/static/chunk.js.map','/_next/image?url='+encodeURIComponent('/api/admin/catalog')+'&w=1080&q=75','/_next/image?url=https://evil.invalid/a&w=1080&q=75'])await test('default deny and image proxy restrictions '+p.split('?')[0],async()=>{
 const n=dispatches;assert.equal((await handler(req(p),bindings())).status,404);assert.equal(dispatches,n);
});
for(const p of ['/api/guest/orders','/api/guest/orders/','/api/guest/%6frders'])await test('checkout immutable before dispatch '+p,async()=>{
 const n=dispatches,v=verifies,r=await handler(req(p,'POST'),bindings());assert.equal(r.status,403);assert.equal((await r.json()).error,'PRODUCTION_CHECKOUT_DISABLED');assert.equal(dispatches,n);assert.equal(verifies,v);
});
for(const p of ['/api/guest%2forders','/api/%ZZ','//api//guest/orders','/api/guest/%256frders'])await test('ambiguous path fails closed '+p,async()=>{
 const n=dispatches;assert.equal((await handler(req(p,'POST'),bindings())).status,400);assert.equal(dispatches,n);
});
await test('public server actions unavailable',async()=>{assert.equal((await handler(req('/menu','POST',{'next-action':'forged'}),bindings())).status,404);});
for(const h of [{origin:'https://evil.invalid'},{'sec-fetch-site':'cross-site'},{host:'evil.invalid'}])await test('cross-origin API rejected',async()=>{
 const n=dispatches;assert.equal((await handler(req('/api/catalog','GET',h),bindings())).status,403);assert.equal(dispatches,n);
});
await test('safe cross-site top-level QR navigation allowed without opening cross-site APIs',async()=>{
 assert.equal((await handler(req('/menu','GET',{'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'}),bindings())).status,200);
 assert.equal((await handler(req('/api/catalog','GET',{'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'}),bindings())).status,403);
});
for(const p of ['/api/table','/api/guest/session'])await test('public JSON POST admission requires exact origin and intent '+p,async()=>{
 assert.equal((await handler(req(p,'POST'),bindings())).status,403);
 assert.equal((await handler(req(p,'POST',{origin,'x-earvins-checkout':'1'}),bindings())).status,200);
});
for(const [h,cf]of [[{},null],[{},{}],[{'cf-worker':'evil.example'},undefined],[{'cf-ew-via':'1'},undefined],[{'cf-connecting-ip':'garbage'},undefined],
 [{'cf-connecting-ip':'192.0.2.1,192.0.2.2'},undefined],[{'cf-connecting-ip':'2a06:98c0:3600::103'},undefined],
 [{'cf-connecting-ipv6':'2001:db8::1'},undefined],[{'cf-pseudo-ipv4':'240.0.0.1'},undefined]])await test('untrusted or incomplete peer fails closed',async()=>{
 assert.equal((await handler(req('/api/catalog','GET',h,cf),bindings())).status,503);
});
await test('public IP hash is stable canonical secret-keyed and not controlled by forwarded claims',async()=>{
 const p=r=>boundary.publicPeerHash(r,env.EARVINS_GUEST_IP_HMAC_KEY),a=await p(req('/menu'));
 assert.match(a,/^[A-Za-z0-9_-]{43}$/);assert.equal(a,await p(req('/menu','GET',{'x-forwarded-for':'198.51.100.2','x-real-ip':'198.51.100.3'})));
 assert.notEqual(a,await p(req('/menu','GET',{'cf-connecting-ip':'192.0.2.2'})));
 assert.equal(await p(req('/menu','GET',{'cf-connecting-ip':'2001:0db8:0:0:0:0:0:1'})),await p(req('/menu','GET',{'cf-connecting-ip':'2001:db8::1'})));
 assert.notEqual(a,await boundary.publicPeerHash(req('/menu'),randomBytes(32).toString('base64url')));
 assert(!keys.some(k=>k.includes('192.0.2.1')||k.includes(identity.subject)));
});
for(const mode of ['peer','coarse','error'])await test('rate denial or unavailable limiter prevents dispatch '+mode,async()=>{
 const n=dispatches;denyPeer=mode==='peer';denyCoarse=mode==='coarse';limiterThrows=mode==='error';
 const r=await handler(req('/api/catalog'),bindings());assert.equal(r.status,mode==='error'?503:429);assert.equal(dispatches,n);assert.equal(r.headers.get('set-cookie'),null);
 denyPeer=denyCoarse=limiterThrows=false;
});
await test('missing protection/configuration never permits public dispatch',async()=>{
 assert.equal((await handler(req('/menu'),{...bindings(),READ_BURST:undefined})).status,503);
 assert.equal((await handler(req('/menu'),{...bindings(),EARVINS_ACCESS_AUDIENCE:''})).status,503);
 assert.equal((await handler(req('/menu'),{...bindings(),EARVINS_PUBLIC_CHECKOUT:'enabled'})).status,503);
});
await test('private mode stays private and request context does not leak',async()=>{
 assert.equal((await handler(req('/menu'),{...bindings(),EARVINS_RUNTIME:'production-private'})).status,403);
 const pair=await Promise.all([handler(req('/menu'),bindings()),handler(req('/admin','GET',{'Cf-Access-Jwt-Assertion':'SYNTHETIC_APPROVED_ACCESS'}),bindings())]);
 assert.equal((await pair[0].json()).staff,false);assert.equal((await pair[1].json()).staff,true);assert.equal(context.productionRequest(),undefined);
});

// Actual route/API checks below substitute only Auth/PG transports; no persistent DB.
let dbCalls=0,authCalls=0,aal='aal1',staffRole='developer';
mocks.set(resolve(root,'src/lib/guest/database.ts'),{guestTransaction:async(_c,fn)=>{dbCalls++;return fn({query:async()=>({rows:[]})});}});
mocks.set(resolve(root,'src/lib/admin/product-image.ts'),{prepareDraftImage:async()=>{throw Error('NO_IMAGE_WRITE');},DraftImageError:class extends Error{}});
mocks.set(resolve(root,'src/lib/admin/product-draft-routes.ts'),{productDraftRoute:async()=>{throw Error('NO_WRITE');}});
const sdkModule=require('@supabase/ssr'),original=sdkModule.createServerClient;
// Module-local require interception rather than modification of installed SDK.
const fakeSdk={createServerClient:()=>{authCalls++;const q={select:()=>q,eq:()=>q,limit:()=>q,maybeSingle:async()=>({data:{role:staffRole,is_active:true}}),then:done=>done({data:[{id:pid}]})};return{
 auth:{getUser:async()=>({data:{user:{id:uid,email:identity.email}}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal}}),listFactors:async()=>({data:{totp:[]}})}},from:()=>q};}};
const admin={};const adminCode=ts.transpileModule(fs.readFileSync(resolve(root,'src/lib/admin/server.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function('require','exports',adminCode)(id=>id==='@supabase/ssr'?fakeSdk:id==='server-only'?{}:id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):id.startsWith('.')?load('src/lib/admin/'+id.slice(2)+'.ts'):require(id),admin);
assert.equal(sdkModule.createServerClient,original);
const {NextRequest}=require('next/server'),config=load('src/lib/deployment/production-config.ts').productionConfig(env);
const ctx={config,customerIpHash:await boundary.publicPeerHash(req('/menu'),env.EARVINS_GUEST_IP_HMAC_KEY)};
function next(p,body){return new NextRequest(origin+p,{method:body?'POST':'GET',headers:{Host:new URL(origin).host,...(body?{origin,'x-earvins-checkout':'1','content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});}
await test('direct public admin invocation rejected before constructing Auth client',async()=>{
 const n=authCalls,r=await context.withProductionRequest(ctx,()=>admin.adminRoute(next('/api/admin/session'),['session']));assert.equal(r.status,403);assert.equal(authCalls,n);
});
for(const [role,level,status]of [['developer','aal1',403],['cafe_admin','aal2',403],['developer','aal2',200]])await test('real admin role MFA gate '+role+' '+level,async()=>{
 staffRole=role;aal=level;const action=status===200?'session':'catalog';const r=await context.withProductionRequest({config,identity},()=>admin.adminRoute(next('/api/admin/'+action),[action]));assert.equal(r.status,status);
});
const catalog=load('src/lib/guest/catalog.ts');
for(const body of [{table:5},{tableQr:5},{tableQr:'invalid'},{tableQr:pid}])await test('actual QR route never authorizes table number or nonexistent token',async()=>{
 const r=await context.withProductionRequest(ctx,()=>catalog.customerTable(next('/api/table',body)));assert.equal(r.status,body.tableQr===pid?422:400);
});
await test('actual checkout API remains closed before any database call',async()=>{
 const n=dbCalls,checkout=load('src/lib/guest/checkout.ts');const r=await context.withProductionRequest(ctx,()=>checkout.submit(next('/api/guest/orders',{tableQr:pid,items:[]})));
 assert.equal(r.status,403);assert.equal(dbCalls,n);
});
await test('database abuse key uses only module-owned public peer context',()=>{
 const security=load('src/lib/guest/security.ts');assert.equal(context.withProductionRequest(ctx,()=>security.ipHash({production:true})).toString('base64url'),ctx.customerIpHash);
 assert.throws(()=>context.withProductionRequest({config,identity},()=>security.ipHash({production:true})),e=>e.status===503);
});
await test('existing CSRF token verification remains fail closed',()=>{
 const security=load('src/lib/guest/security.ts'),token=randomBytes(32).toString('base64url');
 assert.throws(()=>security.requireCsrf(next('/api/guest/orders',{}),token),e=>e.status===403);
 const valid=new NextRequest(origin+'/api/guest/orders',{headers:{'x-csrf-token':security.csrfToken(token)}});
 assert.doesNotThrow(()=>security.requireCsrf(valid,token));assert.throws(()=>security.requireCsrf(valid,null),e=>e.status===401);
});
console.log(JSON.stringify({status:'PASS_LOCAL_PUBLIC_BOUNDARY',cases:results.length,results,hostedCalls:0,realDatabaseConnections:0,databaseWrites:0,checkoutEnabled:false}));
