// Explicit developer-approved LOCAL defaults, NOT owner-approved production data.
// Catalog writes use real authenticated MFA/RLS, never service-role writes.
import {randomBytes,randomUUID,createHmac,createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import {guardLocal,adminSql,run,q,assert,ROOT} from './local-guest-db-tools.mjs';
const base='http://127.0.0.1:54321',apply=process.argv.includes('--apply');
assert(process.argv.slice(2).every(a=>['--plan','--apply'].includes(a)),'Invalid mode');
const sizes=['16oz','22oz'],sweetness=['Original','Less Sweet','Sweeter'];
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const query=async sql=>JSON.parse(await adminSql(sql));
const target="select p.id from public.products p join public.categories c on c.id=p.category_id where c.name in('Coffee','Non-coffee')";
async function snapshot(){return query(`select jsonb_build_object(
 'drinks',(select coalesce(jsonb_agg(to_jsonb(d) order by d.id),'[]')from(select p.*,c.name as category,
 (select coalesce(jsonb_agg(to_jsonb(s)order by s.id),'[]')from public.product_sizes s where product_id=p.id)as sizes,
 (select coalesce(jsonb_agg(to_jsonb(s)order by s.id),'[]')from public.product_sweetness_options s where product_id=p.id)as sweetness
 from public.products p join public.categories c on c.id=p.category_id where c.name in('Coffee','Non-coffee'))d),
 'unrelated',(select coalesce(jsonb_agg(to_jsonb(d)order by d.id),'[]')from(select p.*,
 (select coalesce(jsonb_agg(to_jsonb(s)order by s.id),'[]')from public.product_sizes s where product_id=p.id)as sizes,
 (select coalesce(jsonb_agg(to_jsonb(s)order by s.id),'[]')from public.product_sweetness_options s where product_id=p.id)as sweetness
 from public.products p where id not in(${target}))d),
 'images',(select coalesce(jsonb_agg(to_jsonb(i)order by i.id),'[]')from public.product_images i),
 'history',jsonb_build_array((select coalesce(jsonb_agg(to_jsonb(o)order by o.id),'[]')from public.orders o),
 (select coalesce(jsonb_agg(to_jsonb(i)order by i.id),'[]')from public.order_items i),
 (select coalesce(jsonb_agg(to_jsonb(c)order by c.id),'[]')from public.order_item_customizations c),
 (select coalesce(jsonb_agg(to_jsonb(h)order by h.id),'[]')from public.order_status_history h)));
`);}
function conflicts(drinks){const errors=[];for(const p of drinks){
 if(p.price_is_approved||!p.price_is_test_placeholder||Number(p.base_price)!==1)errors.push({product:p.name,reason:'Approved or non-placeholder/base-price conflict'});
 for(const [key,labels]of[['sizes',sizes],['sweetness',sweetness]]){
  if(new Set(p[key].map(s=>s.label)).size!==p[key].length||p[key].some(s=>!labels.includes(s.label)||!s.is_active||(key==='sizes'&&Number(s.price)!==1)))errors.push({product:p.name,reason:`Conflicting ${key}; no overwrite permitted`});
 }}return errors;}
function ok(r){if(r.error)throw Error('Authenticated LOCAL option operation rejected');return r.data;}
function totp(secret){let bits='';for(const c of secret)bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0');const key=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const d=createHmac('sha1',key).update(counter).digest(),off=d.at(-1)&15;return((d.readUInt32BE(off)&0x7fffffff)%1000000).toString().padStart(6,'0');}
await guardLocal();assert(await adminSql("select count(*)from supabase_migrations.schema_migrations where version='20261016000700';")==='1','007 required');
const before=await snapshot();assert(before.drinks.length>0,'No drinks found');const issues=conflicts(before.drinks);if(issues.length){console.log(JSON.stringify({conflicts:issues}));throw Error('Preflight failed; nothing imported');}
const pending=(drinks,key,labels)=>drinks.flatMap(p=>labels.filter(label=>!p[key].some(s=>s.label===label)).map(label=>({product_id:p.id,label,is_active:true,sort_order:labels.indexOf(label),...(key==='sizes'?{price:1}:{})})));
const count=category=>before.drinks.filter(p=>p.category===category).length;
const plan={localOnly:true,developerDecision:'2026-10-17 ALL Coffee and Non-coffee, including archived',productionApproved:false,
 coffee:count('Coffee'),nonCoffee:count('Non-coffee'),archived:before.drinks.filter(p=>p.is_archived).length,total:before.drinks.length,
 productsNeedingChanges:before.drinks.filter(p=>p.sizes.length!==2||p.sweetness.length!==3).length,
 sizesToInsert:pending(before.drinks,'sizes',sizes).length,sweetnessToInsert:pending(before.drinks,'sweetness',sweetness).length};
console.log(JSON.stringify(plan));if(!apply)process.exit(0);
const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),status=JSON.parse(raw.slice(raw.indexOf('{')));assert(status.API_URL===base,'Nonlocal API');
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>{assert(new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url).origin===base,'Nonlocal request');return fetch(input,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});}}};
const operator=createClient(base,status.SERVICE_ROLE_KEY,options),staff=createClient(base,status.ANON_KEY,options);let actor='';const result={...plan,applied:false,initializerRemoved:false};
try{
 const email=`all-drink-options-${randomUUID()}@example.test`,password=randomBytes(30).toString('base64url');actor=ok(await operator.auth.admin.createUser({email,password,email_confirm:true})).user.id;
 await adminSql(`insert into public.user_roles(user_id,role)values(${q(actor)},'developer');`);
 ok(await staff.auth.signInWithPassword({email,password}));const factor=ok(await staff.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable LOCAL all-drink initializer'}));const verified=ok(await staff.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)}));assert(JSON.parse(Buffer.from(verified.access_token.split('.')[1],'base64url')).aal==='aal2','Verified MFA required');
 for(const [table,key,labels]of[['product_sizes','sizes',sizes],['product_sweetness_options','sweetness',sweetness]]){
  // Each batch is atomic. A partial run across tables is safe to retry. Existing
  // matching IDs are retained; conflicts are never upserted or overwritten.
  for(let attempt=0;attempt<3;attempt++){
   const current=await snapshot();assert(conflicts(current.drinks).length===0,'Concurrent conflict; stop, no overwrite');assert(digest(current.drinks.map(p=>[p.id,p.category]))===digest(before.drinks.map(p=>[p.id,p.category])),'Catalog membership changed; stop');
   const rows=pending(current.drinks,key,labels);if(!rows.length)break;
   const r=await staff.from(table).insert(rows);if(r.error&&r.error.code!=='23505')throw Error('Authenticated batch rejected; partial state retained for safe retry');
  }
 }
 const after=await snapshot();assert(conflicts(after.drinks).length===0&&after.drinks.length===before.drinks.length&&after.drinks.every(p=>p.sizes.length===2&&p.sweetness.length===3),'Final option verification failed');
 for(const key of['unrelated','images','history'])assert(digest(before[key])===digest(after[key]),`${key} changed during initialization; investigate`);
 assert(digest(before.drinks.map(p=>[p.id,p.slug,p.name,p.category,p.base_price,p.is_available,p.is_archived]))===digest(after.drinks.map(p=>[p.id,p.slug,p.name,p.category,p.base_price,p.is_available,p.is_archived])),'Product identity, base price or availability changed');
 for(const p of before.drinks){const final=after.drinks.find(x=>x.id===p.id);for(const key of['sizes','sweetness'])for(const existing of p[key])assert(final[key].some(s=>digest(s)===digest(existing)),'Existing option modified');}
 Object.assign(result,{applied:true,verifiedProducts:after.drinks.length,verifiedSizeRows:after.drinks.reduce((n,p)=>n+p.sizes.length,0),verifiedSweetnessRows:after.drinks.reduce((n,p)=>n+p.sweetness.length,0),unchangedHistory:true,unchangedUnrelatedCategories:true,unchangedImages:true,existingOptionIdsPreserved:true});
}finally{
 if(actor){await staff.auth.signOut({scope:'local'});await adminSql(`delete from public.user_roles where user_id=${q(actor)};`);ok(await operator.auth.admin.deleteUser(actor));result.initializerRemoved=true;}
 await writeFile(new URL('docs/local-all-drink-options-result.json',ROOT),JSON.stringify(result,null,2)+'\n');
}
console.log('PASS ALL LOCAL drink options configured with real MFA/RLS; unrelated categories, images and historical orders unchanged');
