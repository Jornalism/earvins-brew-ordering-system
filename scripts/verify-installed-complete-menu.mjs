// Read-only installed-state and image-delivery verification. LOCAL targets only.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,q} from './local-guest-db-tools.mjs';
await guardLocal();
const root=new URL('../',import.meta.url),load=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const plan=await load('docs/phase-5j-installation-plan.json');
const receipt=await load('docs/phase-5j-actual-installation.json');
assert(receipt.catalogCommitted&&receipt.imagesVerified===88&&receipt.idempotentRetry);
const pointer=await load('tmp/complete-menu-backup-current.json');
const baseline=JSON.parse(await readFile(join(pointer.backupFolder,'fingerprints.json'),'utf8'));
const protectedTables=['public.orders','public.order_items','public.order_item_customizations','public.order_status_history','public.order_refunds','public.daily_queue_counters','public.cafe_tables','public.user_roles','public.categories','auth.users','auth.mfa_factors'];
for(const t of protectedTables){
 const current=JSON.parse(await adminSql(`select jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(row_to_json(x)::text,E'\\n'order by row_to_json(x)::text collate "C"),'')))from ${t} x;`));
 assert.deepEqual(current,baseline[t],`Protected table changed: ${t}`);
}
const counts=JSON.parse(await adminSql(`select jsonb_build_object('products',(select count(*)from public.products),'archived',(select count(*)from public.products where is_archived),'images',(select count(*)from public.product_images),'objects',(select count(*)from storage.objects where bucket_id='earvins-product-images'),'orphanedObjects',(select count(*)from storage.objects o where o.bucket_id='earvins-product-images'and not exists(select 1 from public.product_images i where i.storage_path=o.name)),'orders',(select count(*)from public.orders),'tables',(select count(*)from public.cafe_tables));`));
assert.deepEqual(counts,{products:120,archived:28,images:120,objects:120,orphanedObjects:0,orders:3,tables:8});
const origin='http://127.0.0.1:3002';
const first=await fetch(origin+'/api/catalog',{signal:AbortSignal.timeout(15000)});assert.equal(first.status,200);
const payload=await first.json(),products=payload.products;assert.equal(products.length,88);
const byId=new Map(products.map(p=>[p.id,p]));assert.equal(byId.size,88);
const categories={},images=[];
for(const entry of plan.sqlPlan.entries){
 const t=entry.target,p=byId.get(t.id);
 if(!['update','create'].includes(entry.action)){assert(!p);continue;}
 assert(p);assert.equal(p.name,t.details.name);assert.equal(p.price,Number(t.details.base_price));assert.equal(p.soldOut,!t.details.is_available);
 assert.deepEqual(p.sizes.map(s=>({id:s.id,label:s.label,price:s.price})).sort((a,b)=>a.id.localeCompare(b.id)),t.sizes.filter(s=>s.is_active).map(s=>({id:s.id,label:s.label,price:Number(s.price)})).sort((a,b)=>a.id.localeCompare(b.id)));
 assert.deepEqual(p.sweetnessOptions.map(s=>s.id).sort(),t.sweetness.filter(s=>s.is_active).map(s=>s.id).sort());
 categories[p.category]=(categories[p.category]||0)+1;
 const expected=plan.images.find(i=>i.id===p.id);
 const r=await fetch(origin+p.image,{signal:AbortSignal.timeout(15000)});assert.equal(r.status,200);
 const bytes=Buffer.from(await r.arrayBuffer());assert.equal(createHash('sha256').update(bytes).digest('hex'),expected.sha256);
 assert.match(r.headers.get('cache-control'),/private/);assert.match(r.headers.get('cdn-cache-control'),/no-store/);
 const etag=r.headers.get('etag');assert(etag);
 if(images.length<3){
  const conditional=await fetch(origin+p.image,{headers:{'If-None-Match':etag},signal:AbortSignal.timeout(15000)});assert.equal(conditional.status,304);
  const stale=await fetch(origin+p.image,{headers:{'If-None-Match':'"obsolete-image-version"'},signal:AbortSignal.timeout(15000)});assert.equal(stale.status,200);await stale.arrayBuffer();
 }
 images.push({id:p.id,verified:true,bytes:bytes.length});
}
const catalogConditional=await fetch(origin+'/api/catalog',{headers:{'If-None-Match':first.headers.get('etag')},signal:AbortSignal.timeout(15000)});assert.equal(catalogConditional.status,304);
const newSizes=plan.sqlPlan.entries.filter(e=>e.action==='update').flatMap(e=>e.target.sizes.filter(s=>!e.before.sizes.some(o=>o.id===s.id)));
assert.equal(newSizes.length,26);
assert.equal(await adminSql(`select count(*)from public.product_sizes where id in(${newSizes.map(s=>q(s.id)+'::uuid').join(',')});`),'26');
assert.equal(await adminSql(`select count(*)from public.products where id in(${[...byId.keys()].map(id=>q(id)+'::uuid').join(',')})and price_is_approved;`),'0');
const result={success:true,counts,publishedProducts:88,available:products.filter(p=>!p.soldOut).length,reviewHolds:products.filter(p=>p.soldOut).length,categories,newExistingProductSizes:26,verifiedImages:images.length,imageBytes:images.reduce((n,i)=>n+i.bytes,0),privateImageCaching:true,imageConditional304Checks:3,staleValidator200Checks:3,catalogConditionalStatus:304,protectedTablesCompared:protectedTables.length,allProtectedFingerprintsMatch:true,productionPricesApproved:0};
await writeFile(new URL('docs/phase-5j-installed-verification.json',root),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
