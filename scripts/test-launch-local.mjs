// ONLY a new network-disabled PostgreSQL fixture. No persistent local/hosted DB.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {randomUUID,randomBytes} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {productionFixture} from './production-fixture.mjs';
import {tableQrRoutes,launchCatalog} from './launch-catalog.mjs';
import {digest,validateRecoveryBundle,fixtureSequenceOwnerPlan,REQUIRED_RECOVERY_GROUPS} from './recovery-contract.mjs';
const root=new URL('../',import.meta.url),results=[],load=[];
const test=async(name,fn)=>{await fn();results.push({name,status:'PASS'});console.log('PASS '+name);};
const q=x=>"'"+String(x).replaceAll("'","''")+"'",hex=()=>randomBytes(32).toString('hex'),b=x=>`decode(${q(x)},'hex')`;
const actor=randomUUID(),category=randomUUID(),section=randomUUID(),product=randomUUID(),size=randomUUID(),sweet=randomUUID();
const f=await productionFixture();
const value=async(s,db)=>JSON.parse((await f.sql(s,db)).trim());
const claims=aal=>`set local request.jwt.claims='${JSON.stringify({sub:actor,role:'authenticated',aal})}';set local role authenticated;`;
const staff=s=>f.sql('begin;'+claims('aal2')+s+';commit;');
const guest=s=>f.sql('begin;set local role earvins_guest_server;'+s+';commit;');
const image=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
const items=JSON.stringify([{product_id:product,quantity:2,size_option_id:size,sweetness_option_id:sweet,note:'SYNTHETIC ONLY'}]);
let rows;
async function newGuest(){const token=hex(),ip=hex();await guest(`select private.create_guest_session(${b(token)},${b(ip)},false)`);return{token,ip};}
function order(g,key,qr,body=items){return `select row_to_json(o)from private.place_order(${b(g.token)},${q(qr)},${q(key)},${q(body)}::jsonb,${b(g.ip)},false)o`;}
try{
 await f.sql(`insert into auth.users(id)values(${q(actor)});insert into public.user_roles(user_id,role)values(${q(actor)},'developer');
  set request.jwt.claims='${JSON.stringify({sub:actor,role:'authenticated',aal:'aal2'})}';
  insert into public.categories(id,slug,name)values(${q(category)},'synthetic-coffee','Coffee');insert into public.menu_sections(id,name,sort_order)values(${q(section)},'SYNTHETIC ONLY',0);
  insert into public.products(id,slug,name,category_id,menu_section_id,base_price)values(${q(product)},'synthetic-drink','SYNTHETIC Drink',${q(category)},${q(section)},125);
  insert into public.product_sizes(id,product_id,label,price)values(${q(size)},${q(product)},'Synthetic size',150);
  insert into public.product_sweetness_options(id,product_id,label)values(${q(sweet)},${q(product)},'Synthetic sweetness');
  insert into public.product_images(product_id,storage_path)values(${q(product)},'products/${product}/main.webp');
  insert into storage.objects(bucket_id,name,metadata)values('earvins-product-images','products/${product}/main.webp','{"size":${image.length},"mimetype":"image/webp"}');
  insert into public.cafe_tables(table_number)select n from generate_series(1,8)n;`);
 await staff(`select public.approve_product_prices(id,price_revision,base_price,true,'Synthetic owner approval in disposable fixture')from public.products;
  select public.publish_product(id,updated_at,price_revision,'Synthetic publication in disposable fixture')from public.products;update public.products set is_available=true`);
 rows=await value('select json_agg(t order by table_number)from(select table_number,qr_identifier,is_active from public.cafe_tables)t;');
 await test('eight DB-generated distinct QR routes resolve to exact tables',async()=>{
  const routes=tableQrRoutes('https://fixture.invalid',rows);assert.equal(new Set(routes.map(r=>r.url)).size,8);
  for(const r of routes){const qr=new URL(r.url).searchParams.get('qr');assert.equal(await value(`begin;set local role earvins_guest_server;select to_json(table_number)from private.resolve_table_qr(${q(qr)});rollback;`),r.table);}
  assert.throws(()=>tableQrRoutes('https://fixture.invalid',rows.map((r,i)=>i?{...r,qr_identifier:rows[0].qr_identifier}:r)));
 });
 await test('synthetic published menu has authoritative options and price',async()=>{const x=JSON.parse((await guest('select private.read_customer_catalog()')).trim());assert.equal(x.products.length,1);assert.equal(x.products[0].sizes[0].price,150);});
 await test('5 and 20 independent PostgreSQL sessions persist exact table/total and unique queues',async()=>{
  for(const n of[5,20]){const gs=[];for(let i=0;i<n;i++)gs.push(await newGuest());const started=performance.now();
   const list=await Promise.all(gs.map(async(g,i)=>{const t=rows[i%8];const at=performance.now();const out=JSON.parse((await guest(order(g,randomUUID(),t.qr_identifier))).trim());assert.equal(out.table_number_snapshot,t.table_number);assert.equal(Number(out.total_amount),300);return{...out,ms:performance.now()-at};}));
   assert.equal(new Set(list.map(o=>o.id)).size,n);assert.equal(new Set(list.map(o=>o.business_date+':'+o.queue_number)).size,n);
   const times=list.map(x=>x.ms).sort((a,b)=>a-b);load.push({customers:n,totalMs:Math.round(performance.now()-started),p95Ms:Math.round(times[Math.ceil(n*.95)-1]),accepted:n,failed:0});
  }
 });
 const g=await newGuest(),key=randomUUID(),qr=rows[0].qr_identifier;let first;
 await test('duplicate submission and lost-response replay persist exactly one order',async()=>{const list=await Promise.all(Array.from({length:6},()=>guest(order(g,key,qr))));const orders=list.map(x=>JSON.parse(x.trim()));first=orders[0];assert.equal(new Set(orders.map(x=>x.id)).size,1);assert.equal(JSON.parse((await guest(order(g,key,qr))).trim()).id,first.id);});
 await test('forged price, table number, QR and foreign option are rejected without partial orders',async()=>{
  const before=await value('select to_json(count(*))from public.orders');
  for(const [token,body]of[[randomUUID(),items],[qr,JSON.stringify([{product_id:product,quantity:1,price:1}])],[qr,JSON.stringify([{product_id:product,quantity:1,size_option_id:randomUUID(),sweetness_option_id:sweet}])],[qr,JSON.stringify([{product_id:product,quantity:0}])]])await assert.rejects(guest(order(g,randomUUID(),token,body)),e=>e.sqlstate==='22023');
  await assert.rejects(guest(`select * from private.resolve_table_qr('5')`));assert.equal(await value('select to_json(count(*))from public.orders'),before);
 });
 await test('guest isolation, anonymous writes and AAL1 staff mutations denied',async()=>{
  const other=await newGuest();await assert.rejects(guest(`select private.read_guest_order(${b(other.token)},${q(first.id)})`),e=>e.sqlstate==='42501');
  await assert.rejects(f.sql(`begin;set local role anon;update public.orders set status='Completed';commit;`),e=>e.sqlstate==='42501');
  await assert.rejects(f.sql('begin;'+claims('aal1')+`select public.transition_order(${q(first.id)},'Pending Payment','Preparing');commit;`),e=>e.sqlstate==='42501');
 });
 await test('AAL2 Developer sees orders and transitions one through completion with audit',async()=>{
  assert.equal(await value('begin;'+claims('aal2')+`select to_json(count(*))from public.orders where id=${q(first.id)};rollback;`),1);
  for(const[from,to]of[['Pending Payment','Preparing'],['Preparing','Ready for Pickup'],['Ready for Pickup','Completed']])await staff(`select public.transition_order(${q(first.id)},${q(from)},${q(to)})`);
  assert.equal(await value(`select to_json(status)from public.orders where id=${q(first.id)}`),'Completed');assert.equal(await value(`select to_json(count(*))from public.order_status_history where order_id=${q(first.id)}`),4);
 });
 await test('admin price/availability edits take effect without redeploy and preserve order snapshots',async()=>{
  await staff(`update public.products set base_price=130 where id=${q(product)}`);
  assert.equal(await value(`begin;set local role earvins_guest_server;select to_json(jsonb_array_length(private.read_customer_catalog()->'products'));rollback;`),0);
  await staff(`select public.approve_product_prices(id,price_revision,base_price,true,'Synthetic changed-price approval')from public.products;update public.products set is_available=false`);
  assert.equal(await value(`begin;set local role earvins_guest_server;select to_json((private.read_customer_catalog()->'products'->0->>'soldOut')::boolean);rollback;`),true);
  await assert.rejects(guest(order(await newGuest(),randomUUID(),qr)),e=>e.sqlstate==='22023');
  await staff('update public.products set is_available=true');assert.equal(await value(`select to_json(total_amount)from public.orders where id=${q(first.id)}`),300);
 });
 await test('snapshot restore reproduces every synthetic relation, sequence, RLS policy and FK',async()=>{
  const names=await value("select json_agg(n.nspname||'.'||c.relname order by n.nspname,c.relname)from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private','auth','storage')and c.relkind='r'");
  const fingerprint=async(db)=>{const out={};for(const name of names){assert(/^(public|private|auth|storage)\.[a-z_]+$/.test(name));out[name]=await value(`select json_build_object('count',count(*),'hash',md5(coalesce(string_agg(to_jsonb(t)::text,'|'order by to_jsonb(t)::text),'')))from ${name} t`,db);}return out;};
  const policies="select json_agg(x order by x::text)from(select jsonb_build_object('schema',schemaname,'table',tablename,'policy',policyname,'cmd',cmd,'roles',roles,'qual',qual,'check',with_check)x from pg_policies where schemaname in('public','private','storage'))q";
  const acl=(x,kind,owner)=>`(select jsonb_agg(jsonb_build_array(grantor::regrole::text,grantee::regrole::text,privilege_type,is_grantable)order by grantor,grantee,privilege_type,is_grantable)from aclexplode(coalesce(${x},acldefault(${kind},${owner}))))`;
  const security=`select json_build_object('relations',(select json_agg(x order by x::text)from(select jsonb_build_object('schema',n.nspname,'name',c.relname,'rls',c.relrowsecurity,'acl',${acl('c.relacl',"case when c.relkind='S'then'S'::\"char\" else'r'::\"char\" end",'c.relowner')})x from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','S'))q),'functions',(select json_agg(x order by x::text)from(select jsonb_build_object('definition',pg_get_functiondef(p.oid),'acl',${acl('p.proacl',"'f'::\"char\"",'p.proowner')})x from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','private')and p.prokind='f')q))`;
  const baseline=await fingerprint(),p=await value(policies),sec=await value(security);const restore=await f.restore();assert.deepEqual(await fingerprint('recovery_fixture'),baseline);assert.deepEqual(await value(policies,'recovery_fixture'),p);
  let restoredSecurity=await value(security,'recovery_fixture');
  const ownerPlan=fixtureSequenceOwnerPlan(sec.relations,restoredSecurity.relations);
  assert.equal(ownerPlan.liveExecutionApproved,false);
  const tampered=structuredClone(restoredSecurity.relations);tampered.find(x=>x.name.endsWith('_seq')).acl.push(['postgres','authenticated','SELECT',false]);assert.throws(()=>fixtureSequenceOwnerPlan(sec.relations,tampered),/NONOWNER_ACL_DRIFT/);
  if(ownerPlan.statements.length){await f.sql('begin;'+ownerPlan.statements.join('\n')+'commit;','recovery_fixture');restoredSecurity=await value(security,'recovery_fixture');}
  assert.deepEqual(restoredSecurity,sec);load.push({rawRestoreOwnerAclDrift:ownerPlan.statements.length,fixtureNormalization:'exact missing sequence-owner privileges only',productionAclReplayApproved:false});
  assert.equal(await value("select to_json(count(*))from pg_constraint where contype='f'and not convalidated",'recovery_fixture'),0);
  const back=JSON.parse((await f.sql('begin;set local role earvins_guest_server;'+`select private.read_guest_order(${b(g.token)},${q(first.id)});rollback;`,'recovery_fixture')).trim());assert.equal(back.id,first.id);
  // New inserts after restore prove sequence positions and queue/idempotency state.
  const next=JSON.parse((await f.sql('begin;set local role earvins_guest_server;'+order(g,randomUUID(),qr)+';commit;','recovery_fixture')).trim());assert(next.queue_number>first.queue_number);
  const bytes=new Map([['application.dump',Buffer.from('SYNTHETIC ARCHIVE CONTRACT')],['images/main.webp',Buffer.from(image)]]),now=new Date().toISOString();
  const manifest={version:1,projectRef:'SYNTHETIC',checkoutEnabled:false,coverage:REQUIRED_RECOVERY_GROUPS,migrations:f.migrations,snapshot:{id:'synthetic-single-snapshot',startedAt:now,completedAt:now},database:{path:'application.dump',snapshotId:'synthetic-single-snapshot'},images:{snapshotId:'synthetic-single-snapshot',sourceChangesDuringCapture:0,entries:[{storagePath:`products/${product}/main.webp`,file:'images/main.webp'}]},authRecoveryReviewed:true,encryptedStorageVerified:true,independentCopyVerified:true,files:[...bytes].map(([path,x])=>({path,bytes:x.length,sha256:digest(x)}))};
  const opts={files:bytes,expectedProject:'SYNTHETIC',expectedMigrations:f.migrations,expectedImages:[{storagePath:`products/${product}/main.webp`,sha256:digest(image)}]};validateRecoveryBundle(manifest,opts);
  for(const mutate of[m=>m.files[0].sha256='0'.repeat(64),m=>m.images.entries=[],m=>m.coverage=m.coverage.slice(1),m=>m.independentCopyVerified=false,m=>m.images.sourceChangesDuringCapture=1,m=>m.files[0].path='../application.dump']){const bad=structuredClone(manifest);mutate(bad);assert.throws(()=>validateRecoveryBundle(bad,opts));}
  load.push({restore:'PASS_SYNTHETIC_POSTGRESQL17',...restore,relations:names.length,imageContract:'synthetic byte hash roundtrip only',managedAuthRecoveryProven:false});
 });
 await test('minimal approved subset keeps unapproved candidates deferred and all launch gates closed',async()=>{
  const source=await readFile(new URL('deployment/catalog-transfer/manifest.json',root));const m=JSON.parse(source),p=m.products[0];
  const approval={version:1,projectRef:m.projectRef,sourceManifestSha256:digest(source),products:[{id:p.product.id,ownerApproved:true,name:p.product.name,categoryId:p.product.category_id,sectionId:p.product.menu_section_id,imageSha256:p.image.sha256,description:p.product.description,available:true,basePrice:'125.00',optionsApproved:true,sizes:p.sizes.map(x=>({id:x.id,price:'150.00'})),sweetnessIds:p.sweetness.map(x=>x.id)}]};
  const plan=launchCatalog(source,approval);assert.equal(plan.selected.length,1);assert.equal(plan.deferredIds.length,111);assert.equal(plan.checkoutEnabled,false);assert.equal(plan.executionApproved,false);assert(plan.selected.every(x=>x.target.price_is_approved===false&&x.target.is_available===false));
  for(const mutate of[a=>a.products[0].ownerApproved=false,a=>a.products[0].basePrice='1',a=>a.products[0].imageSha256='0'.repeat(64),a=>a.sourceManifestSha256='0'.repeat(64),a=>a.products.push(a.products[0]),a=>a.products[0].optionsApproved=false]){const bad=structuredClone(approval);mutate(bad);assert.throws(()=>launchCatalog(source,bad));}
 });
}catch(e){console.error('FAIL_LOCAL_LAUNCH_FIXTURE',e.sqlstate||e.code||e.message,e.detail||'');process.exitCode=1;}
finally{await f.close();await mkdir(new URL('tmp/production-preparation-v01/',root),{recursive:true});await writeFile(new URL('tmp/production-preparation-v01/database-results.json',root),JSON.stringify({status:process.exitCode?'BLOCKED':'PASS_LOCAL_ONLY',results,load,postgresImage:f.image,hostedRequests:0,persistentDatabaseAccess:false,fixtureRemoved:true,checkoutEnabled:false,n402:'UNRESOLVED',r404:'BLOCKED'},null,2)+'\n');}
