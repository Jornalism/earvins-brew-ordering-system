// Offline preparation only. Intentionally has no database, network or env access.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
if(process.argv.slice(2).length)throw Error('No apply/import mode exists; separate approval required.');
const read=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const prior=await read('docs/real-menu-catalog-proposal.json');
const inventory=await read('generated-assets/menu-review/source-inventory.json');
const hash=b=>createHash('sha256').update(b).digest('hex');
const primary='C:\\Users\\nico\\Downloads\\grab menu all images\\grab menu images';
const files=[];
async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(/\.(png|jpe?g)$/i.test(e.name))files.push(p);}}
await walk(primary);
assert.equal(files.length,118,'Source collection changed; re-review required');
for(const p of files){const recorded=inventory.sources.find(s=>s.path===p);assert(recorded,'Unreviewed source');assert.equal(hash(await readFile(p)),recorded.sha256,'Source changed');}
// Preserve every previously generated WebP byte-for-byte, not just the selected primaries.
for(const item of Object.values(prior.webpPreservation))assert.equal(hash(await readFile(item.path)),item.sha256,'WebP changed');
const rep=id=>inventory.representatives.find(r=>r.reviewId===id);
const image=id=>{const r=rep(id),c=inventory.conversions.find(c=>c.reviewId===id);return {reviewId:id,filename:r.filename,sourcePath:files.find(p=>inventory.sources.find(s=>s.path===p)?.pixelHash===r.pixelHash),pixelHash:r.pixelHash,webpPath:c.target,webpSha256:hashPlaceholder(id),width:r.width,height:r.height};};
const webpHashes=new Map(Object.entries(prior.webpPreservation).map(([id,p])=>[id,p.sha256]));
function hashPlaceholder(id){return webpHashes.get(id);}
function uuid(key){const b=createHash('sha1').update(Buffer.from(prior.namespace.replaceAll('-',''),'hex')).update(key).digest().subarray(0,16);b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;const x=b.toString('hex');return `${x.slice(0,8)}-${x.slice(8,12)}-${x.slice(12,16)}-${x.slice(16,20)}-${x.slice(20)}`;}
// Only the four clearly equivalent export/camera groups remain merged. Other
// recipe/topping/presentation differences are explicit separate review entries.
const splits=new Set(['double-chocolate-cookie','dubai-brownie','iced-biscoff-latte','iced-cappuccino','iced-dark-mocha','iced-white-mocha','iced-caramel-macchiato','iced-latte','iced-nutella-latte']);
const products=[];
for(const p of prior.products){
  const ids=p.images.map(i=>i.reviewId);
  if(p.slug==='hot-cappuccino')ids.push('P111');
  const groups=splits.has(p.slug)?ids.map(id=>[id]):[ids];
  for(const [index,group] of groups.entries()){
    const photos=group.map(image).sort((a,b)=>b.width*b.height-a.width*a.height||a.reviewId.localeCompare(b.reviewId));
    // Preserve prior chosen primary when resolutions tie; lossless PNG preferred over JPEG for the cookie.
    if(group.includes('P088'))photos.sort((a,b)=>Number(b.reviewId==='P088')-Number(a.reviewId==='P088'));
    const presentation=splits.has(p.slug);
    products.push({id:index===0?p.id:uuid('product:'+p.slug+':presentation:'+group[0]),slug:p.slug+(index?'-photo-'+group[0].toLowerCase():''),
      name:p.slug==='banana-muffin'?'Banana / Walnut Muffin — name review':p.name.proposed+(presentation?` — photo ${group[0]} (presentation review)`:''),sourceName:p.name.proposed,category:p.category.proposed,categoryId:p.category.id,
      basePrice:1,currency:'PHP',priceKind:'temporary-local-test',ownerApproved:false,productionCheckoutAllowed:false,previewOnly:true,
      description:null,sizes:[],sweetness:[],availability:'Unverified',primaryImage:photos[0].reviewId,images:photos,
      identityReview:p.identityStatus.startsWith('Unverified')||presentation,reviewReasons:[...(presentation?['Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization.']:[]),...p.unresolved.map(reason=>reason.includes('unnamed P111 has been removed')?'P111 is now retained as a visually equivalent Hot Cappuccino alternate; owner image approval still pending.':reason.replace('P099 is quarantined, not an assigned alternate.','P099 is a separate flagged temporary identity-review entry, not an assigned alternate.'))],
      historicalSourceObservations:{price:p.price.observations,sizes:p.sizes.observations,sweetness:p.sweetness.observations,description:p.description.observations},
      groupingReason:presentation?'Keep visibly different presentation separate pending owner decision':group.includes('P111')?'Named and untitled hot cappuccino exports show the same cup (white-composite PSNR 44.55 dB)':'Same source-supported named product, duplicate export or camera view; retain all photos'});
  }
}
products.push({id:uuid('product:red-velvet-muffin-photo-p099'),slug:'red-velvet-muffin-photo-p099',name:'Red Velvet Muffin — identity review',sourceName:'Red Velvet Muffin',category:'Pastries',categoryId:prior.categories.find(c=>c.name==='Pastries').id,basePrice:1,currency:'PHP',priceKind:'temporary-local-test',ownerApproved:false,productionCheckoutAllowed:false,previewOnly:true,description:null,sizes:[],sweetness:[],availability:'Unverified',primaryImage:'P099',images:[image('P099')],identityReview:true,reviewReasons:['Meaningful filename retained, but photo resembles a dark berry muffin. Not an approved flavor; do not merge with Red Muffin or Blueberry Muffin.'],historicalSourceObservations:{},groupingReason:'Temporary filename-supported review entry; mismatch not silently excluded'});
const assigned=new Map();
for(const p of products)for(const i of p.images){assert(!assigned.has(i.reviewId),'Image assigned twice');assigned.set(i.reviewId,p);}
assert.equal(products.length,108);
assert.equal(assigned.size,113);
function normalize(filename){return basename(filename).replace(/\.[^.]+$/,'').toLowerCase().replace(/^copy\s+(?:of\s+)?/,'').replace(/\s*\(\d+\)\s*$/,'').replace(/[ _-]+copy(?:\s*\d+)?$/,'').replace(/\s+\d+$/,'').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();}
const nameGroups=new Map();
for(const p of files){const key=normalize(p);nameGroups.set(key,[...(nameGroups.get(key)||[]),basename(p)]);}
const normalizedDuplicateNames=[...nameGroups].filter(([,v])=>v.length>1).map(([name,filenames])=>({name,filenames}));
const seen=new Map();
const sourceAssignments=files.sort().map(path=>{
  const s=inventory.sources.find(s=>s.path===path),r=inventory.representatives.find(r=>r.pixelHash===s.pixelHash),p=assigned.get(r.reviewId),earlier=seen.get(s.pixelHash);
  seen.set(s.pixelHash,earlier||path);
  return {path,filename:basename(path),sha256:s.sha256,pixelHash:s.pixelHash,reviewId:r.reviewId,productId:p?.id||null,
    disposition:!p?'Unresolved and requiring review':earlier?'Duplicate of an assigned image':p.primaryImage===r.reviewId?'Assigned to a product':'Alternate image of an existing product',
    duplicateOf:earlier||null,reviewNote:r.reviewId==='P024'?'Filename claims Cookies and Cream Croffle but photo shows a drink. No reliable drink name; not assigned to a croffle or invented SKU.':r.reviewId==='P099'?'Filename/photo mismatch shown explicitly as temporary identity review':null};
});
const exactDuplicates=sourceAssignments.filter(a=>a.duplicateOf).map(a=>({filename:a.filename,duplicateOf:basename(a.duplicateOf),productId:a.productId,note:a.filename.includes('walnut')||a.duplicateOf.includes('banana muffin')?'Identical pixels do not prove identical recipe: banana/walnut naming conflict requires owner review.':'Identical decoded image contents; one catalog entry.'}));
const manifest={version:1,phase:'4B.5',previewOnly:true,databaseImportAuthorized:false,productionCheckoutAllowed:false,ownerApproved:false,priceNotice:'PHP 1.00 temporary LOCAL TEST prices, never approved selling prices',categories:prior.categories,products,sourceAssignments,normalizedDuplicateNames,exactDuplicates,unresolvedImages:sourceAssignments.filter(s=>!s.productId),preservedWebps:prior.webpPreservation,
  summary:{sourceImages:files.length,uniqueImageContents:inventory.representatives.length,exactDuplicateFiles:exactDuplicates.length,normalizedDuplicateNameGroups:normalizedDuplicateNames.length,duplicateNameExcess:normalizedDuplicateNames.reduce((n,g)=>n+g.filenames.length-1,0),proposedEntries:products.length,assignedUniqueImages:assigned.size,unresolvedUniqueImages:1,identityReviewEntries:products.filter(p=>p.identityReview).length}};
await writeFile(join(root,'docs/local-test-catalog.json'),JSON.stringify(manifest,null,2)+'\n');
const report=['# Local test catalog / duplicate review — Phase 4B.5','', 'Preparation only. No database import or Storage upload is authorized. Every price is PHP 1.00, unapproved and preview-only. No ordering controls are enabled.','', '## Counts','',JSON.stringify(manifest.summary,null,2),'','## Normalized duplicate names','',...normalizedDuplicateNames.map(g=>`- ${g.name}: ${g.filenames.join('; ')}`),'','## Exact image duplicates','',...exactDuplicates.map(g=>`- ${g.filename} → ${g.duplicateOf}. ${g.note}`),'','## Grouped alternate photos (not extra products)','',...products.filter(p=>p.images.length>1).map(p=>`- ${p.name}: ${p.images.map(i=>i.reviewId+' '+i.filename).join('; ')}. ${p.groupingReason}`),'','## Deliberately separate presentation review entries','', 'Iced Biscoff Latte P052/P053/P054; Iced Cappuccino P056/P057; Iced Dark Mocha P061/P062; Iced White Mocha P074/P075. Topping/foam differences are visible; the owner must decide separate products versus options/alternates. No extra option prices are invented.','', 'Red Velvet Muffin P099 is restored as a flagged filename-supported identity review entry, not an asserted flavor. Untitled P111 is the same visible Hot Cappuccino cup as P034, retained as an alternate. Cookies and Cream Croffle P024 shows a drink and remains unresolved, not discarded.','', '## Complete proposed list','',...prior.categories.flatMap(c=>['',`### ${c.name}`,'',...products.filter(p=>p.category===c.name).map(p=>`- ${p.name} — ${p.id} — ${p.images.map(i=>i.reviewId).join(', ')}${p.identityReview?' — REVIEW REQUIRED':''}`),...(products.some(p=>p.category===c.name)?[]:['No source-supported products; category retained empty.'])]),'', '## Specific identity confirmations','',...products.filter(p=>p.identityReview).map(p=>`- ${p.name}: ${p.reviewReasons.join(' ')}`),'','## Import preview / approval gate','', '102 proposed records, 7 categories, 102 selected primary images; 11 alternate unique images, 4 exact-copy files, 1 unresolved image. All 114 existing WebPs and all originals are preserved. Eight configurable table numbers remain a separate, unexecuted plan.','', 'Generator is deterministic and offline; --apply is rejected. UUIDs from the prior proposal are retained; new presentation/review UUIDs are deterministic. This file is not a production seed. A future importer must compare complete records and image hashes, no-op on exact matches, reject conflicts, transact database changes and resume uploads only after rechecking live permissions. No importer is executed or enabled in this phase.','', 'Production protection NOW: the preview is file-only, localhost/flag-gated, has disabled ordering controls, no checkout API call, and no catalog insertion. JSON flags are NOT database enforcement. The current product schema has no owner-price-approval field; before any real checkout connection or production import, approve a database/server approval gate rejecting placeholder/unapproved prices. PHP 1 alone cannot establish whether a price is approved. Do not reuse this manifest as a production seed.',''];
const finalReport=report.map(line=>line.startsWith('102 proposed records')?`${products.length} proposed records, 7 categories, ${products.length} selected primary images; ${assigned.size-products.length} alternate unique images, 4 exact-copy files, 1 unresolved image. All 114 existing WebPs and all originals are preserved. Eight configurable table numbers remain a separate, unexecuted plan.`:line);
finalReport.push('Additional unmerged review groups: Double Chocolate Cookie P028/P029 (white-chip versus dark-chip appearance); Dubai Brownie P031/P032 (different texture/presentation); Iced Caramel Macchiato P058/P059 (foam/presentation); Iced Latte P064/P065 (foam/layering); Iced Nutella Latte P067/P068/P069 (foam/art/layering). These may be the same recipes, but are not automatically merged while uncertain. Branding alone was not used to separate entries.','');
await writeFile(join(root,'docs/local-test-catalog-review.md'),finalReport.join('\n'));
console.log(JSON.stringify(manifest.summary));
