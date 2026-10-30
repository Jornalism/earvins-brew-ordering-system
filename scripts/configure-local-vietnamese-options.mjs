// Explicit LOCAL catalog action using the existing authenticated/MFA staff RLS.
// Historical one-product helper. For the current ALL-drinks decision use
// configure-local-drink-options.mjs; do not infer other drinks are unconfigured.
// Auth-admin/operator access bootstraps and removes ONLY a disposable initializer.
// Product-option writes themselves never use service-role/database-owner access.
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import {guardLocal,adminSql,run,q,assert,ROOT} from './local-guest-db-tools.mjs';
const id='2ae30bc6-9ab6-52e3-bdc4-8c96b7f947d8',base='http://127.0.0.1:54321';
const apply=process.argv.includes('--apply');assert(process.argv.slice(2).every(a=>['--plan','--apply'].includes(a)),'Invalid mode');
const sizes=['16oz','22oz'],sweetness=['Original','Less Sweet','Sweeter'];
const json=async sql=>JSON.parse(await adminSql(sql));
function valid(rows,labels,priced){for(const row of rows)assert(labels.includes(row.label)&&row.is_active&&(!priced||Number(row.price)===1),'Conflicting existing options; no overwrite permitted');assert(new Set(rows.map(x=>x.label)).size===rows.length,'Duplicate labels');}
function ok(r){if(r.error)throw Error('Authenticated local option operation rejected');return r.data;}
function totp(secret){let bits='';for(const c of secret)bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0');const key=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const d=createHmac('sha1',key).update(counter).digest(),off=d.at(-1)&15;return ((d.readUInt32BE(off)&0x7fffffff)%1000000).toString().padStart(6,'0');}
await guardLocal();
assert(await adminSql("select count(*) from supabase_migrations.schema_migrations where version='20261016000700';")==='1','007 required');
const before=await json(`select jsonb_build_object('product',(select to_jsonb(p) from public.products p where p.id=${q(id)}),'sizes',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from public.product_sizes s where product_id=${q(id)}),'sweetness',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from public.product_sweetness_options s where product_id=${q(id)}));`);
assert(before.product?.slug==='vietnamese-coffee'&&before.product.name==='Iced Vietnamese Latte'&&Number(before.product.base_price)===1&&!before.product.price_is_approved&&before.product.price_is_test_placeholder,'Unexpected/approved product; stop without overwriting');
valid(before.sizes,sizes,true);valid(before.sweetness,sweetness,false);
const plan={localOnly:true,userApprovedIdentityMapping:'2026-10-17',productId:id,productName:before.product.name,sizesToInsert:sizes.filter(label=>!before.sizes.some(s=>s.label===label)),sweetnessToInsert:sweetness.filter(label=>!before.sweetness.some(s=>s.label===label)),sizePrice:1,ownerPriceApproval:false};
console.log(JSON.stringify(plan));if(!apply)process.exit(0);
const text=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),status=JSON.parse(text.slice(text.indexOf('{')));assert(status.API_URL===base,'Nonlocal API');
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>{assert(new URL(typeof input==='string'?input:input.url).origin===base,'Nonlocal request');return fetch(input,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});}}};
const service=createClient(base,status.SERVICE_ROLE_KEY,options),staff=createClient(base,status.ANON_KEY,options);let actor='';const result={...plan,applied:false,initializerRemoved:false};
try{
 const email=`drink-options-${randomUUID()}@example.test`,password=randomBytes(30).toString('base64url');actor=ok(await service.auth.admin.createUser({email,password,email_confirm:true})).user.id;
 await adminSql(`insert into public.user_roles(user_id,role)values(${q(actor)},'developer');`);
 ok(await staff.auth.signInWithPassword({email,password}));const factor=ok(await staff.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable LOCAL option initializer'}));const verified=ok(await staff.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)}));assert(JSON.parse(Buffer.from(verified.access_token.split('.')[1],'base64url')).aal==='aal2','Verified MFA required');
 // Retry-safe at the existing unique(product_id,label) constraints. Never upsert
 // or overwrite a staff-configured price, inactive choice, label or extra row.
 for(const [table,labels,priced] of [['product_sizes',sizes,true],['product_sweetness_options',sweetness,false]]){
  for(const [sort_order,label] of labels.entries()){
   const current=ok(await staff.from(table).select('*').eq('product_id',id));valid(current,labels,priced);if(current.some(s=>s.label===label))continue;
   const inserted=await staff.from(table).insert({product_id:id,label,is_active:true,sort_order,...(priced?{price:1}:{})});
   if(inserted.error){const retry=ok(await staff.from(table).select('*').eq('product_id',id));valid(retry,labels,priced);assert(retry.some(s=>s.label===label),'Insert failed; exact partial state preserved for safe retry');}
  }
 }
 const final=ok(await staff.from('products').select('base_price,price_is_approved,price_is_test_placeholder,product_sizes(*),product_sweetness_options(*)').eq('id',id).single());valid(final.product_sizes,sizes,true);valid(final.product_sweetness_options,sweetness,false);assert(final.product_sizes.length===2&&final.product_sweetness_options.length===3&&Number(final.base_price)===1&&!final.price_is_approved&&final.price_is_test_placeholder,'Final safeguard check failed');result.applied=true;
}finally{
 if(actor){await staff.auth.signOut({scope:'local'});await adminSql(`delete from public.user_roles where user_id=${q(actor)};`);ok(await service.auth.admin.deleteUser(actor));result.initializerRemoved=true;}
 await writeFile(new URL('docs/local-vietnamese-options-result.json',ROOT),JSON.stringify(result,null,2)+'\n');
}
console.log('PASS approved LOCAL Vietnamese options configured through real MFA staff RLS; placeholder approval unchanged; initializer removed');
