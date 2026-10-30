// One-time LOCAL 004 -> 005 cutover witness. Never logs or saves credentials.
import { spawn } from 'node:child_process';
import { randomUUID, randomBytes, createHmac } from 'node:crypto';
import { access, readdir } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
const root=new URL('../',import.meta.url), base='http://127.0.0.1:54321';
const db='supabase_db_Earvins-Brew-Website',bucket='earvins-product-images';
const category=randomUUID(),product=randomUUID(),path=`products/${product}/main.webp`,tag=`cutover-${randomUUID()}`;
const bytes=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
let service,user,setup=false;
const q=s=>`'${String(s).replaceAll("'","''")}'`;
function assert(ok){if(!ok)throw new Error('assertion');}
function run(cmd,args,input){return new Promise((resolve,reject)=>{const p=spawn(cmd,args,{cwd:root,windowsHide:true,env:{...process.env,DO_NOT_TRACK:'1'}});let out='';p.stdout.on('data',x=>out+=x);p.stderr.resume();p.on('error',()=>reject(new Error('process')));p.on('close',code=>code===0?resolve(out):reject(new Error('process-failed')));p.stdin.end(input);});}
async function sql(s){return (await run('docker',['exec','-i',db,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],`set statement_timeout='20s';\n${s}`)).trim();}
function ok(r){if(r.error)throw new Error('api-error');return r.data;}
function client(key){return createClient(base,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
function code(secret){let bits='';for(const ch of secret.replaceAll('=',''))bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch).toString(2).padStart(5,'0');const key=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const h=createHmac('sha1',key).update(counter).digest(),o=h.at(-1)&15;return ((h.readUInt32BE(o)&0x7fffffff)%1000000).toString().padStart(6,'0');}
try{
  assert(process.argv.includes('--apply-local-005'));
  try{await access(new URL('supabase/.temp/project-ref',root));throw new Error('hosted-link');}catch(e){if(e.code!=='ENOENT')throw e;}
  const ctx=JSON.parse(await run('docker',['context','inspect']));assert(ctx[0].Endpoints.docker.Host.startsWith('npipe:'));
  const versions=await sql('select version from supabase_migrations.schema_migrations order by version;');
  assert(versions.split('\n').join(',')==='20261015000100,20261015000200,20261015000300,20261015000400');
  const files=(await readdir(new URL('supabase/migrations/',root))).filter(f=>f.endsWith('.sql')).sort();
  assert(files.length===5&&files.at(-1)==='20261015000500_block_product_image_upload_delegation.sql');
  const status=JSON.parse(await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']));
  assert(new URL(status.API_URL).hostname==='127.0.0.1');
  service=client(status.SERVICE_ROLE_KEY||status.SECRET_KEY);const staff=client(status.ANON_KEY||status.PUBLISHABLE_KEY),anon=client(status.ANON_KEY||status.PUBLISHABLE_KEY);
  const email=`${tag}@example.test`,password=randomBytes(24).toString('base64url');
  user=ok(await service.auth.admin.createUser({email,password,email_confirm:true})).user;
  setup=true;
  await sql(`insert into public.user_roles(user_id,role) values(${q(user.id)},'cafe_admin');insert into public.categories(id,slug,name) values(${q(category)},${q(tag)},${q(tag)});insert into public.products(id,slug,name,category_id,base_price) values(${q(product)},${q(tag)},${q(tag)},${q(category)},1);insert into public.product_images(product_id,storage_path) values(${q(product)},${q(path)});`);
  ok(await staff.auth.signInWithPassword({email,password}));const e=ok(await staff.auth.mfa.enroll({factorType:'totp'})),ch=ok(await staff.auth.mfa.challenge({factorId:e.id}));ok(await staff.auth.mfa.verify({factorId:e.id,challengeId:ch.id,code:code(e.totp.secret)}));
  // Administrative initial bytes are fixture setup; actual signing/replacement
  // below uses the staff identity, never the administrative service key.
  ok(await service.storage.from(bucket).upload(path,bytes,{contentType:'image/webp'}));
  const signed=ok(await staff.storage.from(bucket).createSignedUploadUrl(path,{upsert:true}));
  const payload=JSON.parse(Buffer.from(signed.token.split('.')[1],'base64url'));
  const ttl=payload.exp-payload.iat;assert(ttl===7200);
  console.log(`PASS pre-cutover token lifetime: ${ttl} seconds`);
  console.log(`Witness token expires (UTC): ${new Date(payload.exp*1000).toISOString()}`);
  const liveTtl=await run('docker',['exec','supabase_storage_Earvins-Brew-Website','node','-e',"process.stdout.write(process.env.UPLOAD_SIGNED_URL_EXPIRATION_TIME||process.env.SIGNED_UPLOAD_URL_EXPIRATION_TIME||'60')"]);
  assert(Number(liveTtl)===ttl);
  await run(process.execPath,['node_modules/supabase/dist/supabase.js','migration','up','--local']);
  const cutoff=new Date();
  assert((await sql("select exists(select 1 from supabase_migrations.schema_migrations where version='20261015000500');"))==='t');
  console.log(`PASS migration 005 applied locally; issuance-block verification cutoff (UTC): ${cutoff.toISOString()}`);
  assert((await staff.storage.from(bucket).createSignedUploadUrl(path,{upsert:true})).error);
  ok(await staff.storage.from(bucket).update(path,bytes,{contentType:'image/webp'}));
  console.log('PASS new staff signing denied and ordinary MFA replacement succeeds');
  await sql(`update public.user_roles set is_active=false where user_id=${q(user.id)};`);
  assert((await staff.storage.from(bucket).update(path,bytes,{contentType:'image/webp'})).error);
  assert(Date.now()<payload.exp*1000);
  ok(await anon.storage.from(bucket).uploadToSignedUrl(path,signed.token,bytes,{contentType:'image/webp'}));
  console.log('PASS limitation witness: old signed token STILL works after 005 and role revocation; no immediate invalidation claimed');
  console.log(`Conditional drain deadline with 5-minute safety margin (UTC): ${new Date(cutoff.getTime()+(ttl+300)*1000).toISOString()}`);
  console.log('CAUTION deadline assumes every earlier token used a lifetime <=7200 seconds; historical configuration cannot be inferred from current config alone. No production approval.');
}catch(e){console.log(`FAIL cutover witness (${e.code||e.message})`);process.exitCode=1;}
finally{
  try{
    if(service)ok(await service.storage.from(bucket).remove([path]));
    if(setup)await sql(`begin;set local session_replication_role=replica;delete from public.product_images where product_id=${q(product)};delete from public.products where id=${q(product)};delete from public.categories where id=${q(category)};delete from public.user_roles where user_id=${q(user.id)};commit;`);
    if(user)ok(await service.auth.admin.deleteUser(user.id));
    if(setup)assert((await sql(`select (select count(*) from storage.objects where bucket_id=${q(bucket)} and name=${q(path)})+(select count(*) from public.products where id=${q(product)})+(select count(*) from auth.users where id=${q(user.id)});`))==='0');
    console.log('PASS cutover fixtures cleaned; queue counters untouched');
  }catch{console.log('FAIL cutover cleanup');process.exitCode=1;}
}
