// Refresh only the existing disposable Workers experiment, never the app/env.
import{cp,readFile,writeFile,access}from'node:fs/promises';import{resolve}from'node:path';import assert from'node:assert/strict';import{fileURLToPath}from'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const experiment=resolve(process.env.LOCALAPPDATA,'Temp/Earvins-Workers-Phase5D-20261017');
for(const file of['.env','.env.local','.dev.vars']){try{await access(resolve(experiment,file));throw Error('Credential file in disposable experiment');}catch(e){if(e.code!=='ENOENT')throw e;}}
const pkg=JSON.parse(await readFile(resolve(experiment,'package.json'),'utf8'));assert(pkg.devDependencies.vinext&&pkg.devDependencies.wrangler);
await cp(resolve(root,'src'),resolve(experiment,'src'),{recursive:true,force:true});await cp(resolve(root,'public'),resolve(experiment,'public'),{recursive:true,force:true});
const config=JSON.parse(await readFile(resolve(experiment,'wrangler.jsonc'),'utf8'));assert(config.workers_dev===false&&config.preview_urls===false);config.images={binding:'IMAGES'};await writeFile(resolve(experiment,'wrangler.jsonc'),JSON.stringify(config,null,2));
await cp(resolve(root,'scripts/phase5r-image-adapter.mjs'),resolve(experiment,'phase5r-image-adapter.mjs'));
await writeFile(resolve(experiment,'vite.config.ts'),`import{defineConfig}from'vite';import vinext from'vinext';import{cloudflare}from'@cloudflare/vite-plugin';import{imageAdapterAliases}from'./phase5r-image-adapter.mjs';export default defineConfig({resolve:{alias:imageAdapterAliases(import.meta.dirname)},plugins:[vinext(),cloudflare({viteEnvironment:{name:'rsc',childEnvironments:['ssr']}})]});\n`);
console.log('LOCAL vinext source refreshed with Images binding and native-free runtime alias; no env files copied.');
