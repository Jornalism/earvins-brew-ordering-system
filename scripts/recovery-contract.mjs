// Pure offline verification. No connection, export, restore or filesystem capability.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export const REQUIRED_RECOVERY_GROUPS=Object.freeze(['schema-migrations-rls-functions','orders-items-customizations-status-refunds','products-categories-options-publication-approvals','tables-qr-mappings','queues-and-request-idempotency','private-security-settings-audits','auth-identity-dependencies','storage-image-metadata-and-bytes']);
// Reviewable plan only. The synthetic restore uses postgres as its normalized
// owner. This deliberately refuses every other role/ACL change; no live repair.
export function fixtureSequenceOwnerPlan(source,target){
 assert.equal(source.length,target.length);const statements=[];
 for(const a of source){const z=target.find(x=>x.schema===a.schema&&x.name===a.name);assert(z&&a.rls===z.rls);
  if(JSON.stringify(a.acl)===JSON.stringify(z.acl))continue;
  assert(['public','private'].includes(a.schema)&&/^[a-z_]+_seq$/.test(a.name));
  const owner=g=>g[0]==='postgres'&&g[1]==='postgres',canonical=g=>JSON.stringify([...g].sort((x,y)=>JSON.stringify(x).localeCompare(JSON.stringify(y))));
  assert.equal(canonical(a.acl.filter(g=>!owner(g))),canonical(z.acl.filter(g=>!owner(g))),'NONOWNER_ACL_DRIFT');
  const aa=a.acl.filter(owner),zz=z.acl.filter(owner);assert(aa.every(g=>g[3]===false)&&zz.every(g=>g[3]===false));
  assert.deepEqual(aa.map(g=>g[2]).sort(),['SELECT','UPDATE','USAGE']);assert(zz.every(g=>aa.some(x=>x[2]===g[2])));
  const missing=aa.filter(g=>!zz.some(x=>x[2]===g[2])).map(g=>g[2]);assert(missing.length>0);
  statements.push(`GRANT ${missing.join(',')} ON SEQUENCE "${a.schema}"."${a.name}" TO "postgres";`);
 }
 return {mode:'DISPOSABLE_FIXTURE_OWNER_NORMALIZATION_ONLY',sourceSha256:digest(JSON.stringify(source)),targetSha256:digest(JSON.stringify(target)),statements,liveExecutionApproved:false};
}
export function validateRecoveryBundle(m,{files,expectedProject,expectedMigrations,expectedImages}){
 assert.equal(m.version,1);assert.equal(m.projectRef,expectedProject);assert.equal(m.checkoutEnabled,false);
 assert.deepEqual([...m.coverage].sort(),[...REQUIRED_RECOVERY_GROUPS].sort());
 assert.deepEqual(m.migrations,expectedMigrations);assert(m.snapshot&&typeof m.snapshot.id==='string'&&m.snapshot.id.length>0);
 assert(Number.isFinite(Date.parse(m.snapshot.startedAt))&&Number.isFinite(Date.parse(m.snapshot.completedAt))&&Date.parse(m.snapshot.completedAt)>=Date.parse(m.snapshot.startedAt));
 assert.equal(m.database.snapshotId,m.snapshot.id);assert.equal(m.images.snapshotId,m.snapshot.id);assert.equal(m.images.sourceChangesDuringCapture,0);
 assert.equal(m.authRecoveryReviewed,true);assert.equal(m.encryptedStorageVerified,true);assert.equal(m.independentCopyVerified,true);
 const known=new Set();for(const f of m.files){assert(typeof f.path==='string'&&/^[a-zA-Z0-9_/-]+\.[a-zA-Z0-9]+$/.test(f.path)&&!f.path.startsWith('/')&&!f.path.includes('..')&&!f.path.includes('\\'));assert(!known.has(f.path));known.add(f.path);
  const bytes=files.get(f.path);assert(Buffer.isBuffer(bytes)&&bytes.length===f.bytes&&digest(bytes)===f.sha256);
 }assert.equal(known.size,files.size);assert(known.has(m.database.path));
 const mapped=new Set();for(const im of m.images.entries){assert(!mapped.has(im.storagePath));mapped.add(im.storagePath);assert(known.has(im.file));const expected=expectedImages.find(x=>x.storagePath===im.storagePath);assert(expected&&expected.sha256===digest(files.get(im.file)));}
 assert.equal(mapped.size,expectedImages.length);
 return {status:'PASS_OFFLINE_BUNDLE_CONTRACT_ONLY',files:files.size,images:mapped.size,productionRecoveryProven:false};
}
