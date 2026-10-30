import{readFile}from'node:fs/promises';import assert from'node:assert/strict';import ts from'typescript';
const s=await readFile(new URL('../src/lib/deployment/worker-handler.ts',import.meta.url),'utf8'),x={};
new Function('require','exports',ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(()=>({}),x);
let cases=0;for(const status of[200,304,403,404,429,503]){const r=x.privateResponse(new Response(status===304?null:'fixture',{status,headers:{'Content-Security-Policy':"frame-ancestors 'none'; object-src 'none'"}}));
 assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');assert.equal(r.headers.get('X-Frame-Options'),'DENY');assert.match(r.headers.get('Permissions-Policy'),/camera=\(\)/);assert.match(r.headers.get('Cache-Control'),/no-store/);assert.equal(r.headers.get('Content-Security-Policy'),"frame-ancestors 'none'; object-src 'none'");cases++;}
console.log(JSON.stringify({status:'PASS_RELEASE_HEADERS',cases,hostedCalls:0}));
