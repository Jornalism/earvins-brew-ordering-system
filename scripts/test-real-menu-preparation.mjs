// Offline tests: never initialize database records or read credentials.
import { readFile, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { tablePlan, catalogPlan } from './plan-local-menu-initialization.mjs';
const root=resolve(import.meta.dirname,'..'),load=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const source=await load('generated-assets/menu-review/source-inventory.json'),catalog=await load('docs/real-menu-catalog-proposal.json'),tables=await load('docs/local-test-table-plan.json'),old=await load('docs/local-catalog-mapping.json');
let passed=0;const check=(label,fn)=>{fn();passed++;console.log('PASS '+label);};
check('96 primary-source candidates disabled; previous 98 not assumed sellable',()=>{assert.equal(catalog.phase,'4B.3');assert.equal(catalog.products.length,96);assert(catalog.products.every(p=>!p.importReady&&!p.enabled&&p.price.approvedValue===null));assert.equal(catalog.comparison.length,98);assert.equal(catalog.excludedPreviousCandidates.length,2);});
check('114 unique photo contents accounted for: 111 assigned, 3 quarantined',()=>{const assigned=catalog.products.flatMap(p=>p.images.map(i=>i.reviewId));assert.equal(assigned.length,111);const ids=[...assigned,...catalog.quarantinedImages.map(i=>i.reviewId)];assert.equal(ids.length,114);assert.equal(new Set(ids).size,114);});
check('stable distinct identities and all 8 legacy mappings retained',()=>{assert.equal(new Set(catalog.products.map(p=>p.id)).size,96);assert.equal(new Set(catalog.products.map(p=>p.slug)).size,96);for(const p of old.products)assert.equal(catalog.products.find(x=>x.frontendAlias===p.frontendId).id,p.databaseId);});
check('7 categories, explicit PHP currency, unknown fields explicitly Unverified',()=>{assert.equal(catalog.categories.length,7);for(const p of catalog.products){assert(catalog.categories.some(c=>c.id===p.category.id));assert.equal(p.currency,'PHP');for(const field of ['price','sizes','sweetness','description','availability']){assert.equal(p[field].approvedValue,null);assert.equal(p[field].status,'Unverified');assert(p[field].observations.every(o=>o.authority.includes('Historical')));}}assert.equal(catalog.products.filter(p=>p.price.observations.length).length,6);});
check('historical sample conflicts retained, Pasta excluded from primary catalog',()=>{assert.deepEqual(catalog.products.find(p=>p.slug==='vietnamese-coffee').price.observations.map(o=>o.value),[120,150]);assert(!catalog.products.some(p=>p.slug==='pasta'));assert(catalog.excludedPreviousCandidates.some(p=>p.slug==='pasta'));});
check('wrong/unnamed photos cannot be assigned as ordinary product images',()=>{assert.deepEqual(catalog.quarantinedImages.map(i=>i.reviewId),['P024','P099','P111']);assert(catalog.quarantinedImages.every(q=>q.assignedProductId===null));assert(!catalog.products.some(p=>p.slug==='cookies-cream-croffle'));assert.equal(catalog.products.find(p=>p.slug==='red-velvet-muffin').name.proposed,'Red Muffin');});
check('complete primary collection covered, including four duplicate-file aliases',()=>{assert.equal(catalog.primaryFiles.filter(f=>f.pixelHash).length,118);assert.equal(new Set(catalog.primaryFiles.filter(f=>f.pixelHash).map(f=>f.pixelHash)).size,114);assert.equal(catalog.primaryFiles.filter(f=>f.disposition==='exact-duplicate-copy').length,4);assert.equal(catalog.primaryFiles.filter(f=>!f.pixelHash).length,1);assert.equal(catalog.sources.subfolders.length,0);for(const p of catalog.products)assert(p.images.every(i=>i.path.startsWith(catalog.sources.primaryRoot+'\\')));});
check('unapproved catalog import blocked for every candidate',()=>assert(catalogPlan(catalog.products).every(p=>p.action==='blocked-unapproved-source')));
check('duplicate proposed identity refused',()=>assert.throws(()=>catalogPlan([catalog.products[0],catalog.products[0]])));
check('existing UUID/slug conflict refused',()=>assert.equal(catalogPlan([catalog.products[0]],[{id:catalog.products[0].id,slug:'different'}])[0].action,'refuse-identity-conflict'));
check('pure plan safely repeats without database writes',()=>assert.deepEqual(catalogPlan(catalog.products),catalogPlan(catalog.products)));
check('eight configured tables, no seats or caller-supplied UUID/QR token',()=>{assert.deepEqual(tables.tableNumbers,[1,2,3,4,5,6,7,8]);for(const p of tablePlan(8)){assert.deepEqual(Object.keys(p.insertColumns),['table_number','is_active']);assert.equal(p.qr,'database-default-only');}});
check('existing QR and deactivated state preserved on retries',()=>{const existing={table_number:5,id:'existing-id',qr_identifier:'database-generated-existing',is_active:false};const plan=tablePlan(8,[existing]);assert.equal(plan[4].action,'preserve');assert.deepEqual(plan[4].existing,existing);});
check('configurable table additions, invalid counts rejected',()=>{assert.equal(tablePlan(10).length,10);for(const count of [0,-1,1.5,10000,NaN])assert.throws(()=>tablePlan(count));});
check('write mode explicitly refused',()=>{const run=spawnSync(process.execPath,['scripts/plan-local-menu-initialization.mjs','--apply'],{cwd:root,encoding:'utf8'});assert.equal(run.status,2);assert(run.stderr.includes('REFUSED'));});
for(const s of source.sources){try{assert.equal(createHash('sha256').update(await readFile(s.path)).digest('hex'),s.sha256);}catch(e){if(e.code==='ENOENT'&&s.path.endsWith('\\.DS_Store'))console.log('NOTE historical .DS_Store metadata is absent; no product image skipped');else throw e;}}
console.log('PASS all inventoried source image hashes unchanged (absent .DS_Store metadata noted above)');passed++;
let minPsnr=Infinity,worst=null;
for(const c of source.conversions){
  assert.equal((await stat(c.target)).size,c.bytes);assert(c.bytes<=1048576);
  assert.equal(createHash('sha256').update(await readFile(c.target)).digest('hex'),catalog.webpPreservation[c.reviewId].sha256);
  const meta=await sharp(c.target).metadata(),original=await sharp(c.sourcePath).metadata();assert.equal(meta.format,'webp');
  const rotated=original.orientation>=5;assert.equal(meta.width,rotated?original.height:original.width);assert.equal(meta.height,rotated?original.width:original.height);
  // Compare visible pixels on the approved white menu background. Hidden RGB
  // under fully transparent pixels is not a visible compression difference.
  const a=await sharp(c.sourcePath).rotate().flatten({background:'white'}).resize(256,256,{fit:'inside'}).raw().toBuffer(),b=await sharp(c.target).flatten({background:'white'}).resize(256,256,{fit:'inside'}).raw().toBuffer();
  assert.equal(a.length,b.length);let sum=0;for(let i=0;i<a.length;i++)sum+=(a[i]-b[i])**2;
  const psnr=sum?10*Math.log10(255**2/(sum/a.length)):Infinity;assert(psnr>=35,'Visible thumbnail conversion difference requires review');if(psnr<minPsnr){minPsnr=psnr;worst=c.reviewId;}
}
for(const id of ['P034','P093']){
  const c=source.conversions.find(x=>x.reviewId===id);
  const tiles=await Promise.all([c.sourcePath,c.target].map(p=>sharp(p).rotate().flatten({background:'white'}).resize(500,650,{fit:'contain',background:'white'}).png().toBuffer()));
  await sharp({create:{width:1000,height:650,channels:3,background:'white'}}).composite(tiles.map((input,i)=>({input,left:i*500,top:0}))).png().toFile(join(root,`generated-assets/menu-review/quality-${id}.png`));
}
console.log('PASS 114 WebP copies decode, retain dimensions and meet 1 MiB cap');passed++;
console.log(JSON.stringify({checksPassed:passed,thumbnailPsnrMinimumDb:Number(minPsnr.toFixed(2)),worstImage:worst,visualQuality:'Largest derivative and fine-branding samples visually reviewed; final image assignment/owner approval still pending',databaseWrites:0}));
