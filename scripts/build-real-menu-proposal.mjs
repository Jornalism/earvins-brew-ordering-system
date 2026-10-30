// Offline artifact generator, not a database seeder. No environment/network reads.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
const root=resolve(import.meta.dirname,'..');
const load=path=>readFile(join(root,path),'utf8').then(JSON.parse);
const inventory=await load('generated-assets/menu-review/source-inventory.json');
const primaryRoot='C:\\Users\\nico\\Downloads\\grab menu all images\\grab menu images';
// Preserve the prior 98-candidate proposal once for an exact audit comparison.
let baseline;
try { baseline=await load('docs/real-menu-catalog-proposal-phase4b2.json'); }
catch(error){
  if(error.code!=='ENOENT')throw error;
  baseline=await load('docs/real-menu-catalog-proposal.json');
  if(baseline.phase!=='4B.2')throw Error('Missing original 4B.2 baseline');
  await writeFile(join(root,'docs/real-menu-catalog-proposal-phase4b2.json'),JSON.stringify(baseline,null,2)+'\n',{flag:'wx'});
}
const previous=await load('docs/local-catalog-mapping.json');
const review=(await readFile(join(root,'docs/menu-visual-review.tsv'),'utf8')).trim().split(/\r?\n/).slice(1).map(line=>line.split('\t'));
const ns=previous.namespace;
function uuid(key){const b=createHash('sha1').update(Buffer.from(ns.replaceAll('-',''),'hex')).update(key).digest().subarray(0,16);b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;const x=b.toString('hex');return `${x.slice(0,8)}-${x.slice(8,12)}-${x.slice(12,16)}-${x.slice(16,20)}-${x.slice(20)}`;}
const aliases={'butter-croissant':'croissant','grilled-ham-cheese':'ham-sandwich'};
const screenshot='references/FinalOriginalcustomerDesign.png';
const admin='references/FinalOriginaladminDesign.png';
const fact=(value,source,context)=>({value,source,context,productionApproved:false});
const evidence={
  'vietnamese-coffee':{prices:[fact(120,screenshot,'Menu base price; size 16oz shown at 120'),fact(150,'references/reference design.pdf#page=1','Repeated layout sample menu price; no size printed')],sizes:[fact({label:'16oz',price:120},screenshot,'Product customization; PDF page 2 and ZIP User.png agree'),fact({label:'22oz',price:150},screenshot,'Product customization; PDF page 2 agrees')],sweetness:[fact(['Original','Less Sweet','Sweeter'],screenshot,'Explicit customization choices; PDF page 2 agrees')],description:[fact('Rich coffee, smooth and bold.',screenshot,'Menu row')]},
  'iced-matcha':{prices:[fact(140,screenshot,'Menu row'),fact(150,screenshot,'Cart/order snapshot explicitly shows 22oz')],sizes:[fact({label:'22oz',price:150},screenshot,'Order/cart example, not a complete options list')],sweetness:[fact('Original',screenshot,'Selected value in example order, not a complete choices list')],description:[fact('Smooth and earthy.',screenshot,'Menu row')]},
  'butter-croissant':{prices:[fact(90,screenshot,'Named Croissant in menu; Butter Croissant photo pairing provisional')],description:[fact('Buttery and flaky.',screenshot,'Croissant row')]},
  'blueberry-muffin':{prices:[fact(95,screenshot,'Menu row')],description:[fact('Moist and flavorful.',screenshot,'Menu row')]},
  'grilled-ham-cheese':{prices:[fact(150,screenshot,'Named Ham Sandwich; same as admin product row, exact recipe/photo pairing unresolved')],description:[fact('Classic and satisfying.',screenshot,'Ham Sandwich row; demo wording differs')]},
  'chocolate-muffin':{prices:[fact(95,admin,'Product Management row; source-photo name pairing needs confirmation')]},
};
const used=new Set();
const products=review.map(([ids,slug,name,category,observation])=>{
  const records=ids.split(',').map(id=>{if(used.has(id))throw Error('Repeated review ID');used.add(id);const s=inventory.representatives.find(x=>x.reviewId===id);if(!s)throw Error('Unknown review ID');const conversion=inventory.conversions.find(x=>x.reviewId===id);return {reviewId:id,path:s.path,filename:s.filename,sha256:s.sha256,pixelHash:s.pixelHash,alternateCopies:inventory.sources.filter(x=>x.pixelHash===s.pixelHash).map(x=>x.path),webpPath:conversion.target,visualAssignmentApproved:false};});
  const legacy=aliases[slug]||slug,old=previous.products.find(p=>p.frontendId===legacy);
  const e=evidence[slug]||{};
  return {slug,id:old?.databaseId||uuid('product:'+slug),frontendAlias:old?.frontendId||null,
    name:{proposed:name,provenance:'Filename normalization plus visual review; design naming differences recorded separately',approved:false},
    category:{proposed:category,id:previous.categories.find(c=>c.name===category).id,provenance:'Existing category family plus visual/filename inference, not a printed category assignment',approved:false},
    currency:'PHP',price:{approvedValue:null,observations:e.prices||[]},sizes:{approvedValue:null,observations:e.sizes||[]},sweetness:{approvedValue:null,observations:e.sweetness||[]},description:{approvedValue:null,observations:e.description||[]},availability:{approvedValue:null,observations:old?[fact({soldOut:!!old.sourceSnapshot.soldOut,archived:!!old.sourceSnapshot.archived},'src/lib/menu.ts','Demo state only; photos do not establish stock')]:[]},
    visualObservation:observation,images:records,duplicateGrouping:'Manual tentative grouping; exact duplicate copies retained as aliases, no product duplicated solely for another picture',
    demoSnapshot:old?.sourceSnapshot||null,unresolved:['Owner approval of exact identity, category, price, stock and image selection required','No selectable options inferred from toppings or cup appearance'],importReady:false};
});
if(used.size!==inventory.representatives.length)throw Error('Unreviewed image');
products.push({slug:'pasta',id:uuid('product:pasta'),frontendAlias:null,name:{proposed:'Pasta',provenance:screenshot,approved:false},category:{proposed:'Pasta',id:previous.categories.find(c=>c.name==='Pasta').id,provenance:'Design menu generic pasta label, recipe unspecified',approved:false},currency:'PHP',price:{approvedValue:null,observations:[fact(180,screenshot,'Menu row; admin Product Management agrees'),fact(150,admin,'Cancelled-history one-item Pasta total; inconsistent sample, not approved unit price')]},sizes:{approvedValue:null,observations:[]},sweetness:{approvedValue:null,observations:[]},description:{approvedValue:null,observations:[fact('Rich and savory.',screenshot,'Menu row')]},availability:{approvedValue:null,observations:[fact('Sold Out',admin,'Product Management screenshot only')]},visualObservation:'Pasta bowl appears in design screenshot, but no standalone matching source photo was found.',images:[],duplicateGrouping:'Design-only candidate, not created for each repeated order',demoSnapshot:null,unresolved:['Exact dish/recipe/name and current price required','Original standalone image required; do not crop a UI sample into a product photo'],importReady:false});
// Phase 4B.3: the complete primary collection determines membership, NOT the
// eight mocks or a design-only dish. Bad/unnamed images are evidence, not SKUs.
const quarantineReasons={
  P024:'Filename says Cookies and Cream Croffle but the image shows an iced drink. Product identity Unverified; no croffle assignment.',
  P099:'Filename says Red Velvet Muffin but image looks like a dark berry muffin. Identity Unverified; do not assign to Red Muffin or Blueberry Muffin.',
  P111:'Untitled design.png depicts a hot foamy drink. Name Unverified; do not assume it is the same SKU as Hot Cappuccino.'
};
const excluded=products.filter(p=>['pasta','cookies-cream-croffle'].includes(p.slug)).map(p=>({id:p.id,slug:p.slug,previousName:p.name.proposed,reason:p.slug==='pasta'?'Design-only example; not represented by a verified image/name in the primary menu folder':'Filename/photo mismatch; Croffle identity not established',importReady:false}));
const candidates=products.filter(p=>!excluded.some(e=>e.id===p.id));
const renames={'vietnamese-coffee':'Iced Vietnamese Latte','iced-matcha':'Iced Matcha Latte','red-velvet-muffin':'Red Muffin'};
const special={
  'banana-muffin':'Banana Muffin / Walnut Muffin: identical pixels have conflicting filenames; approve one exact identity or explain separate SKUs.',
  'banana-walnut-muffin':'Confirm this is a separate product from the banana/walnut duplicate image.',
  'biscoff-milk':'Source filename says biscoff mik; confirm Milk spelling, recipe and coffee/noncoffee category.',
  'red-velvet-muffin':'Red Muffin is the primary filename-based name; Red Velvet flavor is Unverified. P099 is quarantined, not an assigned alternate.',
  'hot-cappuccino':'Only the named cappuccino photo is assigned; unnamed P111 has been removed from the group.',
  'hazelnut-latte':'Hot serving suggested by paper cup; confirm exact name and whether separate from Iced Hazelnut Latte.',
  'hot-matcha-latte':'Hot serving inferred from cup, not explicit in filename; confirm Matcha Latte name and serving.',
  'strawberry-muffin':'Source filename only says strawberry; muffin type inferred visually. Confirm exact name.',
  'ube-white-chocolate-cookie':'Source filename only says ube white choco; Cookie type inferred visually. Confirm exact name.',
  'ube-latte':'Confirm coffee content and distinction from Ube Milk.',
  'ube-milk':'Confirm distinction from Ube Latte; photo does not establish stock or sweetness choices.',
  'chocolate-muffin':'Confirm Chocolate Muffin and Double Chocolate Muffin are separate recipes/SKUs.',
  'double-chocolate-muffin':'Confirm distinct from Chocolate Muffin.',
  'blended-coffee-jelly':'Confirm blended and unblended Coffee Jelly are separate SKUs, rather than an option.',
  'iced-coffee-jelly':'Confirm distinction from Blended Coffee Jelly.',
  'grilled-ham-cheese':'Primary filename says grilled ham and cheese; do not silently substitute the design Ham Sandwich name/recipe.',
  'vietnamese-coffee':'Primary filename says iced vietnamese latte; confirm whether this is the same recipe as design/demo Vietnamese Coffee.',
  'iced-matcha':'Primary filename says Iced Matcha Latte; retain demo alias only for reconciliation, not approval.',
  'nutty-choco-frost':'Coffee content is not established; confirm category.',
  'java-chip-frost':'Confirm coffee content/category rather than assume from Java name.',
  'dark-mocha-frost':'Confirm coffee content/category rather than assume from Mocha name.'
};
for(const p of candidates){
  p.images=p.images.filter(i=>!quarantineReasons[i.reviewId]);
  for(const image of p.images){
    const primary=inventory.sources.find(s=>s.pixelHash===image.pixelHash&&s.path.startsWith(primaryRoot+'\\'));
    if(!primary)throw Error('Missing primary image');
    image.path=primary.path;image.filename=primary.filename;image.sha256=primary.sha256;
    image.assignmentStatus=p.images.length>1?'Proposed alternate; confirm standard presentation':'Proposed product image; owner approval pending';
  }
  if(renames[p.slug]){p.name.previousDesignOrReviewName=p.name.proposed;p.name.proposed=renames[p.slug];}
  p.name.provenance='Primary grab menu images filenames + visually reviewed product content; not a design/mock-derived SKU';
  p.name.status='Proposed - exact display name requires confirmation';
  if(special[p.slug])p.unresolved.unshift(special[p.slug]);
  p.identityStatus=special[p.slug]?'Unverified - specific confirmation required':'Proposed from primary filename and image';
  for(const field of ['price','sizes','sweetness','description','availability']){
    p[field].status='Unverified';
    p[field].observations=p[field].observations.map(o=>({...o,authority:'Historical design/demo observation only; not current primary-menu data'}));
  }
  p.imageSelection={proposedPrimaryReviewId:p.images[0].reviewId,ownerApproved:false};
  p.enabled=false;
}
const quarantinedImages=inventory.representatives.filter(s=>quarantineReasons[s.reviewId]).map(s=>{
  const primary=inventory.sources.find(x=>x.pixelHash===s.pixelHash&&x.path.startsWith(primaryRoot+'\\'));
  return {reviewId:s.reviewId,path:primary.path,filename:primary.filename,sha256:primary.sha256,reason:quarantineReasons[s.reviewId],assignedProductId:null,webpPath:inventory.conversions.find(c=>c.reviewId===s.reviewId).target};
});
const primaryFiles=[],subfolders=[];
async function discover(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,e.name);if(e.isSymbolicLink())throw Error('Review symbolic links explicitly');if(e.isDirectory()){subfolders.push(path);await discover(path);}else if(e.isFile()){
  const bytes=await readFile(path),hash=createHash('sha256').update(bytes).digest('hex');
  const original=inventory.sources.find(s=>s.path===path);if(!original||original.sha256!==hash)throw Error('Primary collection changed; review new source before regeneration');
  const product=candidates.find(p=>p.images.some(i=>i.pixelHash===original.pixelHash));
  const quarantine=quarantinedImages.find(q=>q.sha256===hash);
  primaryFiles.push({path,filename:e.name,sha256:hash,pixelHash:original.pixelHash||null,classification:product?'product-image':quarantine?'unassigned-product-photo':'non-image-metadata',candidateId:product?.id||null,reviewId:product?.images.find(i=>i.pixelHash===original.pixelHash)?.reviewId||quarantine?.reviewId||null});
}}}
await discover(primaryRoot);
const firstPixel=new Map();
for(const file of primaryFiles){
  file.duplicateOf=file.pixelHash?(firstPixel.get(file.pixelHash)||null):null;
  file.disposition=!file.pixelHash?'ignored-non-image-metadata':file.duplicateOf?'exact-duplicate-copy':file.candidateId?'proposed-product-photo':'unassigned-product-photo';
  if(file.pixelHash&&!firstPixel.has(file.pixelHash))firstPixel.set(file.pixelHash,file.path);
}
const preservation={};
for(const c of inventory.conversions)preservation[c.reviewId]={path:c.target,sha256:createHash('sha256').update(await readFile(c.target)).digest('hex')};
const result={version:2,phase:'4B.3',status:'unapproved-primary-menu-review-only',namespace:ns,pricesApproved:false,sources:{primaryRoot,primaryRole:'Complete product menu image collection per owner clarification; authoritative for collection membership, not missing prices',subfolders,inventory:'generated-assets/menu-review/source-inventory.json',visualReview:'docs/menu-visual-review.tsv',designs:[screenshot,admin,'references/reference design.pdf',"references/Earvin's Brew - Order System (1).zip"],designRole:'Historical layout/sample data, never an official current price list',warning:'All primary product images reviewed; missing prices, sizes, sweetness, descriptions and stock remain Unverified.',classificationSummary:{imageFiles:118,distinctImageContents:114,duplicateCopies:4,assignedDistinctImages:111,unassignedDistinctImages:3,promotionalOnlyImages:0,unrelatedImages:0,ignoredMetadata:1}},categories:previous.categories.map(c=>({...c,approved:false})),products:candidates,excludedPreviousCandidates:excluded,quarantinedImages,primaryFiles,webpPreservation:preservation,comparison:baseline.products.map(p=>({id:p.id,slug:p.slug,previousName:p.name.proposed,currentName:candidates.find(c=>c.id===p.id)?.name.proposed||null,disposition:candidates.some(c=>c.id===p.id)?'retained-candidate':'excluded-pending-confirmation'}))};
await writeFile(join(root,'docs/real-menu-catalog-proposal.json'),JSON.stringify(result,null,2)+'\n');
const grouped=previous.categories.map(c=>{const ps=candidates.filter(p=>p.category.id===c.id);return `## ${c.name} (${ps.length})\n\n${ps.length?ps.map(p=>`- ${p.name.proposed} — ${p.images.map(i=>i.reviewId+': '+i.filename).join('; ')}${special[p.slug]?' **[Confirm identity]**':''}`).join('\n'):'No product identified in the primary collection. Category retained; do not invent a product.'}\n`;}).join('\n');
await writeFile(join(root,'docs/complete-menu-product-list.md'),`# Complete primary-menu proposed list - Phase 4B.3\n\nPrimary source: ${primaryRoot}. All ${candidates.length} listed entries are proposed, disabled and not imported. Names/categories/image choices require owner review. Prices, sizes, sweetness, descriptions and stock are **Unverified**; older design observations are not current approvals. Image IDs refer to the preserved contact sheets; exact source paths and all duplicate aliases are in the JSON proposal.\n\n${grouped}\n## Unassigned product photos (not additional named SKUs)\n\n${quarantinedImages.map(q=>`- ${q.reviewId} / ${q.filename}: ${q.reason}`).join('\n')}\n\n## Removed from previous 98-candidate count\n\n${excluded.map(e=>`- ${e.previousName}: ${e.reason}`).join('\n')}\n`);
const checklist=candidates.map(p=>`- [ ] **${p.name.proposed}** (\`${p.slug}\`, ${p.images.map(i=>i.reviewId).join(', ')}): approve exact name/category, image choice, PHP unit/size prices, supported options or explicit none, current availability; approve description or explicitly omit.${special[p.slug]?' **Specific issue:** '+special[p.slug]:''}`).join('\n');
await writeFile(join(root,'docs/menu-owner-confirmation-checklist.md'),`# Owner confirmation checklist - Phase 4B.3\n\nNo checkbox is preapproved. Existing demo/PDF values are not accepted as current menu prices. Confirmation authorizes data decisions only; actual initialization still requires separate approval.\n\n## Product-by-product (${candidates.length})\n\n${checklist}\n\n## Unassigned/excluded decisions\n\n${quarantinedImages.map(q=>`- [ ] ${q.reviewId} / ${q.filename}: identify the actual product, assign to a confirmed existing product or mark unused; do not invent a new SKU. ${q.reason}`).join('\n')}\n- [ ] Confirm whether Cookies and Cream Croffle is actually sold; supply a matching photo/name if yes.\n- [ ] Confirm whether Pasta is actually sold and provide exact dish details and a primary-source image before adding it.\n- [ ] Resolve Banana Muffin / Walnut Muffin identical-photo aliases; approve separate products only with explicit distinct identity evidence.\n- [ ] Review photo-grouping decisions (whipped/no-whip versions, updated cookies and compressed copies); choose one standard presentation without inventing add-ons.\n- [ ] Keep eight configurable table numbers and database-generated QR defaults; no seating capacity assumed, no records or printable QRs created.\n- [ ] Separately approve local initialization only after required product data is complete.\n`);
console.log(JSON.stringify({candidateProducts:candidates.length,previousCandidates:baseline.products.length,excluded:excluded.length,quarantinedImages:quarantinedImages.length,primaryImageFiles:primaryFiles.filter(f=>f.pixelHash).length,nestedFolders:subfolders.length,preservedWebp:Object.keys(preservation).length,importReady:0,databaseWrites:0,categoryCounts:Object.fromEntries(previous.categories.map(c=>[c.name,candidates.filter(p=>p.category.id===c.id).length]))}));
