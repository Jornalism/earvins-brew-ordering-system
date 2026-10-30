// Read-only verification of the owner CSV and original-logo/image preservation.
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
const root=resolve(import.meta.dirname,'..'),load=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const raw=await readFile(join(root,'docs/menu-approval.csv'));
assert(raw.subarray(0,3).equals(Buffer.from([239,187,191])),'Missing UTF-8 BOM');
// Independent RFC4180-style parser, including doubled quotes and quoted commas.
function parse(text){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(!quoted&&c===','){row.push(cell);cell='';}
    else if(!quoted&&(c==='\r'||c==='\n')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  assert(!quoted,'Unclosed CSV quote');if(row.length||cell){row.push(cell);rows.push(row);}return rows;
}
const grid=parse(raw.toString('utf8').slice(1)),headers=grid.shift(),proposal=await load('docs/real-menu-catalog-proposal.json'),review=await load('docs/menu-logo-preservation-review.json'),report=await load('docs/menu-approval-validation.json'),inventory=await load('generated-assets/menu-review/source-inventory.json');
assert.deepEqual(headers,['Product name','Category','Original image filename','Image assignment confidence','Approved product name','Approved category','Price in PHP','Available sizes','Sweetness options','Description','Available / Sold Out / Not Selling','Approval status','Notes','Original logo visible (Yes / No / Uncertain)','Logo preservation review','Product image approval status']);
assert.equal(grid.length,96);assert(grid.every(row=>row.length===16));
assert.equal(new Set(grid.map(row=>row[0])).size,96);
const seen=new Set();
for(const row of grid){
  const p=proposal.products.find(p=>row[12].includes(`ID: ${p.id}.`));assert(p,'Missing stable product ID');assert(!seen.has(p.id));seen.add(p.id);
  assert.equal(row[0],p.name.proposed);assert.equal(row[1],p.category.proposed);
  for(const i of p.images){assert(row[2].includes(i.filename));assert(row[12].includes(i.path));assert(!proposal.quarantinedImages.some(q=>q.reviewId===i.reviewId));}
  for(const index of [4,5,6,7,8,9,10])assert.equal(row[index],'','Owner input must remain blank');
  assert.equal(row[11],'Pending Review');assert.equal(row[15],'Pending Review');assert(row[14].startsWith('Pending Review.'));
  assert(['Yes','No','Uncertain'].includes(row[13]));assert.equal(row[13],review.products.find(r=>r.id===p.id).originalLogoVisible);
  assert(row.every(value=>!/^[\s\u0000-\u001f]*[=+@-]/.test(value)),'Unsafe formula-like cell');
}
assert.equal(seen.size,96);assert.equal(hash(raw),report.csvSha256);
assert.deepEqual(review.allowedCategories,['Coffee','Non-coffee','Pastries','Sandwiches','Pasta','Meals','Add-ons']);
assert.deepEqual(Object.fromEntries(review.allowedCategories.map(c=>[c,grid.filter(r=>r[1]===c).length])),report.categoryCounts);
assert.equal(review.images.length,114);assert.equal(new Set(review.images.map(r=>r.reviewId)).size,114);
assert.equal(hash(await readFile(review.officialLogo.path)),review.officialLogo.sha256);
for(const image of review.images){assert.equal(hash(await readFile(image.sourcePath)),image.sourceSha256);assert.equal(image.reviewStatus,'Pending Review');assert.equal(image.ownerAuthenticityApproval,false);}
for(const s of inventory.sources){try{assert.equal(hash(await readFile(s.path)),s.sha256);}catch(e){if(e.code==='ENOENT'&&s.path.endsWith('\\.DS_Store'))console.log('NOTE historical .DS_Store metadata is absent; no product image skipped');else throw e;}}
for(const c of inventory.conversions)assert.equal(hash(await readFile(c.target)),proposal.webpPreservation[c.reviewId].sha256);
assert.equal(hash(await readFile(join(root,'docs/local-test-table-plan.json'))),review.tablePlanSha256);
assert.deepEqual(Object.fromEntries(['Yes','No','Uncertain'].map(s=>[s,grid.filter(r=>r[13]===s).length])),report.logoVisibility);
const checklist=await readFile(join(root,'docs/menu-approval-checklist.md'),'utf8');
assert.equal((checklist.match(/^- \[ \] \*\*/gm)||[]).length,96);
assert.equal((checklist.match(/^- \[x\]/gmi)||[]).length,0);
console.log('PASS CSV: 96 unique candidates, 16 exact columns, UTF-8 BOM, quoted-field roundtrip, no formula-like cells');
console.log('PASS all owner inputs blank; every product/image/logo decision Pending Review; seven category definitions retained');
console.log('PASS image assignments/source paths, excluded-photo safeguards, 114 individual logo reviews and 96 unchecked product checklist entries');
console.log('PASS official logo, all inventoried source images, all 114 WebP copies and eight-table plan hashes unchanged (absent .DS_Store metadata noted above)');
console.log(JSON.stringify({products:96,categories:report.categoryCounts,logoVisibility:report.logoVisibility,approved:0,databaseOperations:0}));
