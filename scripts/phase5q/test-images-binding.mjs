// Official low-fidelity offline Images binding. Never --remote or deploy.
import assert from 'node:assert/strict';import {mkdtemp,writeFile,readFile,rm}from'node:fs/promises';
import {tmpdir}from'node:os';import{resolve}from'node:path';import{spawn}from'node:child_process';import{createServer}from'node:net';import sharp from'sharp';
const dir=await mkdtemp(resolve(tmpdir(),'earvins-phase5q-binding-'));
const cli=resolve(process.env.LOCALAPPDATA,'Temp/Earvins-Workers-Phase5D-20261017/node_modules/wrangler/bin/wrangler.js');
const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
let child;const checks=[];
try{
 await writeFile(resolve(dir,'worker.mjs'),await readFile(new URL('./images-binding-worker.mjs',import.meta.url)));
 await writeFile(resolve(dir,'wrangler.json'),JSON.stringify({name:'earvins-local-image-probe',main:'worker.mjs',compatibility_date:'2026-10-18',workers_dev:false,preview_urls:false,images:{binding:'IMAGES'},dev:{ip:'127.0.0.1',port}}));
 const env={...process.env,WRANGLER_SEND_METRICS:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false'};
 for(const key of Object.keys(env))if(/^(CLOUDFLARE_API_|CF_API_|SUPABASE_|EARVINS_|NEXT_PUBLIC_)/i.test(key))delete env[key];
 child=spawn(process.execPath,[cli,'dev','--local','--config','wrangler.json','--ip','127.0.0.1','--port',String(port)],{cwd:dir,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 let diagnostics='';child.stdout.on('data',b=>diagnostics+=b);child.stderr.on('data',b=>diagnostics+=b);
 let ready=false;const deadline=Date.now()+25000;while(Date.now()<deadline){try{ready=(await fetch(`http://127.0.0.1:${port}/health`,{signal:AbortSignal.timeout(300)})).ok;if(ready)break;}catch{}if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,100));}
 if(!ready){const diagnostic=diagnostics.replace(/https?:\/\/[^\s)]+/g,'[network-address]').slice(-1500);await writeFile(new URL('../../docs/phase-5q-images-binding-results.json',import.meta.url),JSON.stringify({passed:0,localOffline:true,readiness:false,diagnostic,applicationIntegrated:false},null,2)+'\n');throw Error('Offline binding did not become ready; sanitized evidence saved.');}
 const source=await sharp({create:{width:1800,height:1000,channels:3,background:'#073a2b'}}).webp().toBuffer();
 async function send(body,mime='image/webp'){return fetch(`http://127.0.0.1:${port}/`,{method:'POST',headers:{'Content-Type':mime},body,signal:AbortSignal.timeout(15000)});}
 let r=await send(source);assert.equal(r.status,200,'real offline Images binding transform');const result=Buffer.from(await r.arrayBuffer()),info=await sharp(result).metadata();assert.equal(info.format,'webp');assert(info.width<=1600&&info.height<=1600);assert(result.length<=1048576);checks.push('official offline binding decodes/transforms real WebP to bounded derivative');
 assert.equal(r.headers.get('cache-control'),'private, no-store');checks.push('private response');
 r=await send(Buffer.alloc(1048577));assert.equal(r.status,413);await r.body?.cancel();checks.push('over 1 MiB input denied');
 r=await send(Buffer.from('RIFFxxxxWEBPcorrupt'));assert.equal(r.status,422);await r.body?.cancel();checks.push('corrupt pixels denied');
 r=await send(await sharp({create:{width:10,height:10,channels:3,background:'red'}}).png().toBuffer());assert.equal(r.status,422);await r.body?.cancel();checks.push('PNG with forged WebP MIME denied');
 r=await send(source,'image/png');assert.equal(r.status,422);await r.body?.cancel();checks.push('incorrect MIME denied');
 const report={passed:checks.length,checks,localOffline:true,lowFidelity:true,hostedBindingTested:false,applicationIntegrated:false,sourceBytes:source.length,outputBytes:result.length,cpuMeasured:false,memoryMeasured:false};
 await writeFile(new URL('../../docs/phase-5q-images-binding-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{
 if(child&&child.exitCode===null){child.kill();await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,2000))]);}
 assert(dir.startsWith(resolve(tmpdir(),'earvins-phase5q-binding-')));await rm(dir,{recursive:true,force:true});
}
