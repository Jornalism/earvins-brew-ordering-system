// Actual entry with inert framework/guards/assets; no external I/O.
import assert from'node:assert/strict';import{readFile}from'node:fs/promises';import ts from'typescript';
const load=(s,m)=>{const x={};new Function('require','exports',ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(id=>{assert(Object.hasOwn(m,id));return m[id];},x);return x;};
const boundary=load((await readFile(new URL('../src/lib/deployment/public-boundary.ts',import.meta.url),'utf8')).replace("import 'server-only';",''),{'node:net':await import('node:net')});
let assets=0,app=0,inside=false;
const e=load(await readFile(new URL('../deployment/workers/entry.mjs',import.meta.url),'utf8'),{
 'vinext/server/fetch-handler':{fetch:async()=>{app++;return new Response('app');}},
 './src/lib/deployment/public-boundary':boundary,
 './src/lib/deployment/worker-handler':{createProductionHandler:dispatch=>async(r,env,ctx)=>{inside=true;try{return await dispatch(r,env,ctx);}finally{inside=false;}}}
});
const env={ASSETS:{fetch:async()=>{assert(inside);assets++;return new Response('asset');}}};let cases=0;
for(const path of['/_next/static/chunks/customer.js','/_next/static/css/layout.css','/_next/static/media/font.woff2']){assert.equal(await(await e.default.fetch(new Request('https://fixture.invalid'+path),env,{})).text(),'asset');cases++;}
for(const path of['/menu','/api/admin/session','/api/catalog-image/11111111-1111-4111-8111-111111111111','/_next/static/chunks/app.js.map']){const n=assets;await e.default.fetch(new Request('https://fixture.invalid'+path),env,{});assert.equal(assets,n);cases++;}
await assert.rejects(e.default.fetch(new Request('https://fixture.invalid/_next/static/chunks/app.js'),{},{}));cases++;
assert.equal(assets,3);assert.equal(app,4);console.log(JSON.stringify({status:'PASS_STATIC_DISPATCH',cases,guarded:true,hostedCalls:0}));
