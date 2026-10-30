// Phase 5G only: configure the LOCAL runtime's trust store, not a Worker API
// option. No global/system trust changes, remote bindings, or TLS bypass.
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {lookup} from 'node:dns/promises';
import assert from 'node:assert/strict';

export async function trustedRuntime(vars) {
 const children=[];
 const q=JSON.stringify;
 const peers=[];
 for(const host of ['tls-tx','tls-session','tls-db'])peers.push((await lookup(host)).address+'/32');
 async function start(port,trust) {
  assert(['ca','wrong'].includes(trust));
  const bindings=Object.entries(vars).map(([name,value])=>`(name=${q(name)},text=${q(value)})`).join(',');
  const path=`/tmp/trusted-${port}.capnp`;
  await writeFile(path,`using Workerd = import "/tools/node_modules/workerd/workerd.capnp";
const config :Workerd.Config = (
 services=[(name="app",worker=(modules=[(name="worker.js",esModule=embed "/tmp/worker.js")],compatibilityDate="2026-10-18",compatibilityFlags=["nodejs_compat"],bindings=[${bindings}],globalOutbound="database")),
 (name="database",network=(allow=[${peers.map(q).join(',')}],tlsOptions=(trustBrowserCas=false,trustedCertificates=[embed "/experiment/${trust}.crt"])))],
 sockets=[(name="http",address="127.0.0.1:${port}",http=(),service="app")]);`);
  const child=spawn('/tools/node_modules/workerd/bin/workerd',['serve','-I/',path],{stdio:['ignore','ignore','pipe']});children.push(child);
  // Sanitized by the caller's redacting console handler. Never echo config.
  child.stderr.on('data',data=>console.error(String(data)));
  let ready=false;
  for(let i=0;i<50;i++){
   if(child.exitCode!==null)throw Error('Local trusted runtime startup failed');
   try {const r=await fetch(`http://127.0.0.1:${port}/`,{method:'POST',body:JSON.stringify({action:'health'}),signal:AbortSignal.timeout(300)});if(r.ok){ready=true;break;}}catch{}
   await new Promise(r=>setTimeout(r,100));
  }
  assert(ready,'Local trusted runtime readiness deadline');
 }
 try{await start(3112,'ca');await start(3113,'wrong');}
 catch(error){await stop();throw error;}
 async function stop(){await Promise.all(children.map(child=>new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),1500);timer.unref();})));}
 return {stop};
}
