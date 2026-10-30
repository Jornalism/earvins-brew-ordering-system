// Temporary LOCAL-only operator UI. No password input or service-role access.
// Uses the existing HttpOnly Developer session on 127.0.0.1, never exposes it.
import {createServer}from 'node:http';
import {readFile,writeFile}from 'node:fs/promises';
import {createHash,randomBytes}from 'node:crypto';
import {resolve,join}from 'node:path';
import assert from 'node:assert/strict';
import {createServerClient,parseCookieHeader,serializeCookieHeader}from '@supabase/ssr';
import {guardLocal,adminSql,run,q}from './local-guest-db-tools.mjs';
await guardLocal();assert.deepEqual(process.argv.slice(2),['--local-installation-approved']);
const root=resolve(import.meta.dirname,'..'),origin='http://127.0.0.1:3004';
const load=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const plan=await load('docs/phase-5j-installation-plan.json');
const proof=await load('docs/phase-5j-option-fix-installed-tests.json');
assert(proof.success&&proof.completeMenu.passed&&proof.completeMenu.requiredNewSizeRows===26);
assert.equal(await adminSql("select md5(pg_get_functiondef('public.apply_local_catalog_import(text)'::regprocedure));"),proof.originalFunctionHash);
assert.deepEqual(JSON.parse(await adminSql(`select plan from local_ordering.catalog_import_plans where sha256=${q(plan.sha256)};`)),plan.sqlPlan);
assert.equal(await adminSql('select count(*)from local_ordering.catalog_import_runs;'),'0','Previous import exists; inspect instead of replaying');
const pointer=await load('tmp/complete-menu-backup-current.json');
const backupFolder=resolve(pointer.backupFolder);assert(backupFolder.startsWith(join(root,'tmp','complete-menu-backup-')));
const verified=JSON.parse(await readFile(join(backupFolder,'verified.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
assert(verified.verified&&verified.tablesCompared===57&&verified.storageFilesCompared);
for(const[file,key]of[['database.dump','databaseSha256'],['roles.sql','rolesSha256'],['storage.tar','storageSha256'],['fingerprints.json','fingerprintsSha256']])assert.equal(hash(await readFile(join(backupFolder,file))),verified[key]);
const baseline=JSON.parse(await readFile(join(backupFolder,'fingerprints.json'),'utf8'));
const protectedTables=Object.keys(baseline).filter(t=>t.startsWith('public.')||['auth.users','auth.mfa_factors','local_ordering.catalog_import_plans','local_ordering.catalog_import_runs'].includes(t));
assert(protectedTables.every(t=>/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(t)));
const fingerprints='select jsonb_object_agg(name,value)from('+protectedTables.map(t=>`select '${t}'as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(row_to_json(x)::text,E'\\n'order by row_to_json(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t;';
const current=JSON.parse(await adminSql(fingerprints));assert.deepEqual(current,Object.fromEntries(protectedTables.map(t=>[t,baseline[t]])),'Material change since backup');
const storageFiles=await run('docker',['exec','supabase_storage_Earvins-Brew-Website','sh','-c','cd /mnt && find . -type f -print0 | sort -z | xargs -0 sha256sum']);
assert.equal(hash(storageFiles),verified.storageFingerprint,'Original Storage bytes differ');
const images=new Map();for(const i of plan.images){assert(resolve(i.path).startsWith(join(root,'generated-assets','menu-review','complete-menu','products')+'\\'));const b=await readFile(i.path);assert.equal(hash(b),i.sha256);assert(b.length<=1048576&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP');images.set(i.id,{...i,bytes:b});}
assert.equal(images.size,88);
const cli=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(cli.slice(cli.indexOf('{')));assert.equal(status.API_URL,'http://127.0.0.1:54321');
const key=status.ANON_KEY||status.PUBLISHABLE_KEY;assert(key);
const journal={planSha256:plan.sha256,phase:'ready',catalogCommitted:false,verifiedImages:[],backupVerified:true};
const save=()=>writeFile(join(backupFolder,'installation-journal.json'),JSON.stringify(journal,null,2)+'\n');
await save();let running=false,finished=false,requests=0;
const server=createServer(async(req,res)=>{
 const pending=[];const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(pending.length?{'Set-Cookie':pending}:{} )});res.end(JSON.stringify(value));};
 try{
  if(req.headers.host!=='127.0.0.1:3004'||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==origin))return send(403,{error:'ORIGIN_REJECTED'});
  if(++requests>100)return send(429,{error:'REQUEST_LIMIT'});
  if(req.method==='GET'&&req.url==='/'){
   const nonce=randomBytes(18).toString('base64url');
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`});
   return res.end(`<!doctype html><html><meta name="viewport" content="width=device-width"><title>LOCAL approved menu installer</title><style>body{font:17px system-ui;max-width:720px;margin:40px auto;padding:20px}button{padding:16px;background:#073a2b;color:white;border:0;border-radius:12px}pre{white-space:pre-wrap}a{color:#471013}</style><h1>LOCAL approved menu installation</h1><p>76 updates · 12 additions · 28 archives · 4 unavailable holds. Private Storage, Developer + MFA required. No production price approval.</p><p id="auth">Checking existing session…</p><button id="install" disabled>Install approved LOCAL menu and publish images</button><pre id="result" role="status"></pre><a href="http://127.0.0.1:3002/admin/products">Admin products</a><script nonce="${nonce}">const b=document.querySelector('#install'),r=document.querySelector('#result');fetch('/status').then(x=>x.json()).then(x=>{document.querySelector('#auth').textContent=x.authorized?'Existing Developer session and MFA verified.':'Sign in and verify MFA at the existing port-3002 admin site first.';b.disabled=!x.authorized||x.finished;});b.onclick=async()=>{b.disabled=true;r.textContent='Installing the atomic catalog transaction, then publishing and verifying 88 images…';try{const x=await fetch('/install',{method:'POST',headers:{'X-Earvins-Install':'1','Content-Type':'application/json'},body:'{}'});r.textContent=JSON.stringify(await x.json(),null,2);}catch{r.textContent='Connection interrupted. Inspect the private journal and import receipt before retrying.';}};</script></html>`);
  }
  const cookies=parseCookieHeader(req.headers.cookie||'');
  const deadline=AbortSignal.timeout(120000);
  const client=createServerClient(status.API_URL,key,{cookieOptions:{name:'earvins_staff_local',path:'/',httpOnly:true,secure:false,sameSite:'strict',maxAge:28800},cookies:{getAll:()=>cookies,setAll:values=>{for(const c of values){const idx=cookies.findIndex(x=>x.name===c.name);if(idx>=0)cookies[idx]=c;else cookies.push(c);pending.push(serializeCookieHeader(c.name,c.value,{...c.options,path:'/',httpOnly:true,secure:false,sameSite:'strict'}));}}},global:{fetch:(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);if(url.origin!==status.API_URL)throw Error('Nonlocal upstream rejected');return fetch(input,{...init,redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(15000),...(init?.signal?[init.signal]:[])])});}}});
  const user=await client.auth.getUser();
  const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();
  const role=user.data.user?await client.from('user_roles').select('role,is_active').eq('user_id',user.data.user.id).eq('is_active',true).maybeSingle():null;
  const authorized=!user.error&&!!user.data.user&&assurance.data?.currentLevel==='aal2'&&role?.data?.role==='developer';
  if(req.method==='GET'&&req.url==='/status')return send(200,{authorized,finished,phase:journal.phase,verifiedImages:journal.verifiedImages.length});
  if(req.method!=='POST'||req.url!=='/install')return send(404,{error:'NOT_FOUND'});
  if(req.headers.origin!==origin||req.headers['x-earvins-install']!=='1'||req.headers['content-type']!=='application/json')return send(403,{error:'REQUEST_REJECTED'});
  let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)return send(413,{error:'TOO_LARGE'});}if(body!=='{}')return send(400,{error:'INVALID_PAYLOAD'});
  if(!authorized)return send(403,{error:'DEVELOPER_MFA_REQUIRED'});
  if(running||finished)return send(409,{error:'INSPECT_EXISTING_RUN'});
  running=true;journal.phase='rpc-started';journal.catalogCommitted=null;await save();
  const applied=await client.rpc('apply_local_catalog_import',{p_sha256:plan.sha256});
  if(applied.error){journal.phase='rpc-failed-inspect-receipt';await save();return send(422,{error:'IMPORT_REJECTED',code:applied.error.code,catalogCommitted:null});}
  journal.catalogCommitted=true;journal.phase='catalog-committed-publishing-images';await save();
  for(const [id,i]of images){
   const path=`products/${id}/main.webp`;
   const uploaded=await client.storage.from('earvins-product-images').upload(path,i.bytes,{contentType:'image/webp',cacheControl:'0',upsert:true});
   if(uploaded.error){journal.phase='image-publication-failed';journal.failedImage=id;await save();return send(422,{error:'IMAGE_PUBLICATION_FAILED',catalogCommitted:true,verifiedImages:journal.verifiedImages.length});}
   const check=await client.storage.from('earvins-product-images').download(path);
   if(check.error||hash(Buffer.from(await check.data.arrayBuffer()))!==i.sha256){journal.phase='image-verification-failed';journal.failedImage=id;await save();return send(422,{error:'IMAGE_VERIFICATION_FAILED',catalogCommitted:true,verifiedImages:journal.verifiedImages.length});}
   journal.verifiedImages.push({id,sha256:i.sha256,bytes:i.bytes.length,kind:i.kind});await save();
  }
  const retry=await client.rpc('apply_local_catalog_import',{p_sha256:plan.sha256});
  if(retry.error||retry.data?.idempotent!==true){journal.phase='post-publication-retry-check-failed';await save();return send(422,{error:'RETRY_VERIFICATION_FAILED',catalogCommitted:true,verifiedImages:88});}
  journal.phase='complete';finished=true;await save();
  const report={catalogCommitted:true,imagesVerified:88,idempotentRetry:true,counts:plan.counts,reviewHolds:30,productionPricesApproved:false,completedAt:new Date().toISOString()};
  await writeFile(join(root,'docs/phase-5j-actual-installation.json'),JSON.stringify(report,null,2)+'\n');return send(200,report);
 }catch{if(running){journal.phase='error-inspect-journal';await save().catch(()=>{});}if(!res.headersSent)send(503,{error:'LOCAL_INSTALLATION_STOPPED',catalogCommitted:journal.catalogCommitted,verifiedImages:journal.verifiedImages.length});else res.end();}
});
server.listen(3004,'127.0.0.1',()=>console.log('Temporary LOCAL installer: http://127.0.0.1:3004 — existing Developer/MFA session required.'));
server.requestTimeout=150000;server.headersTimeout=10000;
setTimeout(()=>server.close(),15*60*1000).unref();
