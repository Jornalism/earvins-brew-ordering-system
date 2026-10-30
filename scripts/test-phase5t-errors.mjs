// Isolated request/error tests. No network, credentials, accounts or DB writes.
import assert from'node:assert/strict';
import{readFile,writeFile}from'node:fs/promises';
import ts from'typescript';
import{createRequire}from'node:module';
const load=async file=>{
 const source=await readFile(new URL('../src/lib/admin/'+file,import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
};
const{adminUpstreamFailure}=await load('upstream-error.ts');let passed=0;
for(const[input,status]of[[{status:0},503],[{status:503},503],[{name:'AuthRetryableFetchError'},503],[{status:429},429],[{code:'42501'},403],[{code:'40001'},409],[{code:'23505'},409],[{code:'22023'},422],[{code:'PGRST301'},401],[{message:'Failed to fetch'},503]]){assert.equal(adminUpstreamFailure(input).status,status);passed++;}
const{adminRequest,AdminRequestError}=await load('client-request.ts');const original=globalThis.fetch;let calls=0,inFlight=0,max=0;
try{
 globalThis.fetch=async()=>{calls++;inFlight++;max=Math.max(max,inFlight);await new Promise(r=>setTimeout(r,5));inFlight--;return Response.json({ok:true});};
 await Promise.all([adminRequest('a'),adminRequest('b'),adminRequest('session')]);assert.equal(max,1);assert.equal(calls,3);passed++;
 globalThis.fetch=async()=>{calls++;return Response.json({error:'RATE_LIMIT'},{status:429,headers:{'Retry-After':'60'}});};
 await assert.rejects(adminRequest('limited',{}),e=>e instanceof AdminRequestError&&e.status===429&&e.retryAfter===60000);const before=calls;
 await assert.rejects(adminRequest('limited',{}),e=>e.status===429);assert.equal(calls,before);passed++;
 globalThis.fetch=async()=>{calls++;throw new TypeError('Disconnected');};const start=calls;
 await assert.rejects(adminRequest('uncertain',{}),e=>e.status===0);assert.equal(calls,start+1);passed++;
 for(const status of[401,403,409,503]){globalThis.fetch=async()=>Response.json({error:'SAFE_CODE'},{status});await assert.rejects(adminRequest('case'+status,{}),e=>e.status===status);passed++;}
}finally{globalThis.fetch=original;}
// Exercise the actual route handler with isolated SDK doubles, never real Auth.
const require=createRequire(import.meta.url),next=require('next/server');
class GuestError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
let authError={status:503,name:'AuthRetryableFetchError'};
let productWrites=0;
function clientDouble(){return {
 auth:{getUser:async()=>({data:{user:authError?null:{id:'11111111-1111-4111-8111-111111111111'}},error:authError}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2'}}),listFactors:async()=>({data:{totp:[]}})}},
 from:table=>{
  let expected='';const builder={select:()=>table==='products'?Promise.resolve({data:expected==='2026-10-21T00:00:00Z'?[{id:'11111111-1111-4111-8111-111111111111'}]:[],error:null}):builder,
   eq:(name,value)=>{if(name==='updated_at')expected=value;return builder;},maybeSingle:async()=>({data:{role:'developer',is_active:true},error:null}),limit:async()=>({data:[{id:'fixture'}],error:null}),update:()=>{productWrites++;return builder;}};return builder;
 }
};}
const server=ts.transpileModule(await readFile(new URL('../src/lib/admin/server.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exports={};const priorKey=process.env.EARVINS_LOCAL_ANON_KEY;process.env.EARVINS_LOCAL_ANON_KEY='local-test-double-not-a-credential';
const map={
 'server-only':{},'@supabase/ssr':{createServerClient:clientDouble},
 'node:crypto':require('node:crypto'),'./upstream-error':{adminUpstreamFailure},'./product-draft-routes':{},'./product-image':{},'next/server':next,
 '@/lib/guest/config':{GuestError,guestConfig:()=>({localTest:true,host:'127.0.0.1:3130',origin:'http://127.0.0.1:3130',secure:false})},
 '@/lib/guest/security':{response:(data,status=200)=>next.NextResponse.json(data,{status}),jsonBody:req=>req.json(),uuid:/^[0-9a-f-]{36}$/i}
};
try{
 new Function('require','exports',server)(name=>{assert(name in map,'Unexpected import');return map[name];},exports);
 for(const[error,status]of[[{status:503,name:'AuthRetryableFetchError'},503],[{status:0,name:'AuthRetryableFetchError'},503],[{status:429},429],[{status:401},401]]){
  authError=error;const result=await exports.adminRoute(new next.NextRequest('http://127.0.0.1:3130/api/admin/session',{headers:{host:'127.0.0.1:3130'}}),['session']);
  assert.equal(result.status,status);if([429,503].includes(status))assert(result.headers.has('retry-after'));assert.equal(result.cookies.getAll().length,0);passed++;
 }
 authError=null;
 for(const[version,status]of[[undefined,400],['stale',409],['2026-10-21T00:00:00Z',200]]){
  const before=productWrites,result=await exports.adminRoute(new next.NextRequest('http://127.0.0.1:3130/api/admin/product',{method:'POST',headers:{host:'127.0.0.1:3130',origin:'http://127.0.0.1:3130','content-type':'application/json','x-earvins-admin':'1'},body:JSON.stringify({id:'11111111-1111-4111-8111-111111111111',expectedUpdatedAt:version,fields:{is_available:false}})}),['product']);
  assert.equal(result.status,status);if(version===undefined)assert.equal(productWrites,before);passed++;
 }
}finally{if(priorKey===undefined)delete process.env.EARVINS_LOCAL_ANON_KEY;else process.env.EARVINS_LOCAL_ANON_KEY=priorKey;}
const report={passed,networkRequests:0,automaticWriteRetries:0,classificationAndCookieRequestOrdering:true};await writeFile(new URL('../docs/phase-5t-errors.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
