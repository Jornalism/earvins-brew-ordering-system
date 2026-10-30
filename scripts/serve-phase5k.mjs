// Temporary LOCAL operator UI. Uses the real existing HttpOnly Developer/AAL2
// session and normal RLS; never reads passwords or uses a service-role key.
import {createServer}from 'node:http';
import {readFile,writeFile}from 'node:fs/promises';
import {join,resolve}from 'node:path';
import {createHash,randomBytes}from 'node:crypto';
import assert from 'node:assert/strict';
import {createServerClient,parseCookieHeader,serializeCookieHeader}from '@supabase/ssr';
import {guardLocal,adminSql,run,q}from './local-guest-db-tools.mjs';
await guardLocal();assert.deepEqual(process.argv.slice(2),['--approved-local-phase5k']);
const root=resolve(import.meta.dirname,'..'),load=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const plan=await load('docs/phase-5k-plan.json'),proof=await load('docs/phase-5k-import-rehearsal.json');assert(proof.success&&proof.sha256===plan.sha256);
assert.deepEqual(JSON.parse(await adminSql(`select plan from local_ordering.catalog_import_plans where sha256=${q(plan.sha256)};`)),plan.sqlPlan);
const backup=await load('tmp/phase5k-backup-current.json');assert(backup.verified);const verified=JSON.parse(await readFile(join(backup.backupFolder,'verified.json'),'utf8'));assert(verified.verified&&verified.products===120);
const hash=b=>createHash('sha256').update(b).digest('hex'),images=[];
for(const i of plan.images){const b=await readFile(i.path);assert.equal(hash(b),i.sha256);assert(b.length<=1048576&&b.toString('ascii',8,12)==='WEBP');assert.equal(hash(await readFile(i.source)),i.sourceSha256);images.push({...i,data:b});}
const baselineMappings=JSON.parse(await adminSql(`select jsonb_agg(jsonb_build_object('id',id,'updated_at',updated_at,'section',menu_section_id))from public.products where id in(${plan.mapping.map(m=>q(m.id)+'::uuid').join(',')});`));assert.equal(baselineMappings.length,89);
const cli=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),local=JSON.parse(cli.slice(cli.indexOf('{')));assert.equal(local.API_URL,'http://127.0.0.1:54321');
const origin='http://127.0.0.1:3004';let running=false,finished=false,count=0;
const journal={planSha256:plan.sha256,phase:'ready',catalogCommitted:false,sections:[],images:[],mappings:[]};
const save=()=>writeFile(join(backup.backupFolder,'phase5k-journal.json'),JSON.stringify(journal,null,2)+'\n');await save();
const server=createServer(async(req,res)=>{
 const pending=[];const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...(pending.length?{'Set-Cookie':pending}:{})});res.end(JSON.stringify(data));};
 try{
  if(req.headers.host!=='127.0.0.1:3004'||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==origin))return send(403,{error:'ORIGIN_REJECTED'});
  if(++count>100)return send(429,{error:'LIMIT'});
  if(req.method==='GET'&&req.url==='/'){
   const nonce=randomBytes(18).toString('base64url');res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','X-Frame-Options':'DENY','Content-Security-Policy':`default-src 'none';script-src 'nonce-${nonce}';style-src 'unsafe-inline';connect-src 'self';base-uri 'none';frame-ancestors 'none'`});
   return res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>LOCAL Phase 5K installer</title><style>body{font:17px system-ui;max-width:720px;margin:35px auto;padding:20px}button{padding:16px;background:#073a2b;color:white;border:0;border-radius:12px}pre{white-space:pre-wrap}</style><h1>Approved LOCAL menu sections and candidates</h1><p>16 sections · 88 existing mappings · 23 unavailable candidates · restore existing Pistachio Croffle · 24 private images.</p><p id="auth">Checking Developer and MFA…</p><button id="go" disabled>Install approved LOCAL Phase 5K</button><pre id="result" role="status"></pre><script nonce="${nonce}">const b=document.querySelector('#go'),r=document.querySelector('#result');fetch('/status').then(x=>x.json()).then(x=>{document.querySelector('#auth').textContent=x.authorized?'Developer and MFA verified.':'Sign in and verify MFA on the local admin site.';b.disabled=!x.authorized||x.finished;});b.onclick=async()=>{b.disabled=true;r.textContent='Installing…';try{r.textContent=JSON.stringify(await(await fetch('/install',{method:'POST',headers:{'Content-Type':'application/json','X-Earvins-Install':'1'},body:'{}'})).json(),null,2);}catch{r.textContent='Interrupted. Inspect the private journal before retrying.';}};</script>`);
  }
  const cookies=parseCookieHeader(req.headers.cookie||'');const deadline=AbortSignal.timeout(180000);
  const client=createServerClient(local.API_URL,local.ANON_KEY||local.PUBLISHABLE_KEY,{cookieOptions:{name:'earvins_staff_local',path:'/',httpOnly:true,secure:false,sameSite:'strict'},cookies:{getAll:()=>cookies,setAll:values=>{for(const c of values){const index=cookies.findIndex(x=>x.name===c.name);if(index>=0)cookies[index]=c;else cookies.push(c);pending.push(serializeCookieHeader(c.name,c.value,{...c.options,path:'/',httpOnly:true,secure:false,sameSite:'strict'}));}}},global:{fetch:(input,init)=>{const u=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);if(u.origin!==local.API_URL)throw Error('Nonlocal upstream');return fetch(input,{...init,redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(15000),...(init?.signal?[init.signal]:[])])});}}});
  const user=await client.auth.getUser(),aal=await client.auth.mfa.getAuthenticatorAssuranceLevel(),role=user.data.user?await client.from('user_roles').select('role,is_active').eq('user_id',user.data.user.id).eq('is_active',true).maybeSingle():null;
  const authorized=!user.error&&aal.data?.currentLevel==='aal2'&&role?.data?.role==='developer';
  if(req.method==='GET'&&req.url==='/status')return send(200,{authorized,finished,phase:journal.phase});
  if(req.method!=='POST'||req.url!=='/install')return send(404,{error:'NOT_FOUND'});
  if(req.headers.origin!==origin||req.headers['x-earvins-install']!=='1'||req.headers['content-type']!=='application/json')return send(403,{error:'REQUEST_REJECTED'});
  let body='';for await(const chunk of req){body+=chunk;if(body.length>512)return send(413,{error:'TOO_LARGE'});}if(body!=='{}')return send(400,{error:'INVALID_PAYLOAD'});
  if(!authorized)return send(403,{error:'DEVELOPER_MFA_REQUIRED'});if(running||finished)return send(409,{error:'INSPECT_JOURNAL'});running=true;
  const check=r=>{if(r.error)throw Object.assign(Error('Authorized operation rejected'),{code:r.error.code});return r.data;};
  journal.phase='sections';await save();
  for(const s of plan.sections){const old=check(await client.from('menu_sections').select('*').eq('id',s.id).maybeSingle());if(old)assert(old.name===s.name&&old.sort_order===s.sort_order&&old.is_active);else check(await client.rpc('manage_menu_section',{p_id:s.id,p_name:s.name,p_sort_order:s.sort_order,p_active:true,p_expected_updated_at:null}));journal.sections.push(s.id);await save();}
  journal.phase='atomic-product-import';await save();check(await client.rpc('apply_local_catalog_import',{p_sha256:plan.sha256}));journal.catalogCommitted=true;await save();
  // Before changing sections, the reviewed import must be safely repeatable.
  const retry=check(await client.rpc('apply_local_catalog_import',{p_sha256:plan.sha256}));assert(retry.idempotent===true);
  journal.phase='images';await save();
  for(const i of images){const path=`products/${i.id}/main.webp`;check(await client.storage.from('earvins-product-images').upload(path,i.data,{upsert:true,contentType:'image/webp',cacheControl:'0'}));const data=check(await client.storage.from('earvins-product-images').download(path));assert.equal(hash(Buffer.from(await data.arrayBuffer())),i.sha256);journal.images.push(i.id);await save();}
  journal.phase='section-mapping';await save();
  for(const m of plan.mapping){const p=check(await client.from('products').select('id,updated_at,menu_section_id').eq('id',m.id).single());const old=baselineMappings.find(x=>x.id===m.id);if(old&&!plan.sqlPlan.entries.some(e=>e.target.id===m.id))assert.equal(p.updated_at,old.updated_at,'Existing product changed since preparation');
   if(p.menu_section_id!==m.sectionId){const changed=check(await client.from('products').update({menu_section_id:m.sectionId}).eq('id',m.id).eq('updated_at',p.updated_at).select('id'));assert.equal(changed.length,1,'Section mapping conflict');}
   journal.mappings.push(m.id);await save();
  }
  journal.phase='complete';finished=true;await save();const result={completed:true,sections:16,mapped:112,created:23,restored:1,imagesVerified:24,newCandidatesUnavailable:true,pricesApproved:false,idempotentImportRetry:true};await writeFile(join(root,'docs','phase-5k-installation.json'),JSON.stringify(result,null,2)+'\n');return send(200,result);
 }catch(e){journal.phase='stopped-inspect-journal';await save().catch(()=>{});if(!res.headersSent)send(503,{error:'LOCAL_INSTALLATION_STOPPED',sqlState:/^[0-9A-Z]{5}$/.test(e.code||'')?e.code:null,catalogCommitted:journal.catalogCommitted,imagesVerified:journal.images.length,mapped:journal.mappings.length});else res.end();}
});
server.listen(3004,'127.0.0.1',()=>console.log('Temporary LOCAL Phase 5K installer http://127.0.0.1:3004 — existing Developer/MFA required.'));server.requestTimeout=200000;server.headersTimeout=10000;setTimeout(()=>server.close(),30*60*1000).unref();
