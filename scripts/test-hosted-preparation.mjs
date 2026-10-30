// Targeted OFFLINE tests. No app .env, HTTP requests, accounts or persistent DB.
import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import ts from 'typescript';
import {disposablePostgres} from './disposable-postgres-fixture.mjs';
import {createRequire} from 'node:module';import vm from 'node:vm';
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {validateManifest,transferDrafts,cents,sha} from './hosted-draft-transfer.mjs';
const root=new URL('../',import.meta.url),read=p=>readFile(new URL(p,root),'utf8');
async function publication(error=null,image=true){
 const source=await read('src/lib/admin/publication.ts');
 const stub="class GuestError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}} const uuid=/^[0-9a-f-]{36}$/i; async function prepareDraftImage(b){if(b.length<12||b[0]!==82)throw Error();}";
 const js=ts.transpileModule(stub+source.replace(/^import .*;\r?\n/gm,''),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const {publishExistingDraft}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 const calls=[];const client={storage:{from:()=>({download:async()=>image?{data:new Blob(['RIFF0000WEBPvalid'],{type:'image/webp'}),error:null}:{data:null,error:{code:'404'}}})},rpc:async(name,body)=>{calls.push({name,body});return{data:{id:body.p_product_id,published:true},error};}};
 const body={id:'11111111-1111-4111-8111-111111111111',expectedUpdatedAt:'2026-10-22T00:00:00.000Z',expectedPriceRevision:1,reason:'Explicit reviewed publication',confirmPublication:true};
 return{run:(role='developer',b=body)=>publishExistingDraft(client,role,b),body,calls};
}
test('publication forwards exact version/revision, not approval or availability',async()=>{const f=await publication();await f.run();assert.equal(f.calls.length,1);assert.equal(f.calls[0].name,'publish_product');assert.equal(f.calls[0].body.p_expected_price_revision,1);assert.deepEqual(Object.keys(f.calls[0].body).sort(),['p_expected_price_revision','p_expected_updated_at','p_product_id','p_reason']);const result=await f.run('developer',{...f.body,id:'ABCDEFAB-CDEF-4ABC-8ABC-ABCDEFABCDEF'});assert.equal(result.id,'abcdefab-cdef-4abc-8abc-abcdefabcdef');});
test('Owner, missing confirmation, invalid revision and extra fields are denied before RPC',async()=>{for(const [role,patch]of[['cafe_admin',{}],['developer',{confirmPublication:false}],['developer',{expectedPriceRevision:-1}],['developer',{price_is_approved:true}],['developer',{expectedUpdatedAt:'bad'}]]){const f=await publication();await assert.rejects(f.run(role,{...f.body,...patch}));assert.equal(f.calls.length,0);}});
test('missing/invalid private image denies publication',async()=>{const f=await publication(null,false);await assert.rejects(f.run(),e=>e.status===422);assert.equal(f.calls.length,0);});
test('RPC remains authoritative for AAL2/revocation, stale state, approval and missing migration',async()=>{for(const [code,status]of[['42501',403],['40001',409],['22023',422],['PGRST202',409]]){const f=await publication({code});await assert.rejects(f.run(),e=>e.status===status);}});
test('shared route requires MFA before publication and preserves identity/CSRF checks',async()=>{const s=await read('src/lib/admin/server.ts');assert(s.indexOf("if(!verified)")<s.indexOf("if(action==='publish-product')"));for(const token of ["req.headers.get('origin')!==cfg.origin","req.headers.get('x-earvins-admin')!=='1'","auth.user.id!==preview!.config.developerId"])assert(s.includes(token));});
test('publication UI retains existing styling, explicit confirmation and disabled unapproved state',async()=>{const source=(await read('src/components/admin/publish-product.tsx')).replace(/^import \{adminRequest\}.*\r?\n/m,'const adminRequest=async()=>{};\n');const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;const require=createRequire(import.meta.url),fixtureModule={exports:{}};vm.runInNewContext(code,{require,module:fixtureModule,exports:fixtureModule.exports});const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');const html=renderToStaticMarkup(React.createElement(fixtureModule.exports.PublishProduct,{product:{id:'fixture',name:'Fixture',updated_at:'2026-10-22',price_revision:0,price_is_approved:false,price_is_test_placeholder:true,is_archived:false},onPublished:async()=>{},onClose:()=>{}}));for(const text of ['admin-editor','Publication reason','type="checkbox"','disabled=""','does not approve prices'])assert(html.includes(text));});
test('migration 014 source and wrapper are pinned, atomic, ledgered, and exclude login/catalog',async()=>{const m=JSON.parse(await read('deployment/approval-b/manifest.json')),w=await read('deployment/approval-b/014.proposed.sql'),s=await read(m.source);assert.equal(sha(s.replaceAll('\r\n','\n')),m.sourceSha256);assert.equal(sha(w),m.wrapperSha256);assert(w.includes("insert into supabase_migrations.schema_migrations"));assert(w.trimEnd().endsWith('commit;'));assert(!/create role|create user|insert into auth\.users/i.test(w));assert.equal(m.expectedTables,22);});
test('manifest preserves flags and prices, excludes archives, and pins every WebP',async()=>{const m=JSON.parse(await read('deployment/catalog-transfer/manifest.json'));validateManifest(m);for(const mutate of [x=>x.products[0].product.price_is_approved=true,x=>x.products[0].product.base_price='1.00',x=>x.products[0].product.price_is_test_placeholder=!x.products[0].source.placeholder,x=>x.products[0].image.storage_path='other.webp',x=>x.products[1].product.id=x.products[0].product.id]){const altered=structuredClone(m);mutate(altered);assert.throws(()=>validateManifest(altered));}assert.equal(cents('115.10'),11510);assert.throws(()=>cents('1.001'));});
test('INSERT-only transfer is repeatable; approved conflicts and changed image bytes stop',async()=>{
 const full=JSON.parse(await read('deployment/catalog-transfer/manifest.json'));
 // Use full reviewed record set; synthetic WebP fixture bytes replace only the
 // in-memory test descriptor, never real source/target images.
 const m=structuredClone(full),bytes=Buffer.from('RIFF0000WEBPfixture');for(const p of m.products){p.image.bytes=bytes.length;p.image.sha256=sha(bytes);}
 const store=new Map(),images=new Map();let inserts=0;
 const t={authorizeDeveloperMfa:async()=>{},get:async(table,id)=>store.get(table+id)||null,list:async(table,id)=>[...store.entries()].filter(([k,v])=>k.startsWith(table)&&v.product_id===id).map(([,v])=>v),insert:async(table,row)=>{inserts++;store.set(table+row.id,structuredClone(row));},sourceImage:async()=>bytes,image:async path=>images.get(path)||null,upload:async(path,b)=>images.set(path,b)};
 const first=await transferDrafts(m,t);assert.equal(first.approved,0);const count=inserts;await transferDrafts(m,t);assert.equal(inserts,count);
 const row=store.get('products'+m.products[0].product.id);row.price_is_approved=true;await assert.rejects(transferDrafts(m,t),/existing-record-conflict/);row.price_is_approved=false;
 await assert.rejects(transferDrafts(m,{...t,sourceImage:async()=>Buffer.from('changed')}),/source-image-changed/);
 await assert.rejects(transferDrafts(m,{...t,authorizeDeveloperMfa:async()=>{throw Error('denied');}}),/denied/);
});
test('authorization audit exception is exact, hashed, NULL-safe; all other checks retained',async()=>{const s=await read('src/lib/guest/database.ts');for(const token of ["n.nspname='public'","p.proname='rls_auto_enable'","p.pronargs=0","'pg_catalog.event_trigger'::regtype","pg_get_userbyid(p.proowner)='postgres'","p.prosecdef","p.proconfig=array['search_path=pg_catalog']","b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4","and not coalesce((","row.extra_roles || row.table_grants"])assert(s.includes(token));});
test('prepared transfer CLI refuses default execution without credentials or network',()=>{const r=spawnSync(process.execPath,[fileURLToPath(new URL('./hosted-draft-transfer.mjs',import.meta.url))],{encoding:'utf8',timeout:5000,windowsHide:true});assert.equal(r.status,1);assert.match(r.stderr,/BLOCKED/);});

test('isolated PostgreSQL 17 rehearses exact A+014 wrappers and rollback-only production security SQL',async()=>{
 const db=await disposablePostgres();
 try{
  await db.exec(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean not null default false,banned_until timestamptz,deleted_at timestamptz);
create function auth.uid()returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
create function auth.jwt()returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,metadata jsonb default '{}',unique(bucket_id,name));alter table storage.objects enable row level security;
grant usage on schema public,auth,storage to anon,authenticated;grant select,insert,update,delete on storage.objects to anon,authenticated;
create function storage.allow_any_operation(expected_operations text[])returns boolean language sql stable as $$select coalesce(current_setting('storage.operation',true),'')=any(expected_operations)$$;`);
  await db.exec(await read('deployment/approval-a/baseline-001-013.proposed.sql'));
  const wrapper=await read('deployment/approval-b/014.proposed.sql');
  await assert.rejects(db.exec(wrapper.replace(/commit;\s*$/,'select 1/0;commit;')));await db.exec('rollback;');
  assert.equal((await db.query("select to_regclass('private.product_publication_audit')is null as empty")).rows[0].empty,true);
  await db.exec(wrapper);assert.equal((await db.query('select count(*)::int n from supabase_migrations.schema_migrations')).rows[0].n,14);
  assert.deepEqual((await db.query("select has_column_privilege('anon','public.products','name','SELECT')safe,has_column_privilege('anon','public.products','catalog_review','SELECT')review,has_column_privilege('anon','public.products','price_approved_by','SELECT')actor,has_column_privilege('anon','public.products','price_approval_reason','SELECT')reason")).rows[0],{safe:true,review:false,actor:false,reason:false});
  assert.equal((await db.query("select polpermissive from pg_policy where polname='product_authenticated_staff_read'")).rows[0].polpermissive,false);
  await assert.rejects(db.exec(wrapper));await db.exec('rollback;');
  await db.exec(await read('deployment/provisioning/guest-login.proposed.sql'));
  const login=(await db.query("select rolcanlogin,rolsuper,rolcreaterole,rolcreatedb,rolbypassrls,rolinherit,rolconnlimit from pg_roles where rolname='earvins_guest_app'")).rows[0];assert.deepEqual(login,{rolcanlogin:true,rolsuper:false,rolcreaterole:false,rolcreatedb:false,rolbypassrls:false,rolinherit:false,rolconnlimit:8});
  const membership=(await db.query("select m.admin_option,m.inherit_option,m.set_option from pg_auth_members m where m.member='earvins_guest_app'::regrole")).rows;assert.deepEqual(membership,[{admin_option:false,inherit_option:false,set_option:true}]);
  const auditSource=await read('src/lib/guest/database.ts'),auditSql=auditSource.match(/db\.query\(`(select session_user[\s\S]*?)`,\[scoped\]\)/)[1];
  async function audit(){await db.exec('set session authorization earvins_guest_app;');try{return(await db.query(auditSql,['earvins_guest_server'])).rows[0];}finally{await db.exec('reset session authorization;');}}
  const firstAudit=await audit();assert.equal(firstAudit.table_grants,0);assert.equal(firstAudit.extra_roles,0);assert.equal(firstAudit.elevated,false);assert.equal(firstAudit.functions.length,5);
  await db.exec("create function public.unexpected_guest()returns int language sql as $$select 1$$;grant execute on function public.unexpected_guest()to earvins_guest_server;");assert.equal((await audit()).functions.length,6);await db.exec('drop function public.unexpected_guest();');
  // A same-name changed event trigger must NOT receive the pinned exception.
  await db.exec("create function public.rls_auto_enable()returns event_trigger language plpgsql security definer set search_path=pg_catalog as $$begin return;end$$;grant execute on function public.rls_auto_enable()to public;");assert((await audit()).functions.includes('public.rls_auto_enable'));await db.exec('drop function public.rls_auto_enable();');
  await db.exec(`insert into auth.users(id)values('6c000000-0000-4000-8000-000000000001');insert into public.user_roles(user_id,role)values('6c000000-0000-4000-8000-000000000001','developer');insert into public.categories(id,slug,name)values('6c000000-0000-4000-8000-000000000002','fixture','Fixture');`);
  await db.exec(`begin;insert into public.menu_sections(id,name,sort_order)values('6d000000-0000-4000-8000-000000000008','Flag fixture',5);set local request.jwt.claims='{"sub":"6c000000-0000-4000-8000-000000000001","aal":"aal2"}';set local role authenticated;insert into public.products(id,slug,category_id,menu_section_id,name,description,base_price,price_is_test_placeholder,is_available,catalog_publication_state)values('6d000000-0000-4000-8000-000000000009','flag-fixture','6c000000-0000-4000-8000-000000000002','6d000000-0000-4000-8000-000000000008','Flag fixture','',123.45,true,true,'published');`);
  assert.deepEqual((await db.query("select price_is_test_placeholder,price_is_approved,is_available,catalog_publication_state,base_price::text from public.products where slug='flag-fixture'")).rows[0],{price_is_test_placeholder:true,price_is_approved:false,is_available:false,catalog_publication_state:'draft',base_price:'123.45'});await db.exec('rollback;');
  const security=await read('supabase/tests/phase6d_production.sql');await db.exec(security.replace("update public.products set base_price=11 where slug='fixture-drink';",`set local request.jwt.claims='{}';set local role anon;
select pg_temp.ok((select count(id)=1 from public.products),'anonymous safe catalog columns remain readable');
select pg_temp.deny('select catalog_review from public.products','42501','anonymous review metadata denied');
select pg_temp.deny('select price_approval_reason from public.products','42501','anonymous approval metadata denied');reset role;
set local request.jwt.claims='{"sub":"6d000000-0000-4000-8000-000000000099","aal":"aal2"}';set local role authenticated;
select pg_temp.ok((select count(*)=0 from public.products),'ordinary authenticated account cannot read private product rows');reset role;
update public.products set base_price=11 where slug='fixture-drink';`));
  const flags=(await db.query('select count(*)::int n from public.products')).rows[0].n;assert.equal(flags,0,'rollback-only fixture must leave no catalog');
 }finally{await db.close();}
});
