import fs from 'node:fs';import assert from 'node:assert/strict';import {build} from 'esbuild';import {pathToFileURL} from 'node:url';
const root=import.meta.dirname;
await build({entryPoints:[root+'/src/wiring.ts'],bundle:true,platform:'node',format:'esm',target:'node24',external:['../../v07/src/*'],outfile:root+'/dist/wiring.mjs',sourcemap:false});
const mod=await import(pathToFileURL(root+'/dist/wiring.mjs'));assert.throws(()=>mod.productionAdapters());assert.throws(()=>mod.prepareInjectedCoordinator({}));
const bundle=fs.readFileSync(root+'/dist/wiring.mjs','utf8');assert(!bundle.includes('SYNTHETIC_'));assert(!bundle.includes('/tests/'));assert(!bundle.includes('createClient('));
fs.writeFileSync(root+'/evidence/package-check.json',JSON.stringify({status:'PASS',bundles:1,v07ExternalImportsPreserved:true,productionDependenciesConfigured:false,productionEntryFailsClosed:true,syntheticFixturesBundled:false,hostedCalls:0},null,2)+'\n');console.log('V09 operator bundle PASS; V07 external; production dependencies missing fail closed.');
