// PREPARED ONLY. No hosted I/O occurs on import or without explicit execution.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,open,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export const PROJECT='yzcyhxokibfyprpbkrkv';
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tables=new Set(['categories','menu_sections','products','product_sizes','product_sweetness_options','product_images']);
export function cents(value){const s=String(value);assert(/^\d+(\.\d{1,2})?$/.test(s),'invalid-price');const [whole,fraction='']=s.split('.');const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));assert(Number.isSafeInteger(n)&&n<=100000000,'invalid-price');return n;}
function clean(row){return Object.fromEntries(Object.entries(row).filter(([k])=>!['created_at','updated_at','price_revision','price_approved_by','price_approved_at','price_approval_reason'].includes(k)));}
function same(actual,expected){for(const [k,v]of Object.entries(expected)){if(['base_price','price'].includes(k)){if(cents(actual[k])!==cents(v))return false;}else if(JSON.stringify(actual[k])!==JSON.stringify(v))return false;}return true;}
export function validateManifest(m){
 const keys=(r,expected)=>assert(Object.keys(r).sort().join('|')===expected.split(' ').sort().join('|'),'unexpected-record-fields');
 assert(m.schemaVersion===1&&m.projectRef===PROJECT&&m.executionApproved===false,'manifest-scope');
 assert(m.products.length===112&&m.excludedArchived.length===33&&m.categories.length===7&&m.sections.length===16,'review-count-changed');
 assert(m.products.filter(p=>p.product.price_is_test_placeholder).length===76,'flag-count-changed');
 const ids=new Set(),optionIds=new Set(),identities=new Set(),excluded=new Set(m.excludedArchived.map(p=>p.id));
 const categoryIds=new Set(m.categories.map(c=>c.id)),sectionIds=new Set(m.sections.map(c=>c.id));
 assert(categoryIds.size===m.categories.length&&sectionIds.size===m.sections.length,'duplicate-classification');
 for(const c of m.categories){keys(c,'id slug name sort_order is_active');assert(uuid.test(c.id)&&typeof c.is_active==='boolean'&&Number.isSafeInteger(c.sort_order),'invalid-category');}
 for(const s of m.sections){keys(s,'id name sort_order is_active');assert(uuid.test(s.id)&&typeof s.is_active==='boolean'&&Number.isSafeInteger(s.sort_order),'invalid-section');}
 for(const p of m.products){
  keys(p.product,'id slug category_id menu_section_id name description base_price is_archived is_available catalog_publication_state price_is_approved price_is_test_placeholder');
  keys(p.image,'id product_id storage_path alt_text bytes sha256 width height');
  const r=p.product;assert(uuid.test(r.id)&&!ids.has(r.id)&&!excluded.has(r.id),'duplicate-or-archived');ids.add(r.id);
  assert(typeof r.name==='string'&&r.name.trim().length>0&&r.name.length<=160&&typeof r.description==='string'&&r.description.length<=2000&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.slug),'invalid-product-fields');
  assert(r.catalog_publication_state==='draft'&&r.is_available===false&&r.is_archived===false&&r.price_is_approved===false,'unsafe-target-state');
  assert(typeof r.price_is_test_placeholder==='boolean'&&r.price_is_test_placeholder===p.source.placeholder,'flag-not-preserved');
  assert(categoryIds.has(r.category_id)&&sectionIds.has(r.menu_section_id),'invalid-classification');
  assert(cents(r.base_price)===cents(p.source.basePrice)&&cents(r.base_price)>100,'base-price-changed');
  const identity=[r.name.trim().toLowerCase(),r.category_id,r.menu_section_id].join('|');assert(!identities.has(identity),'duplicate-identity');identities.add(identity);
  assert(p.image.product_id===r.id&&p.image.storage_path===`products/${r.id}/main.webp`&&/^[a-f0-9]{64}$/.test(p.image.sha256)&&p.image.bytes>=12&&p.image.bytes<=1048576,'image-scope');
  for(const [key,rows]of [['sizes',p.sizes],['sweetness',p.sweetness]]){
   assert(rows.length<=50,'too-many-options');const labels=new Set();for(const o of rows){keys(o,key==='sizes'?'id product_id label price is_active sort_order':'id product_id label is_active sort_order');assert(uuid.test(o.id)&&!optionIds.has(o.id)&&o.product_id===r.id&&o.is_active===true&&o.label.trim().length>0&&o.label.length<=80&&Number.isSafeInteger(o.sort_order)&&!labels.has(o.label.trim().toLowerCase()),'option-conflict');optionIds.add(o.id);labels.add(o.label.trim().toLowerCase());if(key==='sizes')assert(cents(o.price)>100,'placeholder-active-size');}
  }
 }
 return m;
}
/** INSERT-only resumable staging; a conflict never causes UPDATE/DELETE/upsert.
 * Each request remains RLS-enforced. Partial runs leave unavailable drafts.
 * A new approval is required to resume after failure, using the same manifest. */
export async function transferDrafts(m,t,progress=()=>{},selectedProductIds=null){
 validateManifest(m);
 // An explicit subset stages only those drafts; original full-source validation
 // still runs. The legacy executable entry does not supply this option.
 let products=m.products,categories=m.categories,sections=m.sections;
 if(selectedProductIds!==null){
  assert(Array.isArray(selectedProductIds)&&selectedProductIds.length>0&&new Set(selectedProductIds).size===selectedProductIds.length,'invalid-subset');
  assert(selectedProductIds.every(id=>uuid.test(id)&&m.products.some(p=>p.product.id===id)),'unknown-subset-product');
  products=m.products.filter(p=>selectedProductIds.includes(p.product.id));
  categories=m.categories.filter(c=>products.some(p=>p.product.category_id===c.id));sections=m.sections.filter(s=>products.some(p=>p.product.menu_section_id===s.id));
 }
 await t.authorizeDeveloperMfa();
 async function ensure(table,row){assert(tables.has(table),'forbidden-table');const old=await t.get(table,row.id);if(old){assert(same(clean(old),row),'existing-record-conflict');return;}await t.insert(table,row);const check=await t.get(table,row.id);assert(check&&same(clean(check),row),'insert-not-confirmed');}
 for(const c of categories)await ensure('categories',c);
 for(const s of sections)await ensure('menu_sections',s);
 for(const p of products){
  await ensure('products',p.product);
  // Refuse extra options/slots, including archived or owner-modified records.
  for(const [table,rows]of [['product_sizes',p.sizes],['product_sweetness_options',p.sweetness]]){
   const existing=await t.list(table,p.product.id);assert(existing.every(e=>rows.some(r=>r.id===e.id)),'unexpected-existing-option');
   for(const row of rows)await ensure(table,row);
  }
  const slot={id:p.image.id,product_id:p.product.id,storage_path:p.image.storage_path,alt_text:p.image.alt_text};
  const slots=await t.list('product_images',p.product.id);assert(slots.every(s=>s.id===slot.id),'unexpected-image-slot');await ensure('product_images',slot);
  const bytes=await t.sourceImage(p.product.id);assert(bytes.length===p.image.bytes&&sha(bytes)===p.image.sha256,'source-image-changed');
  assert(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP','invalid-webp');
  const stored=await t.image(p.image.storage_path);if(stored)assert(sha(stored)===p.image.sha256,'existing-image-conflict');else await t.upload(p.image.storage_path,bytes);
  assert(sha(await t.image(p.image.storage_path))===p.image.sha256,'upload-not-confirmed');
  const fresh=await t.get('products',p.product.id);assert(same(clean(fresh),p.product),'product-changed-during-transfer');
  progress(p.product.id);
 }
 return {drafts:products.length,images:products.length,published:0,approved:0};
}
async function hidden(prompt){
 assert(process.stdin.isTTY&&process.stdout.isTTY,'private-interactive-terminal-required');
 const {Writable}=await import('node:stream'),{createInterface}=await import('node:readline/promises');
 const sink=new Writable({write(_chunk,_encoding,done){done();}});sink.isTTY=true;
 process.stdout.write(prompt);const rl=createInterface({input:process.stdin,output:sink,terminal:true,historySize:0});
 try{return await rl.question('',{signal:AbortSignal.timeout(120000)});}finally{rl.close();process.stdout.write('\n');}
}
async function execute(){
 assert(process.argv[2]==='--execute-separately-approved'&&process.argv.length===4,'PREPARATION ONLY: separate execution approval required');
 const approvalPath=process.argv[3];assert(/^V:\\DatabaseBackups\\[\w-]+\\approval\.json$/i.test(approvalPath),'encrypted-approval-path-required');
 const approval=JSON.parse(await readFile(approvalPath,'utf8'));assert(approval.approved===true&&approval.operation==='draft-catalog-transfer'&&approval.projectRef===PROJECT,'execution-not-approved');
 assert(Object.keys(approval).sort().join('|')==='approvalBWrapperSha256|approved|developerId|manifestSha256|operation|projectRef|publishableKey|verifiedBaselineVersion'&&uuid.test(approval.developerId),'unexpected-approval-fields');
 assert(approval.verifiedBaselineVersion==='20261021001400'&&approval.approvalBWrapperSha256==='51e3d98068fe6dd57317889084e55c756a6c71c71edfd1b94e2019bcc9e5b255','verified-014-receipt-required');
 assert(/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(approval.publishableKey),'publishable-key-required');
 const manifestPath=new URL('../deployment/catalog-transfer/manifest.json',import.meta.url),raw=await readFile(manifestPath);assert(sha(raw)===approval.manifestSha256,'manifest-hash-mismatch');const m=validateManifest(JSON.parse(raw));
 const {spawnSync}=await import('node:child_process');
 const folder=approvalPath.slice(0,approvalPath.lastIndexOf('\\'));
 const storageGuard=String.raw`$ErrorActionPreference='Stop';$v=Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='V:'";if($v.FileSystem-ne'NTFS'-or $v.Size-lt(1GB-1MB)-or $v.Size-gt(1GB+1MB)-or $v.FreeSpace-lt50MB){exit 2};
Add-Type -TypeDefinition 'using System; using System.Text; using System.Runtime.InteropServices; public static class TransferVolume { [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] public static extern uint QueryDosDevice(string n,StringBuilder b,int s); }';
$b=[Text.StringBuilder]::new(4096);if(![TransferVolume]::QueryDosDevice('V:',$b,$b.Capacity)-or $b.ToString()-ne'\Device\VeraCryptVolumeV'){exit 2};
$u=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value;foreach($p in @('V:\','V:\DatabaseBackups','APPROVAL_FOLDER')){$i=Get-Item -LiteralPath $p;if($i.Attributes-band[IO.FileAttributes]::ReparsePoint){exit 2};$a=Get-Acl -LiteralPath $p;if(($p-ne'APPROVAL_FOLDER'-and !$a.AreAccessRulesProtected)-or @($a.Access|Where-Object{$_.AccessControlType-ne'Allow'-or $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value-notin@($u,'S-1-5-18','S-1-5-32-544')}).Count){exit 2}}`;
 const guardEnv={...process.env};for(const k of Object.keys(guardEnv))if(k.toLowerCase()==='psmodulepath')delete guardEnv[k];
 const guard=spawnSync('powershell.exe',['-NoProfile','-Command',storageGuard.replaceAll('APPROVAL_FOLDER',folder)],{windowsHide:true,stdio:'ignore',env:guardEnv,timeout:10000});assert(guard.status===0,'encrypted-destination-guard-failed');
 const marker=await open(folder+'\\transfer.started','wx');await marker.close();
 let password=await hidden('Existing hosted Developer password (hidden): ');const email=await hidden('Hosted Developer email (hidden): ');
 const {guardLocal,run}=await import('./local-guest-db-tools.mjs');await guardLocal();
 const sourceStatusText=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
 const sourceStatus=JSON.parse(sourceStatusText.slice(sourceStatusText.indexOf('{')));assert(sourceStatus.API_URL==='http://127.0.0.1:54321','nonlocal-source');
 const sourceKey=sourceStatus.ANON_KEY||sourceStatus.PUBLISHABLE_KEY;assert(sourceKey,'local-source-key-unavailable');
 const {createClient}=await import('@supabase/supabase-js');
 const deadline=AbortSignal.timeout(600000),origin=`https://${PROJECT}.supabase.co`;
 let networkStopped=false;
 const client=createClient(origin,approval.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,options={})=>{
  assert(!networkStopped&&new URL(url).origin===origin,'network-stopped-or-unexpected-origin');
  try{const r=await fetch(url,{...options,signal:deadline,redirect:'error'});
   let expectedMissing=r.status===404&&new URL(url).pathname.startsWith('/storage/v1/object/');
   if(r.status===400&&new URL(url).pathname.startsWith('/storage/v1/object/')&&(!options.method||options.method==='GET')){const e=await r.clone().json().catch(()=>null);expectedMissing=e?.message==='Object not found';}
   if(r.status>=400&&!expectedMissing)networkStopped=true;
   return r;
  }catch{networkStopped=true;throw Error('network-stopped-no-retry');}
 }}});
 function check(result){if(result.error)throw Error('authorized-api-request-failed');return result.data;}
 try{
  check(await client.auth.signInWithPassword({email,password}));password='';
  const factors=check(await client.auth.mfa.listFactors());assert(factors.totp.length===1&&factors.totp[0].status==='verified','one-verified-totp-required');
  let code=await hidden('Current authenticator code (hidden): ');check(await client.auth.mfa.challengeAndVerify({factorId:factors.totp[0].id,code}));code='';
  let sourceAt=0;
  const transport={
   async authorizeDeveloperMfa(){const {user}=check(await client.auth.getUser());assert(user?.id===approval.developerId,'wrong-developer');const role=check(await client.from('user_roles').select('role,is_active').eq('user_id',user.id).single());assert(role.role==='developer'&&role.is_active,'developer-required');const level=check(await client.auth.mfa.getAuthenticatorAssuranceLevel());assert(level.currentLevel==='aal2','mfa-required');},
   async get(table,id){assert(tables.has(table)&&uuid.test(id));return check(await client.from(table).select('*').eq('id',id).maybeSingle());},
   async list(table,id){assert(tables.has(table)&&uuid.test(id));return check(await client.from(table).select('*').eq('product_id',id));},
   async insert(table,row){assert(tables.has(table));check(await client.from(table).insert(row));},
   async sourceImage(id){assert(uuid.test(id));const delay=Math.max(0,500-(Date.now()-sourceAt));if(delay)await new Promise(r=>setTimeout(r,delay));sourceAt=Date.now();const r=await fetch(`http://127.0.0.1:54321/storage/v1/object/authenticated/earvins-product-images/products/${id}/main.webp`,{headers:{apikey:sourceKey,Authorization:`Bearer ${sourceKey}`},redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(10000)])});assert(r.ok&&r.headers.get('content-type')?.startsWith('image/webp'),'source-image-unavailable');const bytes=Buffer.from(await r.arrayBuffer());assert(bytes.length<=1048576,'source-image-oversized');return bytes;},
   async image(path){const r=await client.storage.from('earvins-product-images').download(path);if(r.error){if(String(r.error.statusCode)==='404'||(String(r.error.statusCode)==='400'&&r.error.message==='Object not found'))return null;throw Error('image-read-failed');}return Buffer.from(await r.data.arrayBuffer());},
   async upload(path,bytes){check(await client.storage.from('earvins-product-images').upload(path,bytes,{contentType:'image/webp',cacheControl:'0',upsert:false}));}
  };
  const result=await transferDrafts(m,transport,id=>process.stdout.write(JSON.stringify({draftConfirmed:id})+'\n'));
  await writeFile(folder+'\\transfer-result.json',JSON.stringify({status:'PASS_DRAFT_TRANSFER_ONLY',...result,manifestSha256:approval.manifestSha256})+'\n');
 }catch{await writeFile(folder+'\\transfer-result.json',JSON.stringify({status:'STOPPED_REVIEW_PARTIAL_DRAFTS',automaticRetry:false})+'\n');throw Error('transfer-stopped-no-retry');}
 finally{password='';await client.auth.signOut({scope:'local'}).catch(()=>{});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)execute().catch(()=>{console.error('BLOCKED: preparation-only or transfer stopped; no automatic retry.');process.exitCode=1;});
