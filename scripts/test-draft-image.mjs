// node --conditions=react-server scripts/test-draft-image.mjs
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
// Standalone Node lacks Next's compile-time server-only alias. Resolve ONLY
// that empty marker for this test; the production source keeps its boundary.
const hook=registerHooks({resolve(specifier,context,next){return specifier==='server-only'?{url:'data:text/javascript,export {}',shortCircuit:true}:next(specifier==='./product-image-contract'?'./product-image-contract.ts':specifier,context);}});
const {prepareDraftImage,draftImageHash}=await import('../src/lib/admin/local-draft-image.ts');hook.deregister();
const checks=[];const ok=(v,n)=>{assert(v,n);checks.push(n);};
const input=await sharp({create:{width:64,height:48,channels:3,background:'#073a2b'}}).webp().toBuffer(),hash=draftImageHash(input);
const output=await prepareDraftImage(input);ok((await sharp(output.bytes).metadata()).format==='webp','real WebP decoded and optimized');ok(output.bytes.length<=1048576,'output within 1 MiB');ok(draftImageHash(input)===hash,'input buffer preserved');
for(const [bytes,label]of[[Buffer.from('not a photo'),'invalid bytes rejected'],[await sharp({create:{width:10,height:10,channels:3,background:'red'}}).png().toBuffer(),'PNG mislabeled as WebP rejected'],[Buffer.concat([Buffer.from('RIFF0000WEBP'),Buffer.alloc(20)]),'corrupt RIFF header is insufficient'],[Buffer.alloc(1048577),'oversized upload rejected']]){await assert.rejects(()=>prepareDraftImage(bytes));checks.push(label);}
const huge=await sharp({create:{width:4001,height:4000,channels:3,background:'white'}}).webp().toBuffer();await assert.rejects(()=>prepareDraftImage(huge));checks.push('decoded pixel limit enforced');
const concurrent=await Promise.allSettled([prepareDraftImage(input),prepareDraftImage(input),prepareDraftImage(input)]);ok(concurrent.filter(x=>x.status==='rejected').length===1,'two-operation image admission enforced');ok(!!(await prepareDraftImage(input)).bytes.length,'admission releases after success and failure');
await writeFile(new URL('../docs/phase-5p-image-tests.json',import.meta.url),JSON.stringify({passed:checks.length,checks},null,2)+'\n');console.log(JSON.stringify({passed:checks.length,checks}));
