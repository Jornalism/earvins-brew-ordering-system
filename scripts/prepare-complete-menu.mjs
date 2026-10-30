// LOCAL preparation only. No SQL writes, account creation, Storage upload or env reads.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {menuSource} from './complete-menu-source.mjs';
import {guardLocal,adminSql} from './local-guest-db-tools.mjs';
const root=resolve(import.meta.dirname,'..'),out=join(root,'generated-assets/menu-review/complete-menu');
assert(process.argv.slice(2).every(x=>x==='--plan'),'Only --plan is supported; security approval required for import');
await guardLocal();
const original=JSON.parse(await readFile(join(root,'docs/local-test-catalog.json'),'utf8'));
const inventory=JSON.parse(await readFile(join(root,'generated-assets/menu-review/source-inventory.json'),'utf8'));
const pdf=JSON.parse(await readFile(join(out,'pdf-inventory.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(hash(await readFile(pdf.source)),pdf.sha256);
const current=JSON.parse(await adminSql(`select jsonb_build_object('products',(select jsonb_agg(to_jsonb(p))from public.products p),'sizes',(select jsonb_agg(to_jsonb(s))from public.product_sizes s),'sweetness',(select jsonb_agg(to_jsonb(s))from public.product_sweetness_options s),'categories',(select jsonb_agg(to_jsonb(c))from public.categories c),'security',jsonb_build_object('authenticated_can_register_local_products',has_table_privilege('authenticated','local_ordering.products','INSERT'),'authenticated_can_update_provenance',has_column_privilege('authenticated','public.products','catalog_review','UPDATE')));`));
await mkdir(join(out,'products'),{recursive:true});
const rects={
 '1:Spaghetti':[.075,.18,.41,.23],'1:Carbonara':[.56,.177,.40,.232],
 '1:Pesto Pasta':[.08,.53,.44,.20],'1:Creamy Truffle':[.56,.515,.4,.22],
 '2:Tiramisu':[.104,.25,.315,.15],'2:Biscoff':[.56,.253,.33,.142],
 '2:Tiramisu Matcha':[.35,.65,.34,.142],
 '5:Pistachio Cookie A La Mode':[.785,.735,.18,.092],
 '7:Dubai Chewy Chocolate':[.70,.755,.15,.06],
 '11:Iced Biscoff Matcha Latte':[.425,.735,.18,.14],
 '15:Earvin’s Brew':[.11,.30,.20,.15],'15:The Super Charged':[.10,.59,.22,.14],
};
const idFor=name=>{const bytes=createHash('sha1').update(Buffer.from('0e783522bc0c5cb090b48c336834bbad','hex')).update(name).digest().subarray(0,16);bytes[6]=(bytes[6]&15)|80;bytes[8]=(bytes[8]&63)|128;const h=bytes.toString('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;};
const used=new Set(),products=[];
for(const source of menuSource){
 const review=[...source.review];
 // Match source-photo evidence rather than fuzzy product names. Ambiguous old
 // identities are explicit candidates only and must never be silently archived.
 let candidates=source.image?original.products.filter(p=>p.images.some(i=>i.reviewId===source.image)):[];
 if(source.image==='P041')candidates=original.products.filter(p=>p.slug==='hot-americano');
 if(source.name==='Tiramisu Matcha')review.push('Existing Matcha Cake may be this item, but identity/photo is not conclusively the same. Do not create/archive until confirmed.');
 if(source.name==='Banana Walnut Muffin')review.push('PDF photo matches P004, not the old P005 Banana Walnut Muffin photo. Confirm which existing identity to preserve.');
 if(source.name==='Banana Bread')review.push('PDF uses the chocolate-chip photo P002 under Banana Bread; old plain P003 remains a separate possible identity. Confirm archival.');
 if(source.name==='Cold Brew')review.push('P072 is the photographed Vanilla variant; it does not prove identical presentation for Hazelnut/Almond.');
 if(['Vietnamese Egg Coffee','Ube Latte','Dark Mocha Frost','Java Chip Frost','Matcha Latte'].includes(source.name))review.push('Main category follows explicit coffee/matcha content; PDF group retained separately. Confirm mapping before import.');
 assert(candidates.length<=1,'Ambiguous photo-to-record match');
 const match=candidates[0],id=match?.id||idFor(source.sourceKey);
 assert(!used.has(id),'Two menu entries target one existing ID');used.add(id);
 const existing=current.products.find(p=>p.id===id);
 if(existing&&existing.name!==match.name)review.push('STOP: current database name differs from the old manifest; preserve staff edits until reviewed.');
 if(existing&&existing.description&&existing.description!==source.description)review.push('STOP: existing description differs from the PDF; review rather than overwrite.');
 if(existing?.price_is_approved)review.push('STOP: existing owner-approved price must not be overwritten.');
 if(existing&&Number(existing.base_price)!==1)review.push('STOP: existing non-placeholder price requires conflict review.');
 const slug=match?.slug||`${source.group}-${source.name}`.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 let input,sourcePath,sourceBytes,sourceKind,extraction=null;
 if(source.image){
  const record=inventory.representatives.find(i=>i.reviewId===source.image);assert(record);
  sourcePath=record.path;sourceBytes=await readFile(sourcePath);assert.equal(hash(sourceBytes),record.sha256);
  input=sharp(sourceBytes).rotate().trim({background:'white',threshold:8});sourceKind='original-photo';
 }else{
  sourcePath=pdf.pages.find(p=>p.page===source.page).images[0].file;
  sourceBytes=await readFile(sourcePath);const meta=await sharp(sourceBytes).metadata();
  const r=rects[`${source.page}:${source.name}`];assert(r,'Missing manually reviewed crop');
  extraction={left:Math.floor(r[0]*meta.width),top:Math.floor(r[1]*meta.height),width:Math.floor(r[2]*meta.width),height:Math.floor(r[3]*meta.height)};
  input=sharp(sourceBytes).extract(extraction);sourceKind='pdf-photo-crop';
  review.push('PDF crop requires visual approval; low native resolution cannot be recovered by upscaling.');
 }
 const native=await input.png().toBuffer(),nativeMeta=await sharp(native).metadata();
 const edge=Math.min(640,Math.max(nativeMeta.width,nativeMeta.height));
 const bytes=await sharp(native).resize({width:edge,height:edge,fit:'contain',background:'white',withoutEnlargement:true}).webp({quality:92,effort:6}).toBuffer();
 assert(bytes.length<=1048576,'Image exceeds private Storage size restriction');
 const target=join(out,'products',`${id}.webp`);await writeFile(target,bytes);
 products.push({...source,id,slug,existingId:match?.id||null,existingName:existing?.name||null,
  categoryId:current.categories.find(c=>c.name===source.category)?.id,
  currentSizeIds:current.sizes?.filter(s=>s.product_id===id).map(s=>({id:s.id,label:s.label,price:s.price,isActive:s.is_active}))||[],
  currentSweetnessIds:current.sweetness?.filter(s=>s.product_id===id).map(s=>({id:s.id,label:s.label,isActive:s.is_active}))||[],
  priceApproved:false,productionCheckoutAllowed:false,review,
  imageAssignment:{sourceKind,sourcePath,sourceSha256:hash(sourceBytes),extraction,generatedPath:target,sha256:hash(bytes),originalBytes:sourceBytes.length,webpBytes:bytes.length,nativeWidth:nativeMeta.width,nativeHeight:nativeMeta.height,displayReview:sourceKind==='pdf-photo-crop'?'pending':'original-photo-match'},
 });
}
assert.equal(products.length,88);assert.equal(new Set(products.map(p=>p.id)).size,88);assert(products.every(p=>p.categoryId));
const obsolete=current.products.filter(p=>!used.has(p.id)).map(p=>({id:p.id,name:p.name,action:'archive-candidate-not-executed',holdForStaffReview:p.price_is_approved||Number(p.base_price)!==1||p.name!==original.products.find(x=>x.id===p.id)?.name,reason:'Not selected by the new PDF mapping; resolve identity matches and staff edits before archival.'}));
const result={source:pdf.source,sourceSha256:pdf.sha256,sourcePages:15,mode:'plan-only-blocked-before-database-writes',productionCheckoutAllowed:false,
 blockers:['No authorized authenticated operation registers new IDs in the local manifest allowlist.','Existing product save RPC cannot atomically create a new product plus options/image metadata.','Existing initializer creates an account, forbidden by this request.','Owner decisions needed for Cold Brew flavors, Hot/Ice signature choice and ambiguous identities.','A restorable private backup and existing MFA developer session are required before writes.'],
 security:current.security,products,archiveCandidates:obsolete,
 summary:{pdfEntries:88,existingIdMatches:products.filter(p=>p.existingId).length,newRecordCandidates:products.filter(p=>!p.existingId).length,archiveCandidates:obsolete.length,countsByCategory:Object.fromEntries(current.categories.map(c=>[c.name,products.filter(p=>p.category===c.name).length])),originalPhotos:products.filter(p=>p.image).length,pdfCrops:products.filter(p=>!p.image).length,webpBytes:products.reduce((n,p)=>n+p.imageAssignment.webpBytes,0),sourceBytes:products.reduce((n,p)=>n+p.imageAssignment.originalBytes,0),reviewEntries:products.filter(p=>p.review.length).length}};
await writeFile(join(root,'docs/complete-menu-reconciliation.json'),JSON.stringify(result,null,2)+'\n');
const money=n=>`PHP ${Number(n).toFixed(2)}`;
const lines=['# Complete PDF menu source review','',
 'Preparation only. The actual website/database still contains the previous 108 products. No import, archival, upload or price approval has executed.','',
 `Source: ${pdf.source}`,`Source SHA-256: ${pdf.sha256}`,'',
 '88 visually transcribed menu entries on 15 scanned pages. Cold Brew flavor representation and signature temperature selection remain unresolved; 88 is a source-entry count, not an approved final sellable-product count.','',
 '| Category | Proposed entries |','| --- | ---: |',
 ...Object.entries(result.summary.countsByCategory).map(([c,n])=>`| ${c} | ${n} |`),'',
 'Category mapping follows explicit coffee/matcha content where the PDF group alone is misleading. All PDF group headings remain attached as source metadata. No navigation changes have been made.','',
 '## All transcribed products','',
 '| Page / PDF group | Product | Source sizes and prices | Existing identity |','| --- | --- | --- | --- |',
 ...products.map(p=>`| ${p.page} / ${p.group} | ${p.name} | ${p.sizes.length?p.sizes.map(s=>`${s.label}: ${money(s.price)}`).join('; '):money(p.price)} | ${p.existingId?'Existing ID retained as candidate':'New record candidate'} |`),'',
 '## Confirmation checklist','',
 'No sweetness choices were printed in the PDF. Do not carry the old blanket development defaults into this import without separate owner verification.','',
 ...products.filter(p=>p.review.length).flatMap(p=>[`### Page ${p.page}: ${p.name}`,'',...p.review.map(r=>`- [ ] ${r}`),'']),
 '## Archival candidates — not executed','',
 'These are not automatic deletions or final identity decisions. Reconcile generic/renamed records and staff edits first. Historical product IDs and all order snapshots must survive.','',
 ...obsolete.map(p=>`- ${p.name}${p.holdForStaffReview?' — existing staff edit or price hold':''}`),'',
 '## Image preparation','',
 `Prepared ${result.summary.originalPhotos} original-photo derivatives and ${result.summary.pdfCrops} PDF photo crops. Total ${result.summary.webpBytes} bytes; every file is WebP and below 1 MiB.`,
 'No AI generation, logo replacement, color alteration or detail synthesis was used. Source crops are not enlarged to invent resolution. All PDF crops remain pending visual/owner approval; some clip plate/background boundaries and are not suitable as large hero photos.',
 'The processed-source byte sum includes complete embedded PDF-page images reused for multiple crops; it is not a valid website bandwidth baseline. No before/after live bandwidth claim is made because no image has been uploaded.',
 'Full per-image source path, original/derivative size, native crop resolution, crop rectangle and SHA-256 are in complete-menu-reconciliation.json.','',
 '## Import status','',...result.blockers.map(x=>`- ${x}`),'',
 'No application API, RLS grant, local allowlist or price-approval trigger has been changed. The preparation script refuses --apply. A protected backup and isolated restore verification are required before any subsequent authorized catalog write.',''];
await writeFile(join(root,'docs/complete-menu-source-review.md'),lines.join('\n'));
// Contact sheets for visual QA of the derivatives, not full-page menu images.
for(let start=0;start<products.length;start+=20){const batch=products.slice(start,start+20),tiles=[];for(let i=0;i<batch.length;i++){
 const p=batch[i],x=(i%4)*300,y=Math.floor(i/4)*300;
 tiles.push({input:await sharp(p.imageAssignment.generatedPath).resize(280,245,{fit:'contain',background:'white'}).png().toBuffer(),left:x+10,top:y});
 const name=p.name.replaceAll('&','&amp;').replaceAll('<','&lt;');
 tiles.push({input:Buffer.from(`<svg width="300" height="50"><rect width="300" height="50" fill="white"/><text x="5" y="19" font-size="12" font-family="Arial">${start+i+1}. ${name}</text><text x="5" y="38" font-size="11" font-family="Arial">${p.imageAssignment.sourceKind} / p${p.page}</text></svg>`),left:x,top:y+245});
 }await sharp({create:{width:1200,height:Math.ceil(batch.length/4)*300,channels:3,background:'white'}}).composite(tiles).png().toFile(join(out,`derivatives-${Math.floor(start/20)+1}.png`));}
assert.equal(hash(await readFile(pdf.source)),pdf.sha256);
for(const p of products)assert.equal(hash(await readFile(p.imageAssignment.sourcePath)),p.imageAssignment.sourceSha256);
console.log(JSON.stringify({security:result.security,...result.summary,originalsUnchanged:true,databaseWrites:0}));
