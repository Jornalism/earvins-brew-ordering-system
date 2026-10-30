// LOCAL-only operator utility. No .env reads, remote target argument or signed URLs.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {ROOT,DB,guardLocal,adminSql,run,q,assert,audit} from './local-guest-db-tools.mjs';
import {same,assertCatalogConflicts} from './catalog-initialization-rules.mjs';
const BASE='http://127.0.0.1:54321',BUCKET='earvins-product-images';
const args=process.argv.slice(2),apply=args.includes('--apply');
assert(args.every(a=>a==='--apply'||a==='--plan'||/^--tables=\d+$/.test(a)),'Unknown argument');
const count=Number(args.find(a=>a.startsWith('--tables='))?.split('=')[1]||8);
assert(Number.isInteger(count)&&count>0&&count<=9999,'Invalid table count');
const digest=b=>createHash('sha256').update(b).digest('hex');
const manifestBytes=await readFile(new URL('docs/local-test-catalog.json',ROOT));
const manifestDigest=digest(manifestBytes),m=JSON.parse(manifestBytes);
assert(m.phase==='4B.5'&&m.previewOnly&&!m.productionCheckoutAllowed&&m.products.length===108,'Unexpected manifest');
await guardLocal();await audit();
assert(await adminSql("select count(*) from supabase_migrations.schema_migrations where version='20261016000600';")==='1','Price gate migration required');
const migrationDigest=digest(await readFile(new URL('supabase/migrations/20261016000600_product_price_approval.sql',ROOT)));
const json=async sql=>JSON.parse(await adminSql(sql));
const productRows=m.products.map(p=>({id:p.id,slug:p.slug,name:p.name,category_id:p.categoryId,description:'',base_price:1,is_available:false,is_archived:false,price_is_test_placeholder:true,
  catalog_review:{phase:'4B.6',localOnly:true,manifestSha256:manifestDigest,identityReview:p.identityReview,reviewReasons:p.reviewReasons,sourceReviewIds:p.images.map(i=>i.reviewId),primaryReviewId:p.primaryImage,webpSha256:p.images.find(i=>i.reviewId===p.primaryImage).webpSha256}}));
const categoryRows=m.categories.map(c=>({id:c.id,slug:c.slug,name:c.name,sort_order:c.sortOrder,is_active:true}));
const existing=await json(`select jsonb_build_object('categories',(select coalesce(jsonb_agg(to_jsonb(c)),'[]') from public.categories c),
  'products',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from public.products p),
  'tables',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.cafe_tables t where table_number between 1 and ${count}),
  'images',(select coalesce(jsonb_agg(to_jsonb(i)),'[]') from public.product_images i),
  'bucket',(select to_jsonb(b) from storage.buckets b where id=${q(BUCKET)}));`);
assert(existing.bucket&&!existing.bucket.public&&existing.bucket.file_size_limit===1048576&&same(existing.bucket.allowed_mime_types,['image/webp']),'Unexpected bucket policy');
assert(new Set(productRows.map(p=>p.id)).size===108&&new Set(productRows.map(p=>p.slug)).size===108,'Duplicate product');
assert(m.sourceAssignments.length===118&&m.sourceAssignments.filter(s=>!s.productId).length===1&&m.summary.identityReviewEntries===42,'Incomplete source accounting');
for(const s of m.sourceAssignments)assert(digest(await readFile(s.path))===s.sha256,'Source image changed');
for(const image of Object.values(m.preservedWebps)){const bytes=await readFile(image.path);assert(digest(bytes)===image.sha256&&bytes.length<=1048576,'WebP changed');}
assertCatalogConflicts(existing,categoryRows,productRows);
for(const p of m.products){const row=existing.images.find(i=>i.product_id===p.id);assert(!row||row.storage_path===`products/${p.id}/main.webp`,'Conflicting image slot');}
const plan={localTarget:DB,manifestSha256:manifestDigest,migrationSha256:migrationDigest,mode:apply?'apply':'plan',
  categoriesToInsert:categoryRows.filter(r=>!existing.categories.some(e=>e.id===r.id)).length,
  productsToInsert:productRows.filter(r=>!existing.products.some(e=>e.id===r.id)).length,
  tablesToInsert:count-existing.tables.length,tableNumbers:Array.from({length:count},(_,i)=>i+1),
  imageSlotsToInsert:productRows.filter(r=>!existing.images.some(e=>e.product_id===r.id)).length,
  primaryImagesToVerify:108,existingTablesPreserved:existing.tables.length,reviewEntries:42,unresolvedImages:1,
  testBasePrice:1,approvedPrices:0,availableProducts:0};
console.log(JSON.stringify(plan));
if(!apply){await writeFile(new URL('docs/local-catalog-initialization-plan.json',ROOT),JSON.stringify(plan,null,2)+'\n');process.exit(0);}
const readiness=JSON.parse(await readFile(new URL('docs/local-catalog-initialization-readiness.json',ROOT),'utf8'));
assert(readiness.securityPassed&&readiness.manifestSha256===manifestDigest&&readiness.migrationSha256===migrationDigest,'Matching passed security checks required');
assert(readiness.reviewedPlan.tables===count,'Table-count change requires an updated approved plan');
// Exact matching partial work is resumable; conflicts have already failed above.
// Auth admin access is used solely to bootstrap/disable a disposable LOCAL operator
// identity. Every catalog/table write and Storage request uses its real AAL2 JWT.
const statusText=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(statusText.slice(statusText.indexOf('{')));
assert(status.API_URL===BASE,'Nonlocal API rejected');
const anonKey=status.ANON_KEY||status.PUBLISHABLE_KEY,serviceKey=status.SERVICE_ROLE_KEY||status.SECRET_KEY;
assert(anonKey&&serviceKey,'Missing local Auth administration');
const client=key=>createClient(BASE,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const service=client(serviceKey),developer=client(anonKey);
function ok(r){if(r.error)throw Object.assign(new Error('Local authenticated API operation failed'),{code:r.error.code||r.error.statusCode});return r.data;}
function totp(secret){const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';for(const c of secret.toUpperCase().replaceAll('=',''))bits+=abc.indexOf(c).toString(2).padStart(5,'0');const key=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const d=createHmac('sha1',key).update(counter).digest(),off=d.at(-1)&15;return((d.readUInt32BE(off)&0x7fffffff)%1000000).toString().padStart(6,'0');}
let actor,operatorToken;const result={categoriesInserted:0,productsInserted:0,tablesInserted:0,imageSlotsInserted:0,imagesUploaded:0,identicalImagesSkipped:0,operatorRemoved:false,operatorRetainedForStorageOwnership:false,operatorRoleRevoked:false,operatorBanned:false,operatorSessionsRevoked:false,revokedUploadDenied:false};
try{
  const email=`catalog-local-${randomUUID()}@example.test`,password=randomBytes(32).toString('base64url');
  actor=ok(await service.auth.admin.createUser({email,password,email_confirm:true})).user.id;
  await adminSql(`insert into public.user_roles(user_id,role) values(${q(actor)},'developer');`);
  ok(await developer.auth.signInWithPassword({email,password}));
  const factor=ok(await developer.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable local catalog initialization'}));
  const challenge=ok(await developer.auth.mfa.challenge({factorId:factor.id}));
  const verified=ok(await developer.auth.mfa.verify({factorId:factor.id,challengeId:challenge.id,code:totp(factor.totp.secret)}));
  assert(JSON.parse(Buffer.from(verified.access_token.split('.')[1],'base64url')).aal==='aal2','Verified MFA required');
  operatorToken=verified.access_token;
  // Read and hash any existing objects BEFORE the first catalog write. Conflicts
  // fail closed; no upload/upsert can silently replace a different image.
  const objects=await json(`select coalesce(jsonb_agg(name),'[]') from storage.objects where bucket_id=${q(BUCKET)};`),already=new Set();
  for(const p of m.products){const path=`products/${p.id}/main.webp`;if(objects.includes(path)){const blob=ok(await developer.storage.from(BUCKET).download(path));assert(digest(Buffer.from(await blob.arrayBuffer()))===p.images.find(i=>i.reviewId===p.primaryImage).webpSha256,'Conflicting existing image; initialization stopped');already.add(path);}}
  for(const row of categoryRows)if(!existing.categories.some(e=>e.id===row.id)){ok(await developer.from('categories').insert(row));result.categoriesInserted++;}
  for(const row of productRows)if(!existing.products.some(e=>e.id===row.id)){ok(await developer.from('products').insert(row));result.productsInserted++;}
  for(let n=1;n<=count;n++)if(!existing.tables.some(t=>t.table_number===n)){ok(await developer.from('cafe_tables').insert({table_number:n,is_active:true}));result.tablesInserted++;}
  for(const p of m.products){
    const path=`products/${p.id}/main.webp`;
    if(!existing.images.some(i=>i.product_id===p.id)){ok(await developer.from('product_images').insert({product_id:p.id,storage_path:path,alt_text:p.name}));result.imageSlotsInserted++;}
    if(already.has(path)){result.identicalImagesSkipped++;continue;}
    const bytes=await readFile(p.images.find(i=>i.reviewId===p.primaryImage).webpPath);
    ok(await developer.storage.from(BUCKET).upload(path,bytes,{contentType:'image/webp',upsert:false}));result.imagesUploaded++;
    const blob=ok(await developer.storage.from(BUCKET).download(path));assert(digest(Buffer.from(await blob.arrayBuffer()))===digest(bytes),'Uploaded bytes mismatch');
  }
}catch(e){console.log(`STOP local initialization (${e.code||'validation'}); no automatic deletion/reset; review partial counts and retry plan`);process.exitCode=1;}
finally{
  try{
  if(actor){
    await adminSql(`delete from public.user_roles where user_id=${q(actor)};`);
    result.operatorRoleRevoked=await adminSql(`select count(*) from public.user_roles where user_id=${q(actor)};`)==='0';
    ok(await developer.auth.signOut());
    result.operatorSessionsRevoked=await adminSql(`select count(*) from auth.sessions where user_id=${q(actor)};`)==='0';
    assert(result.operatorSessionsRevoked,'Operator refresh sessions remain');
    const owned=Number(await adminSql(`select count(*) from storage.objects o where to_jsonb(o)->>'owner_id'=${q(actor)} or to_jsonb(o)->>'owner'=${q(actor)};`));
    if(owned){
      // Supabase forbids deleting an Auth owner while retaining its objects.
      // Keep the inert ownership record, not a usable developer account.
      ok(await service.auth.admin.updateUserById(actor,{ban_duration:'876000h'}));
      result.operatorBanned=await adminSql(`select count(*) from auth.users where id=${q(actor)} and banned_until>clock_timestamp();`)==='1';
      result.operatorRetainedForStorageOwnership=true;
      if(operatorToken){const p=m.products[0],bytes=await readFile(p.images.find(i=>i.reviewId===p.primaryImage).webpPath);
        const response=await fetch(`${BASE}/storage/v1/object/${BUCKET}/products/${p.id}/main.webp`,{method:'PUT',headers:{apikey:anonKey,Authorization:`Bearer ${operatorToken}`,'Content-Type':'image/webp'},body:bytes,signal:AbortSignal.timeout(20000)});
        assert(!response.ok,'Revoked initializer unexpectedly retained upload access');result.revokedUploadDenied=true;
      }
    }else{ok(await service.auth.admin.deleteUser(actor));result.operatorRemoved=await adminSql(`select count(*) from auth.users where id=${q(actor)};`)==='0';}
  }
  }catch{process.exitCode=1;result.cleanupFailed=true;console.log('STOP operator cleanup requires review; no catalog objects automatically deleted');}
  const file=new URL('docs/local-catalog-initialization-result.json',ROOT);
  let previous;try{previous=JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const current={manifestSha256:manifestDigest,...result,success:!process.exitCode};
  const runs=previous?[...(previous.runs||[previous]),current]:[current];
  await writeFile(file,JSON.stringify({...current,runs},null,2)+'\n');
  console.log(JSON.stringify(result));
}
