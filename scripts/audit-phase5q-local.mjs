// Read-only LOCAL audit. Does not load hosted configuration or print credentials.
import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import {guardLocal,adminSql,run,ROOT} from './local-guest-db-tools.mjs';
await guardLocal();
const ids=['be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001','f49106e3-72b7-50bd-b7a0-92d6499a8c45','e887c173-01c8-5d37-8ee8-83770c8fec24'];
const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(raw.slice(raw.indexOf('{')));assert.equal(status.API_URL,'http://127.0.0.1:54321');
const key=status.ANON_KEY||status.PUBLISHABLE_KEY,headers={apikey:key,Authorization:'Bearer '+key};
const findings=[];
for(const table of ['products','product_sizes','product_sweetness_options','product_images']){
 const r=await fetch(status.API_URL+'/rest/v1/'+table+'?'+(table==='products'?'id':'product_id')+'=in.('+ids.join(',')+')&select=*',{headers,signal:AbortSignal.timeout(5000)});
 findings.push({resource:table,status:r.status,visibleRows:r.ok?(await r.json()).length:null});
}
const embedded=await fetch(status.API_URL+'/rest/v1/products?id=in.('+ids.join(',')+')&select=id,product_sizes(*),product_sweetness_options(*),product_images(*)',{headers,signal:AbortSignal.timeout(5000)});
findings.push({resource:'held-rest-embedding',status:embedded.status,visibleProducts:embedded.ok?(await embedded.json()).length:null});
const archivedId=await adminSql("select id from public.products where is_archived and catalog_publication_state='published'order by id limit 1;");
assert(archivedId);
for(const table of ['products','product_sizes','product_sweetness_options','product_images']){
 const r=await fetch(status.API_URL+'/rest/v1/'+table+'?'+(table==='products'?'id':'product_id')+'=eq.'+archivedId+'&select=*',{headers,signal:AbortSignal.timeout(5000)});
 const count=r.ok?(await r.json()).length:null;assert.equal(r.status,200);assert.equal(count,0);findings.push({resource:'archived-'+table,status:r.status,visibleRows:count});
}
const archivedImage=await fetch(status.API_URL+'/storage/v1/object/authenticated/earvins-product-images/products/'+archivedId+'/main.webp',{headers,signal:AbortSignal.timeout(5000)});
assert(!archivedImage.ok);findings.push({resource:'archived-storage-image',status:archivedImage.status,readable:false});await archivedImage.body?.cancel();
const privateRpc=await fetch(status.API_URL+'/rest/v1/rpc/image_readable',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_name:'products/'+ids[0]+'/main.webp'}),signal:AbortSignal.timeout(5000)});
assert.equal(privateRpc.status,404);findings.push({resource:'private-image-helper-not-public-rpc',status:privateRpc.status});await privateRpc.body?.cancel();
for(const id of ids){
 const r=await fetch(status.API_URL+'/storage/v1/object/authenticated/earvins-product-images/products/'+id+'/main.webp',{headers,signal:AbortSignal.timeout(5000)});
 findings.push({resource:'held-storage-image',status:r.status,readable:r.ok});await r.body?.cancel();
 const page=await fetch('http://127.0.0.1:3002/api/catalog-image/'+id,{signal:AbortSignal.timeout(5000)});
 findings.push({resource:'held-customer-image-api',status:page.status});await page.body?.cancel();
}
const inventory=JSON.parse(await adminSql(`select jsonb_build_object(
 'products',(select count(*)from public.products),'images',(select count(*)from public.product_images),
 'orders',(select count(*)from public.orders),'tables',(select count(*)from public.cafe_tables),
 'migrations',(select count(*)from supabase_migrations.schema_migrations),
 'heldFacts',(select jsonb_agg(jsonb_build_object('id',id,'archived',is_archived,'available',is_available,'publication',catalog_publication_state))from public.products where id in(${ids.map(x=>"'"+x+"'").join(',')})),
 'views',(select coalesce(jsonb_agg(jsonb_build_object('schema',schemaname,'name',viewname)),'[]')from pg_views where schemaname in('public','graphql_public')),
 'policies',(select jsonb_agg(jsonb_build_object('table',tablename,'policy',policyname,'command',cmd,'using',qual))from pg_policies where schemaname='public' and tablename in('products','product_sizes','product_sweetness_options','product_images','categories','menu_sections')),
 'publicRpcs',(select jsonb_agg(jsonb_build_object('name',p.proname,'securityDefiner',p.prosecdef,'anonymousExecute',has_function_privilege('anon',p.oid,'EXECUTE')))from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f')
 );`));
const ports=JSON.parse(await run('docker',['inspect','supabase_db_Earvins-Brew-Website','--format','{{json .HostConfig.PortBindings}}']));
const mounts=JSON.parse(await run('docker',['inspect','supabase_db_Earvins-Brew-Website','--format','{{json .Mounts}}'])).map(m=>({type:m.Type,name:m.Name,destination:m.Destination}));
const app=await fetch('http://127.0.0.1:3002/api/catalog');assert.equal(app.status,200);const catalog=await app.json();
const tableNames=['public.products','public.product_sizes','public.product_sweetness_options','public.product_images','public.categories','public.menu_sections','public.orders','public.order_items','public.order_item_customizations','public.order_status_history','public.order_refunds','public.daily_queue_counters','public.cafe_tables','public.user_roles','auth.users','auth.mfa_factors','local_ordering.products','private.product_creation_requests','private.product_creation_events'];
const hashes=JSON.parse(await adminSql('select jsonb_object_agg(n,v)from('+tableNames.map(t=>{
 const value='to_jsonb(x)'+(t==='auth.users'?"-array['updated_at','last_sign_in_at']":t==='auth.mfa_factors'?"-array['updated_at','last_challenged_at']":'');
 return `select '${t}'n,md5(coalesce(string_agg((${value})::text,E'\\n'order by (${value})::text collate "C"),''))v from ${t} x`;
}).join(' union all ')+')t;'));
const baseline=new URL('tmp/phase5q-before.json',ROOT);
if(process.argv.includes('--before'))await writeFile(baseline,JSON.stringify(hashes));
else assert.deepEqual(hashes,JSON.parse(await readFile(baseline,'utf8')),'Protected current records changed');
const report={localOnly:true,readOnly:true,inventory,findings,ports,mounts,customerCatalogEntries:catalog.products.length,heldCustomerEntries:catalog.products.filter(p=>ids.includes(p.id)).length,protectedTables:tableNames.length,preservationVerified:!process.argv.includes('--before')};
await writeFile(new URL('docs/phase-5q-local-audit.json',ROOT),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({counts:{products:inventory.products,images:inventory.images,orders:inventory.orders,tables:inventory.tables,migrations:inventory.migrations},findings,ports,protectedTables:tableNames.length,preservationVerified:report.preservationVerified}));
