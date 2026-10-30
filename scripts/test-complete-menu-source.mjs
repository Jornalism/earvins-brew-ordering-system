// Offline source/derivative tests only. No accounts, DB writes or HTTP mutations.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {menuSource} from './complete-menu-source.mjs';
const root=new URL('../',import.meta.url);
const load=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
test('all 15 pages and 88 distinct source entries are represented',()=>{
 assert.equal(menuSource.length,88);assert.equal(new Set(menuSource.map(p=>p.sourceKey)).size,88);
 assert.deepEqual([...new Set(menuSource.map(p=>p.page))].sort((a,b)=>a-b),Array.from({length:15},(_,i)=>i+1));
 assert.equal(new Set(menuSource.map(p=>`${p.group}:${p.temperature||''}:${p.name}`)).size,88);
});
test('38 foods have no drink sizes; all 50 drink entries have source-specific prices',()=>{
 assert.equal(menuSource.filter(p=>!p.sizes.length).length,38);
 assert.equal(menuSource.filter(p=>p.sizes.length===2).length,50);
 for(const p of menuSource){assert(Number.isInteger(p.price)&&p.price>1);for(const s of p.sizes)assert(s.price>1&&Number.isInteger(s.price));assert.equal(p.sweetness,null);}
 const hot=menuSource.filter(p=>p.group==='Hot Coffee');assert.equal(hot.length,11);assert(hot.every(p=>p.sizes.map(s=>s.label).join(',')==='8oz,12oz'));
});
test('unusual PDF sizes, flavors and unsupported temperature choices are not guessed',()=>{
 assert.deepEqual(menuSource.find(p=>p.name==='Peach Mango Soda').sizes,[{label:'8oz',price:50},{label:'12oz',price:70}]);
 assert.deepEqual(menuSource.find(p=>p.name==='The Super Charged').sizes,[{label:'12oz',price:150},{label:'22oz',price:165}]);
 assert.deepEqual(menuSource.find(p=>p.name==='Cold Brew').flavors,['Hazelnut','Vanilla','Almond']);
 assert(menuSource.find(p=>p.name==='Earvin’s Brew').review.length);
});
test('reconciliation is blocked before writes, retains IDs and does not approve prices',async()=>{
 const m=await load('docs/complete-menu-reconciliation.json');assert.equal(m.mode,'plan-only-blocked-before-database-writes');
 assert.equal(m.products.length,88);assert.equal(new Set(m.products.map(p=>p.id)).size,88);assert.equal(new Set(m.products.map(p=>p.slug)).size,88);
 assert(m.products.every(p=>!p.priceApproved&&!p.productionCheckoutAllowed));assert(m.products.filter(p=>p.existingId).every(p=>p.existingId===p.id));
 assert.equal(m.security.authenticated_can_register_local_products,false);assert.equal(m.security.authenticated_can_update_provenance,false);
 assert(m.archiveCandidates.every(p=>p.action==='archive-candidate-not-executed'));
});
test('all 88 WebP derivatives decode, remain within 1 MiB and preserve their sources',async()=>{
 const m=await load('docs/complete-menu-reconciliation.json');assert.equal(digest(await readFile(m.source)),m.sourceSha256);
 for(const p of m.products){const i=p.imageAssignment,b=await readFile(i.generatedPath),meta=await sharp(b).metadata();assert.equal(meta.format,'webp');assert(b.length<=1048576);assert.equal(digest(b),i.sha256);assert.equal(digest(await readFile(i.sourcePath)),i.sourceSha256);if(i.sourceKind==='pdf-photo-crop')assert.equal(i.displayReview,'pending');}
});
