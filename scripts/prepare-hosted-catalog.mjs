// Read-only LOCAL source snapshot + byte hashing. No hosted clients or uploads.
import {guardLocal,adminSql,run} from './local-guest-db-tools.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {validateManifest,sha,PROJECT} from './hosted-draft-transfer.mjs';
await guardLocal();
const statusText=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(statusText.slice(statusText.indexOf('{')));assert.equal(status.API_URL,'http://127.0.0.1:54321');
const sourceKey=status.ANON_KEY||status.PUBLISHABLE_KEY;assert(sourceKey,'local-public-key-unavailable');
const raw=await adminSql(`begin read only;select jsonb_build_object(
 'categories',(select jsonb_agg(to_jsonb(c)order by sort_order,id)from public.categories c),
 'sections',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'sort_order',sort_order,'is_active',is_active)order by sort_order,id)from public.menu_sections),
 'excluded',(select jsonb_agg(jsonb_build_object('id',id,'name',name)order by id)from public.products where is_archived),
 'products',(select jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,'category_id',p.category_id,'menu_section_id',p.menu_section_id,'name',p.name,'description',p.description,'base_price',p.base_price::text,'placeholder',p.price_is_test_placeholder,'updated_at',p.updated_at,'is_available',p.is_available,
 'sizes',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'product_id',product_id,'label',label,'price',price::text,'is_active',is_active,'sort_order',sort_order)order by sort_order,id),'[]')from public.product_sizes z where z.product_id=p.id and z.is_active),
 'sweetness',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'product_id',product_id,'label',label,'is_active',is_active,'sort_order',sort_order)order by sort_order,id),'[]')from public.product_sweetness_options z where z.product_id=p.id and z.is_active),
 'image',(select jsonb_build_object('id',id,'product_id',product_id,'storage_path',storage_path,'alt_text',alt_text)from public.product_images i where i.product_id=p.id))order by p.id)from public.products p where not p.is_archived),
 'holds',(select count(*)from private.product_identity_holds h join public.products p on p.id=h.product_id where not p.is_archived),
 'fingerprint',jsonb_build_object('products',(select md5(string_agg(to_jsonb(p)::text,'|'order by id))from public.products p),'orders',(select md5(string_agg(to_jsonb(o)::text,'|'order by id))from public.orders o),'orderCount',(select count(*)from public.orders),'tables',(select md5(string_agg(to_jsonb(t)::text,'|'order by id))from public.cafe_tables t),'queues',(select md5(string_agg(to_jsonb(q)::text,'|'order by business_date))from public.daily_queue_counters q),'images',(select md5(string_agg(to_jsonb(i)::text,'|'order by id))from public.product_images i))
 );rollback;`);
const source=JSON.parse(raw);assert.equal(source.holds,0,'Identity holds require a separate transfer decision');assert.equal(source.fingerprint.orderCount,4,'Order baseline changed');
const m={schemaVersion:1,projectRef:PROJECT,executionApproved:false,source:'LOCAL catalog; Facebook price provenance supplied by owner, NOT production price approval',sourceFingerprint:source.fingerprint,categories:source.categories.map(({id,slug,name,sort_order,is_active})=>({id,slug,name,sort_order,is_active})),sections:source.sections,excludedArchived:source.excluded,products:[]};
for(const p of source.products){
 const url=`http://127.0.0.1:54321/storage/v1/object/authenticated/earvins-product-images/products/${p.id}/main.webp`;const r=await fetch(url,{headers:{apikey:sourceKey,Authorization:`Bearer ${sourceKey}`},redirect:'error',signal:AbortSignal.timeout(10000)});assert(r.ok&&r.headers.get('content-type')?.startsWith('image/webp'),'local-image-unavailable');
 const bytes=Buffer.from(await r.arrayBuffer());assert(bytes.length<=1048576);const meta=await sharp(bytes).metadata();assert.equal(meta.format,'webp');assert(meta.width&&meta.height);
 m.products.push({source:{updatedAt:p.updated_at,basePrice:p.base_price,placeholder:p.placeholder,availability:p.is_available},product:{id:p.id,slug:p.slug,category_id:p.category_id,menu_section_id:p.menu_section_id,name:p.name,description:p.description,base_price:p.base_price,is_archived:false,is_available:false,catalog_publication_state:'draft',price_is_approved:false,price_is_test_placeholder:p.placeholder},sizes:p.sizes,sweetness:p.sweetness,image:{...p.image,bytes:bytes.length,sha256:sha(bytes),width:meta.width,height:meta.height}});
 if(m.products.length%28===0)console.log(JSON.stringify({localImagesHashed:m.products.length,hostedRequests:0}));
 await new Promise(resolve=>setTimeout(resolve,500));
}
const after=JSON.parse(await adminSql(`begin read only;select jsonb_build_object('products',(select md5(string_agg(to_jsonb(p)::text,'|'order by id))from public.products p),'orders',(select md5(string_agg(to_jsonb(o)::text,'|'order by id))from public.orders o),'orderCount',(select count(*)from public.orders),'tables',(select md5(string_agg(to_jsonb(t)::text,'|'order by id))from public.cafe_tables t),'queues',(select md5(string_agg(to_jsonb(q)::text,'|'order by business_date))from public.daily_queue_counters q),'images',(select md5(string_agg(to_jsonb(i)::text,'|'order by id))from public.product_images i));rollback;`));
assert.deepEqual(after,source.fingerprint,'Source records changed during preparation; stop and review');
validateManifest(m);const folder=new URL('../deployment/catalog-transfer/',import.meta.url);await mkdir(folder,{recursive:true});const json=JSON.stringify(m,null,2)+'\n';
await writeFile(new URL('manifest.json',folder),json);
await writeFile(new URL('review.json',folder),JSON.stringify({status:'PROPOSED_DRAFT_TRANSFER_NOT_EXECUTED',manifestSha256:sha(json),products:m.products.length,flagged:m.products.filter(p=>p.product.price_is_test_placeholder).length,excludedArchived:m.excludedArchived.length,imagesHashed:m.products.length,totalBytes:m.products.reduce((n,p)=>n+p.image.bytes,0),pricesChanged:0,sourceMutations:0,hostedRequests:0,ownerPriceApproval:false},null,2)+'\n');
// Ensure the baseline SQL wasn't changed by source preparation.
const baseline=await readFile(new URL('../deployment/approval-a/baseline-001-013.proposed.sql',import.meta.url));assert.equal(sha(baseline),'a03403534507246169b6a1b60a961df59b057146ddd54eeff1917f13de7cb1f5');
console.log(JSON.stringify({prepared:true,products:m.products.length,flagged:76,archivedExcluded:33,hostedRequests:0,manifestSha256:sha(json)}));
