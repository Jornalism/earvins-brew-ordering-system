import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import http from 'node:http';import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';import {createDemoServer,privateIPv4} from './server.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
if(process.env.NODE_ENV==='production'||process.env.EARVINS_LOCAL_ORDERING==='1'||process.env.CLOUDFLARE_ACCOUNT_ID||process.env.EARVINS_RELEASE_ARTIFACT==='1'||process.env.EARVINS_RUNTIME&&process.env.EARVINS_RUNTIME!=='local')throw Error('Refuse hosted/live runtime');
const candidates=Object.entries(os.networkInterfaces()).flatMap(([name,rows])=>(rows||[]).filter(x=>x.family==='IPv4'&&!x.internal&&privateIPv4(x.address)&&!/(WSL|vEthernet|Docker|Virtual|VPN)/i.test(name)).map(x=>({...x,name})));
const requested=process.argv[2],connection=requested?candidates.find(x=>x.address===requested):candidates.length===1?candidates[0]:null;
if(!connection)throw Error('Specify the current private Wi-Fi IPv4 as the only argument. No network settings will be changed.');
const port=3161,upstreamPort=3160,stage=fs.mkdtempSync(path.join(os.tmpdir(),'Earvins-Local-Demo-'));
for(const name of ['src','public','package.json','package-lock.json','tsconfig.json','next-env.d.ts','postcss.config.mjs']){const from=path.join(root,name);if(fs.existsSync(from))fs.cpSync(from,path.join(stage,name),{recursive:true});}
fs.symlinkSync(path.join(root,'node_modules'),path.join(stage,'node_modules'),'junction');
fs.writeFileSync(path.join(stage,'next.config.mjs'),`export default {devIndicators:false,images:{unoptimized:true},allowedDevOrigins:['${connection.address}']};\n`);
const env={};for(const key of ['SystemRoot','WINDIR','PATH','PATHEXT','TEMP','TMP','COMSPEC'])if(process.env[key])env[key]=process.env[key];Object.assign(env,{NODE_ENV:'development',EARVINS_RUNTIME:'local',EARVINS_LAN_DEMO:'1',NEXT_TELEMETRY_DISABLED:'1',NODE_OPTIONS:`--require "${path.join(root,'local-demo/deny-external.cjs').replaceAll('\\','/')}"`});
const menu=JSON.parse(fs.readFileSync(path.join(root,'src/data/local-full-menu.json'))),server=createDemoServer({menu,address:connection.address,netmask:connection.netmask,port,upstreamPort,env});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'0.0.0.0',resolve);});
const child=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port',String(upstreamPort)],{cwd:stage,env,stdio:['ignore','inherit','inherit'],windowsHide:true});
let ending=false;function stop(){if(ending)return;ending=true;server.closeDemoChannels();server.closeAllConnections();server.close();child.kill();}process.on('SIGINT',stop);process.on('SIGTERM',stop);child.on('exit',()=>{server.closeDemoChannels();server.closeAllConnections();server.close();});
console.log('Preparing frozen LOCAL DEMO — NO REAL ORDERS. Wait for DEMO READY.');
const warm=route=>new Promise((resolve,reject)=>{const request=http.get(`http://127.0.0.1:${upstreamPort}${route}`,response=>{response.resume();response.on('end',()=>response.statusCode===200?resolve():reject(Error('DEMO_UI_PREPARATION_FAILED')));});request.setTimeout(45000,()=>request.destroy());request.on('error',reject);});
try{
 let awake=false;for(let i=0;i<60&&!awake;i++){try{await warm('/menu');awake=true;}catch{await new Promise(resolve=>setTimeout(resolve,500));}}if(!awake)throw Error();
 const example=menu.products.find(p=>!p.customizationBlocked),id='00000000-0000-4000-8000-000000000001';
 for(const route of ['/cart',`/product/${example.id}`,`/order/${id}`,`/order/${id}/status`,'/local-demo/admin'])await warm(route);
 console.log(`DEMO READY — LOCAL DEMO — NO REAL ORDERS\nCustomer: http://${connection.address}:${port}/menu?table=3\nLaptop demo dashboard: http://127.0.0.1:${port}/local-demo/admin\n100 in-memory orders maximum. Stop/restart clears orders. No production credentials loaded.\nUse only these URLs; the original port 3000 is not this shared demo.`);
}catch{console.error('DEMO_UI_PREPARATION_FAILED. No production operation occurred.');stop();}
