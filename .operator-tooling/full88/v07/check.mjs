import fs from 'node:fs';import {spawnSync} from 'node:child_process';
const root=import.meta.dirname,env={};for(const k of ['SystemRoot','WINDIR','PATH','PATHEXT','TEMP','TMP','COMSPEC'])if(process.env[k])env[k]=process.env[k];
Object.assign(env,{NEXT_TELEMETRY_DISABLED:'1',WRANGLER_SEND_METRICS:'false',DO_NOT_TRACK:'1',CI:'true'});
const jobs=[['typecheck',['node_modules/typescript/bin/tsc','--project','tsconfig.json']],['lint',['node_modules/eslint/bin/eslint.js','src','tests','package-check.mjs','check.mjs','--max-warnings','0']],['package',['package-check.mjs']]];
const results=[];
for(const [name,args] of jobs){const p=spawnSync(process.execPath,['--require',root+'/network-deny.cjs',...args],{cwd:root,env,encoding:'utf8',windowsHide:true,maxBuffer:8e6,timeout:120000});fs.writeFileSync(root+'/evidence/'+name+'.log',(p.stdout||'')+(p.stderr||''));results.push({name,exitCode:p.status,error:p.error?.code||null});console.log(name+' EXIT '+p.status);fs.writeFileSync(root+'/evidence/checks.json',JSON.stringify(results,null,2)+'\n');if(p.status!==0){console.log((p.stdout||'').slice(-3000)+(p.stderr||'').slice(-3000));process.exit(4);}}
