// Offline evidence checks for the isolated TEMP experiment, not production.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
const root=fileURLToPath(new URL('../',import.meta.url));
const experiment=resolve(process.env.LOCALAPPDATA,'Temp','Earvins-Workers-Phase5D-20261017');
const read=(base,file)=>readFile(resolve(base,file),'utf8');
const compile=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
test('original app dependencies and LOCAL guard were not replaced',async()=>{
 const pkg=JSON.parse(await read(root,'package.json'));assert.equal(pkg.devDependencies.vinext,undefined);assert.equal(pkg.devDependencies.wrangler,undefined);
 assert.equal(await read(root,'src/lib/guest/config.ts'),await read(experiment,'src/lib/guest/config.ts'));
 assert.match(await read(root,'src/lib/guest/database.ts'),/active >= 4/);
});
test('all approved UI source and public assets remain identical in the experiment',async()=>{
 let count=0;async function walk(base){for(const entry of await readdir(base,{withFileTypes:true})){const path=resolve(base,entry.name);if(entry.isDirectory())await walk(path);else if(/\.(tsx|css)$/.test(entry.name)||relative(root,path).startsWith('public')){const rel=relative(root,path);assert.equal(Buffer.compare(await readFile(path),await readFile(resolve(experiment,rel))),0,'UI/asset copy mismatch');count++;}}}
 await walk(resolve(root,'src'));await walk(resolve(root,'public'));assert.ok(count>30);
});
test('request-owned connection keeps the exact original authorization audit',async()=>{
 const original=await read(root,'src/lib/guest/database.ts'),adapted=await read(experiment,'src/lib/guest/database.ts');
 const audit=source=>source.slice(source.indexOf('const audit ='),source.indexOf('await db.query(`SET LOCAL ROLE'));
 assert.equal(audit(original),audit(adapted));assert.match(adapted,/await requestPool.end\(\)/);assert.match(adapted,/max:\s*1/);assert.doesNotMatch(adapted,/globalThis|earvinsGuestPools/);
});
test('Worker public URLs are disabled and no remote bindings are declared',async()=>{
 const cfg=JSON.parse(await read(experiment,'wrangler.jsonc')),pkg=JSON.parse(await read(experiment,'package.json'));
 assert.equal(cfg.workers_dev,false);assert.equal(cfg.preview_urls,false);assert.equal(cfg.dev.ip,'127.0.0.1');
 assert.equal(pkg.scripts['deploy:vinext'],undefined);for(const name of ['hyperdrive','services','kv_namespaces','r2_buckets','d1_databases'])assert.ok(!cfg[name]?.length);
});
test('image redirects fail closed, without credential-bearing redirect following',async()=>{
 const code=await read(experiment,'src/lib/guest/catalog.ts');assert.match(code,/redirect:'manual'/);assert.doesNotMatch(code,/redirect:'follow'|X-Local-Error|X-Local-Key/);
 const performance=compile(await read(root,'src/lib/performance.ts'));
 const cacheCode=(await read(experiment,'src/lib/guest/private-image-cache.ts')).replace("import 'server-only';",'').replace("from '../performance'",`from '${performance}'`);
 const {PrivateImageCache}=await import(compile(cacheCode));
 for(const status of [301,302,303,307,308])await assert.rejects(new PrivateImageCache().read('fixture',async()=>new Response(null,{status,headers:{Location:'https://untrusted.invalid'}})));
});
test('guest session, CSRF, checkout and staff source match the reviewed main app',async()=>{
 for(const file of ['guest/security.ts','guest/checkout.ts','admin/server.ts'])assert.equal(await read(root,'src/lib/'+file),await read(experiment,'src/lib/'+file));
});
