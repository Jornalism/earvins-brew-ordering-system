// LOCAL packaging only. No install, network, deployment or database operations.
import {readFile,writeFile,copyFile,mkdir,readdir,mkdtemp,lstat,symlink} from 'node:fs/promises';
import {resolve,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const pinned={'vinext':'1.2.1','vite':'8.3.4','wrangler':'4.151.1','@cloudflare/vite-plugin':'1.64.0','@vinext/cloudflare':'1.1.1','@vitejs/plugin-react':'6.1.2','@vitejs/plugin-rsc':'0.5.37'};
export async function preparePackage(dependencyRoot) {
  assert(dependencyRoot,'Pass the existing LOCAL experiment directory explicitly');
  const deps=resolve(dependencyRoot),sourcePackage=JSON.parse(await readFile(join(deps,'package.json'),'utf8'));
  const lock=await readFile(join(deps,'package-lock.json'),'utf8'),parsedLock=JSON.parse(lock);
  for(const[name,version]of Object.entries(pinned)){
    assert.equal(JSON.parse(await readFile(join(deps,'node_modules',name,'package.json'),'utf8')).version,version,'Adapter version changed');
    assert.equal(parsedLock.packages['node_modules/'+name]?.version,version,'Adapter lock changed');
  }
  await mkdir(join(root,'tmp'),{recursive:true});
  const stage=await mkdtemp(join(root,'tmp','phase6b-package-')),manifest=[];
  async function copy(source,destination){
    const info=await lstat(source);assert(!info.isSymbolicLink(),'Source symlink is not release-safe');
    if(info.isDirectory()){
      await mkdir(destination,{recursive:true});
      for(const name of await readdir(source)){
        // Omit reference-preview source/routes completely, not just navigation.
        if(name.includes('local-menu-preview')||name.startsWith('.env'))continue;
        await copy(join(source,name),join(destination,name));
      }
    }else{
      await copyFile(source,destination);
      manifest.push({path:relative(stage,destination).replaceAll('\\','/'),sha256:createHash('sha256').update(await readFile(destination)).digest('hex')});
    }
  }
  await copy(join(root,'src'),join(stage,'src'));
  await mkdir(join(stage,'public','images'),{recursive:true});
  // Product images stay protected in Storage. Ship only the authentic logo.
  await copy(join(root,'public','images',"Earvins's Logo.png"),join(stage,'public','images',"Earvins's Logo.png"));
  for(const file of ['tsconfig.json','next.config.ts','postcss.config.mjs'])await copy(join(root,file),join(stage,file));
  for(const file of ['wrangler.jsonc','vite.config.mjs'])await copy(join(root,'deployment','workers',file),join(stage,file));
  await copy(join(root,'deployment','workers','entry.mjs'),join(stage,'worker.mjs'));
  sourcePackage.scripts={build:'vite build', 'deployment-disabled':"node -e \"throw Error('Deployment is not authorized')\""};
  // The existing experiment's full npm lock is retained for exact replay. No
  // credentials/environment files, user DB data or local tool scripts copied.
  await writeFile(join(stage,'package.json'),JSON.stringify(sourcePackage,null,2)+'\n');
  await writeFile(join(stage,'package-lock.json'),lock);
  await writeFile(join(stage,'source-manifest.json'),JSON.stringify({stage:'preparation-only',checkoutEnabled:false,adapterVersions:pinned,lockSha256:createHash('sha256').update(lock).digest('hex'),files:manifest},null,2)+'\n');
  // Reuse already-installed dependencies only for LOCAL verification. This
  // junction is NOT a release file; a later clean npm ci must use the lock.
  await symlink(join(deps,'node_modules'),join(stage,'node_modules'),'junction');
  return stage;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log(await preparePackage(process.argv[2]));}
  catch{console.error('LOCAL packaging failed: inspect adapter pins/allowlist; no deployment attempted.');process.exitCode=1;}
}
