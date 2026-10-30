// Owner-approved subset planner. No database, upload, publication or execution mode.
import assert from 'node:assert/strict';
import {sha,validateManifest,transferDrafts,PROJECT,cents} from './hosted-draft-transfer.mjs';
import {tablePlan} from './plan-local-menu-initialization.mjs';
export function launchCatalog(sourceBytes,approval){
 const source=validateManifest(JSON.parse(sourceBytes)),sourceHash=sha(sourceBytes);
 const keys=(x,names)=>assert.deepEqual(Object.keys(x).sort(),names.split(' ').sort());
 keys(approval,'version projectRef sourceManifestSha256 products');
 assert.equal(approval.version,1);assert.equal(approval.projectRef,PROJECT);assert.equal(approval.sourceManifestSha256,sourceHash);
 assert(approval.products.length>0&&approval.products.length<=source.products.length);
 const seen=new Set(),selected=[];
 for(const a of approval.products){
  keys(a,'id ownerApproved name categoryId sectionId imageSha256 description available basePrice optionsApproved sizes sweetnessIds');
  assert(!seen.has(a.id));seen.add(a.id);const p=source.products.find(x=>x.product.id===a.id);assert(p,'unknown-product');
  assert.equal(a.ownerApproved,true);assert.equal(a.name,p.product.name);assert.equal(a.categoryId,p.product.category_id);assert.equal(a.sectionId,p.product.menu_section_id);
  assert.equal(a.imageSha256,p.image.sha256);assert.equal(a.description,p.product.description);assert.equal(typeof a.available,'boolean');
  // Amounts are explicit decimal strings. All active size prices require approval.
  assert(typeof a.basePrice==='string'&&cents(a.basePrice)>100,'placeholder-or-missing-price');
  assert.equal(a.optionsApproved,true);assert.equal(a.sizes.length,p.sizes.length);assert.equal(a.sweetnessIds.length,p.sweetness.length);
  assert.equal(new Set(a.sizes.map(x=>x.id)).size,a.sizes.length);assert.equal(new Set(a.sweetnessIds).size,a.sweetnessIds.length);
  for(const v of a.sizes)keys(v,'id price');
  for(const s of p.sizes){const v=a.sizes.find(x=>x.id===s.id);assert(v&&typeof v.price==='string'&&cents(v.price)>100);}
  assert(p.sweetness.every(x=>a.sweetnessIds.includes(x.id)));
  selected.push({candidate:p,ownerDecision:a,target:{catalog_publication_state:'draft',is_available:false,price_is_approved:false},requiredSteps:['AAL2 draft staging','image hash verification','explicit price approval RPC','explicit publication','approved availability']});
 }
 assert(selected.some(x=>x.ownerDecision.available),'no-available-launch-products');
 return {version:1,mode:'OWNER_APPROVED_SUBSET_PROPOSAL_ONLY',projectRef:PROJECT,sourceManifestSha256:sourceHash,approvalSha256:sha(JSON.stringify(approval)),executionApproved:false,checkoutEnabled:false,selected,deferredIds:source.products.filter(x=>!seen.has(x.product.id)).map(x=>x.product.id),tables:tablePlan(8),requiresReviewedSubsetExecutor:true};
}
// Injectable transport only: no live executable entry, credentials or network default.
// Stage reviewed source prices as unapproved drafts; owner prices go through the
// existing version-checked price approval workflow in a separately approved step.
export async function stageLaunchCatalog(sourceBytes,approval,transport,progress){
 const plan=launchCatalog(sourceBytes,approval);
 return transferDrafts(JSON.parse(sourceBytes),transport,progress,plan.selected.map(x=>x.candidate.product.id));
}
export function tableQrRoutes(origin,rows){
 const url=new URL(origin);assert(url.protocol==='https:'&&url.origin===origin&&!url.username&&!url.password);
 assert.equal(rows.length,8);assert.deepEqual(rows.map(x=>x.table_number).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8]);
 const seen=new Set();return rows.map(t=>{assert(t.is_active===true&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(t.qr_identifier)&&!seen.has(t.qr_identifier));seen.add(t.qr_identifier);return {table:t.table_number,url:origin+'/menu?qr='+t.qr_identifier};});
}
