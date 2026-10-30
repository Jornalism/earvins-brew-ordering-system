// Bounded LOCAL workerd experiment: no hosted credentials or outbound network.
import assert from 'node:assert/strict';
import {generateKeyPair,webcrypto,createHash,randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {resolve,relative} from 'node:path';
import {spawn} from 'node:child_process';import {createServer} from 'node:net';
import sharp from 'sharp';
const tools=resolve(process.env.LOCALAPPDATA,'Temp/Earvins-Workers-Phase5D-20261017/node_modules');
const exe=resolve(tools,'@cloudflare/workerd-windows-64/bin/workerd.exe');
const dir=await mkdtemp(resolve(tmpdir(),'earvins-phase5q-'));
const schema=relative(dir,resolve(tools,'workerd/workerd.capnp')).replaceAll('\\','/');
const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
const {privateKey,publicKey}=await promisify(generateKeyPair)('ec',{namedCurve:'prime256v1'});
const signing=await webcrypto.subtle.importKey('pkcs8',privateKey.export({type:'pkcs8',format:'der'}),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
const publicJwk=publicKey.export({format:'jwk'}),q=JSON.stringify;
let child;const checks=[],latencies=[];
try{
 const worker=resolve(dir,'worker.mjs');await writeFile(worker,await readFile(new URL('./derivative-worker.mjs',import.meta.url)));
 const config=resolve(dir,'config.capnp');
 await writeFile(config,`using Workerd=import ${q(schema)};const config:Workerd.Config=(services=[(name="app",worker=(modules=[(name="worker.mjs",esModule=embed "worker.mjs")],compatibilityDate="2026-10-18",bindings=[(name="PUBLIC_JWK",text=${q(JSON.stringify(publicJwk))})],globalOutbound="deny")),(name="deny",network=(allow=["127.0.0.1/32"],deny=["127.0.0.1/32"]))],sockets=[(name="http",address="127.0.0.1:${port}",http=(),service="app")]);`);
 child=spawn(exe,['serve','config.capnp'],{cwd:dir,windowsHide:true,stdio:['ignore','ignore','pipe']});let diagnostics='';child.stderr.on('data',b=>diagnostics+=b);
 let ready=false;for(let i=0;i<50;i++){try{ready=(await fetch(`http://127.0.0.1:${port}/health`,{signal:AbortSignal.timeout(300)})).ok;if(ready)break;}catch{}if(child.exitCode!==null)throw Error('workerd startup failed: '+diagnostics.slice(0,500));await new Promise(r=>setTimeout(r,100));}assert(ready);
 // Synthetic pixels are a disposable decoder test, not replacement café assets.
 const bytes=await sharp({create:{width:64,height:48,channels:3,background:'#073a2b'}}).webp({quality:88}).toBuffer();
 const decoded=await sharp(bytes).raw().toBuffer();assert(decoded.length===64*48*3);checks.push('offline full decode before attestation');
 const base={version:1,productId:randomUUID(),requestId:randomUUID(),digest:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,width:64,height:48,issued:Date.now(),expires:Date.now()+60000};
 const sign=async m=>Buffer.from(await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signing,new TextEncoder().encode(JSON.stringify([m.version,m.productId,m.requestId,m.digest,m.bytes,m.width,m.height,m.issued,m.expires])))).toString('base64');
 async function send(m=base,body=bytes,changes={}){
  const start=performance.now();const r=await fetch(`http://127.0.0.1:${port}/verify`,{method:'POST',headers:{'Content-Type':'image/webp','x-derivative':JSON.stringify(m),'x-signature':await sign(m),'x-product-id':m.productId,'x-request-id':m.requestId,...changes},body,signal:AbortSignal.timeout(4000)});latencies.push(performance.now()-start);await r.body?.cancel();return r.status;
 }
 assert.equal(await send(),200);checks.push('valid signed derivative verified in real LOCAL workerd');
 assert.equal(await send(base,bytes,{'x-signature':Buffer.alloc(64).toString('base64')}),403);checks.push('forged signature denied');
 const mutated=Buffer.from(bytes);mutated[mutated.length-1]^=1;assert.equal(await send(base,mutated),422);checks.push('changed bytes denied');
 assert.equal(await send(base,Buffer.concat([bytes,Buffer.from('extra')])),413);checks.push('oversized body denied before full buffering');
 assert.equal(await send({...base,expires:Date.now()-1}),422);checks.push('expired derivative denied');
 assert.equal(await send(base,bytes,{'x-product-id':randomUUID()}),422);checks.push('wrong product binding denied');
 assert.equal(await send(base,bytes,{'x-request-id':randomUUID()}),422);checks.push('wrong request binding denied');
 assert.equal(await send(base,bytes,{'Content-Type':'image/png'}),422);checks.push('wrong MIME denied');
 assert.equal(await send({...base,bytes:1048577}),422);checks.push('over 1 MiB manifest denied');
 assert.equal(await send({...base,width:10000}),422);checks.push('oversized dimensions denied');
 assert.equal(await send({...base,unexpected:true}),422);checks.push('unknown manifest fields denied');
 // Signed corrupt data demonstrates the trust boundary: Worker is NOT a decoder.
 // Trusted preprocessing must decode before signing; never accept browser signatures.
 const malformed=Buffer.from('RIFFxxxxWEBPinvalid');malformed.writeUInt32LE(malformed.length-8,4);
 const bad={...base,bytes:malformed.length,digest:createHash('sha256').update(malformed).digest('hex')};
 assert.equal(await send(bad,malformed),200);checks.push('documented boundary: trusted signature is not pixel decoding');
 const report={passed:checks.length,checks,workerdVersion:'1.20261012.1',requests:latencies.length,wallLatencyMs:{min:Math.min(...latencies),max:Math.max(...latencies),mean:latencies.reduce((a,b)=>a+b,0)/latencies.length},cpuMeasured:false,isolateMemoryMeasured:false,noDatabaseOrStorageAccess:true,applicationIntegration:false,productionReady:false};
 await writeFile(new URL('../../docs/phase-5q-workers-image-experiment.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{
 if(child&&child.exitCode===null){child.kill();await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,2000))]);if(child.exitCode===null)child.kill('SIGKILL');}
 // Only the explicit mkdtemp experiment path; no database volumes or originals.
 assert(dir.startsWith(resolve(tmpdir(),'earvins-phase5q-')));await rm(dir,{recursive:true,force:true});
}
