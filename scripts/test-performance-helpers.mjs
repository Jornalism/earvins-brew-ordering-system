// Offline behavior tests; no HTTP, database or credential access.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const compile=text=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const pure=compile(await readFile(new URL('../src/lib/performance.ts',import.meta.url),'utf8'));
// Only this offline import removes the bundler marker; application imports keep it.
const cacheSource=(await readFile(new URL('../src/lib/guest/private-image-cache.ts',import.meta.url),'utf8')).replace("import 'server-only';",'').replace("from '../performance'",`from '${pure}'`);
const {PrivateImageCache,matchesEtag,privateCacheHeaders}=await import(compile(cacheSource));
const {createSingleFlight,pollingDelay,terminalStatus}=await import(pure);
const photo=()=>Buffer.concat([Buffer.from('RIFF'),Buffer.alloc(4),Buffer.from('WEBP'),Buffer.alloc(32)]);
const response=(bytes=photo(),etag='"origin-1"')=>new Response(bytes,{headers:{'Content-Type':'image/webp',ETag:etag}});
test('terminal and hidden/offline-aware policy has no terminal interval',()=>{
 for(const status of ['Completed','Cancelled']){assert.equal(terminalStatus(status),true);assert.equal(pollingDelay(status),null);}
 assert.equal(pollingDelay('Preparing'),10000);assert.equal(pollingDelay('Pending Payment'),20000);assert.equal(pollingDelay('Ready for Pickup'),20000);
 assert.equal(pollingDelay(undefined,1),20000);assert.equal(pollingDelay(undefined,3),80000);assert.equal(pollingDelay(undefined,9),120000);assert.equal(pollingDelay(undefined,1,60000),60000);
});
test('overlapping reads share work; completed reads never cache authorization',async()=>{
 const flight=createSingleFlight();let count=0;const read=async()=>{count++;await new Promise(r=>setTimeout(r,5));return count;};
 assert.deepEqual(await Promise.all([flight('catalog',read),flight('catalog',read),flight('catalog',read)]),[1,1,1]);
 assert.equal(await flight('catalog',read),2);assert.equal(count,2);
});
test('failed singleflight is not retained',async()=>{
 const f=createSingleFlight();await assert.rejects(f('x',async()=>{throw Error();}));assert.equal(await f('x',async()=>1),1);
});
test('byte cache revalidates Storage before every reuse; origin 304 avoids body download',async()=>{
 const c=new PrivateImageCache();let calls=0,downloaded=0;
 const get=async etag=>{calls++;if(etag==='"origin-1"')return new Response(null,{status:304});downloaded+=photo().length;return response();};
 const a=await c.read('one',get),b=await c.read('one',get),d=await c.read('one',get);
 assert.equal(calls,3);assert.equal(downloaded,photo().length);assert.equal(a.etag,b.etag);assert.equal(b.etag,d.etag);
});
test('updated image changes ETag and bytes; ordinary URL revalidation remains correct',async()=>{
 const c=new PrivateImageCache(),a=await c.read('x',async()=>response());
 const bytes=photo();bytes[15]=1;const b=await c.read('x',async()=>response(bytes,'"origin-2"'));
 assert.notEqual(a.etag,b.etag);assert.notDeepEqual(a.bytes,b.bytes);
});
test('revoked/unreadable Storage never falls back to cached bytes',async()=>{
 const c=new PrivateImageCache();await c.read('x',async()=>response());
 await assert.rejects(c.read('x',async()=>new Response(null,{status:403})));
 await assert.rejects(c.read('x',async()=>new Response(null,{status:304})));
});
test('network failure, malformed image, oversized image and mismatched MIME fail closed',async()=>{
 for(const read of [async()=>{throw Error();},async()=>new Response('not-webp',{headers:{'Content-Type':'image/webp'}}),async()=>response(Buffer.alloc(1048577)),async()=>new Response(photo(),{headers:{'Content-Type':'image/png'}})])await assert.rejects(new PrivateImageCache().read('x',read));
});
test('bounded byte eviction and coalescing do not grow an unbounded photo store',async()=>{
 const c=new PrivateImageCache(photo().length),seen=[];
 await c.read('a',async()=>response());await c.read('b',async()=>response());
 await c.read('a',async etag=>{seen.push(etag);return response();});assert.deepEqual(seen,[null]);
 let calls=0;await Promise.all([1,2,3].map(()=>c.read('same',async()=>{calls++;await new Promise(r=>setTimeout(r,5));return response();})));assert.equal(calls,1);
});
test('private responses prohibit shared CDN caching; validator parsing handles lists',()=>{
 assert.match(privateCacheHeaders['Cache-Control'],/^private, no-cache/);assert.equal(privateCacheHeaders['CDN-Cache-Control'],'no-store');
 assert.equal(matchesEtag('W/"one", "two"','"two"'),true);assert.equal(matchesEtag(null,'"x"'),false);assert.equal(matchesEtag('"old"','"new"'),false);
});
