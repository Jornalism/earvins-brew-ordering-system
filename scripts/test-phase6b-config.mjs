// Offline policy/config/migration proposal tests. No network or DB connections.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {production011Proposal} from './production-011-proposal.mjs';
const root=new URL('../',import.meta.url),require=createRequire(import.meta.url);
function load(source,mocks={}){
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};new Function('require','exports',code)(name=>{if(name==='server-only')return {};if(name in mocks)return mocks[name];throw Error('Unexpected runtime dependency');},exports);return exports;
}
let passed=0;const check=fn=>{fn();passed++;};
const policy=load(await readFile(new URL('src/lib/deployment/policy.ts',root),'utf8'));
check(()=>assert.equal(policy.productionEnvelopeRequired({NODE_ENV:'production',EARVINS_LOCAL_ORDERING:'1'}),false));
for(const env of [{EARVINS_RUNTIME:'production-private'},{EARVINS_RUNTIME:'typo'},{EARVINS_RUNTIME:''},{CLOUDFLARE_ACCOUNT_ID:'synthetic'},{EARVINS_RELEASE_ARTIFACT:'1'}])check(()=>assert.equal(policy.productionEnvelopeRequired(env),true));
const response=policy.preparationResponse();check(()=>assert.equal(response.status,503));check(()=>assert.match(response.headers.get('Cache-Control'),/no-store/));
check(()=>assert.equal(typeof policy.rejectPreparationRequest,'function'));
assert.equal((await policy.rejectPreparationRequest(new Request('https://test.invalid',{method:'POST',body:'{}'}))).status,503);passed++;
let oversizedCancelled=false;
const oversized=new ReadableStream({start(c){c.enqueue(new Uint8Array(9000));},cancel(){oversizedCancelled=true;}});
assert.equal((await policy.rejectPreparationRequest(new Request('https://test.invalid',{method:'POST',body:oversized,duplex:'half'}))).status,503);assert(oversizedCancelled);passed++;
let slowCancelled=false;
const slow=new ReadableStream({cancel(){slowCancelled=true;}}),started=Date.now();
assert.equal((await policy.rejectPreparationRequest(new Request('https://test.invalid',{method:'POST',body:slow,duplex:'half'}))).status,503);assert(slowCancelled);assert(Date.now()-started<2000);passed++;
const {productionConfig,productionDatabaseOptions}=load(await readFile(new URL('src/lib/deployment/production-config.ts',root),'utf8'));
// Reserved synthetic test values: never a real project or usable credential.
const project='a'.repeat(20),host='aws-0-test-region.pooler.supabase.com';
const valid={EARVINS_RUNTIME:'production-private',EARVINS_PUBLIC_CHECKOUT:'disabled',EARVINS_CANONICAL_ORIGIN:'https://fixture.example.workers.dev',EARVINS_SUPABASE_PROJECT_REF:project,EARVINS_SUPABASE_URL:`https://${project}.supabase.co`,EARVINS_SUPABASE_POOLER_HOST:host,EARVINS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+ 'x'.repeat(24),EARVINS_GUEST_DATABASE_URL:`postgresql://earvins_guest_app.${project}:${'x'.repeat(40)}@${host}:6543/postgres`,EARVINS_GUEST_IP_HMAC_KEY:'x'.repeat(43)};
valid.EARVINS_DEVELOPER_SUPABASE_ID='11111111-1111-4111-8111-111111111111';
check(()=>assert.equal(productionConfig(valid).checkoutEnabled,false));
check(()=>assert.equal(productionConfig(valid).secureCookies,true));
for(const[name,value]of [['NODE_TLS_REJECT_UNAUTHORIZED','0'],['PGSSLMODE','disable']])check(()=>assert.throws(()=>productionConfig({...valid,[name]:value})));
for(const name of Object.keys(valid))check(()=>assert.throws(()=>productionConfig({...valid,[name]:undefined}),/PRODUCTION_CONFIGURATION_NOT_READY/));
for(const[name,value]of [['EARVINS_PUBLIC_CHECKOUT','enabled'],['EARVINS_LOCAL_ORDERING','1'],['EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP','1'],['EARVINS_LOCAL_ANON_KEY',''],['EARVINS_CANONICAL_ORIGIN','http://fixture.example.workers.dev'],['EARVINS_CANONICAL_ORIGIN','https://evil.invalid'],['EARVINS_SUPABASE_URL','https://different.supabase.co'],['EARVINS_SUPABASE_POOLER_HOST','localhost'],['NEXT_PUBLIC_DATABASE_PASSWORD','synthetic']])check(()=>assert.throws(()=>productionConfig({...valid,[name]:value})));
for(const url of [valid.EARVINS_GUEST_DATABASE_URL+'?sslmode=no-verify',valid.EARVINS_GUEST_DATABASE_URL.replace(':6543',':5432'),valid.EARVINS_GUEST_DATABASE_URL.replace('earvins_guest_app.','postgres.'),valid.EARVINS_GUEST_DATABASE_URL.replace(host,'evil.invalid')])check(()=>assert.throws(()=>productionConfig({...valid,EARVINS_GUEST_DATABASE_URL:url})));
const options=productionDatabaseOptions(productionConfig(valid));check(()=>assert.equal(options.ssl.rejectUnauthorized,true));check(()=>assert.equal(options.ssl.servername,host));check(()=>assert.equal(options.max,1));
const original=await readFile(new URL('supabase/migrations/20261020001100_guarded_menu_section_removal.sql',root),'utf8');
const proposed=production011Proposal(original),saved=await readFile(new URL('deployment/workers/migration-011-production.proposed.sql',root),'utf8');
check(()=>assert.equal(proposed.replaceAll('\r\n','\n').trim(),saved.replaceAll('\r\n','\n').trim()));
check(()=>assert.equal((proposed.match(/do \$optional_local_role\$/g)||[]).length,3));
check(()=>assert.throws(()=>production011Proposal(original.replace('earvins_guest_server,earvins_local_order_server','unexpected_role')),/review required/));
// Every function/policy/trigger statement remains byte-identical after removing
// only the three guarded revocation additions; no new grants are introduced.
const strip=sql=>sql.replace(/do \$optional_local_role\$[\s\S]*?end \$optional_local_role\$;/g,'').replaceAll(',earvins_local_order_server','').replace(/\s+/g,' ').replaceAll(')from ',') from ').trim();
check(()=>assert.equal(strip(original),strip(proposed)));
const wrangler=JSON.parse(await readFile(new URL('deployment/workers/wrangler.jsonc',root),'utf8'));
check(()=>assert.equal(wrangler.workers_dev,false));check(()=>assert.equal(wrangler.preview_urls,false));check(()=>assert.deepEqual(wrangler.routes,[]));check(()=>assert.equal(wrangler.assets.run_worker_first,true));
const context={productionRequest:()=>undefined};
const proxy=load(await readFile(new URL('src/proxy.ts',root),'utf8'),{'next/server':require('next/server'),'./lib/deployment/policy':policy,'./lib/deployment/request-context':context});
const prior=process.env.EARVINS_RUNTIME;try{process.env.EARVINS_RUNTIME='production-private';check(()=>assert.equal(proxy.proxy().status,503));}finally{if(prior===undefined)delete process.env.EARVINS_RUNTIME;else process.env.EARVINS_RUNTIME=prior;}
const guest=load(await readFile(new URL('src/lib/guest/config.ts',root),'utf8'),{'@/lib/deployment/request-context':context});try{process.env.EARVINS_RUNTIME='production-private';check(()=>assert.throws(()=>guest.guestConfig(),e=>e.status===503));}finally{if(prior===undefined)delete process.env.EARVINS_RUNTIME;else process.env.EARVINS_RUNTIME=prior;}
console.log(JSON.stringify({passed,networkCalls:0,databaseWrites:0,checkoutEnabled:false,migrationApplied:false}));
