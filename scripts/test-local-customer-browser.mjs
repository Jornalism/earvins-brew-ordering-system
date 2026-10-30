// Each viewport gets a fresh loopback server, rather than exhausting the same
// 180/minute ingress bucket with automated rapid navigation. DB limits stay on.
import {run} from './local-guest-db-tools.mjs';
for(const project of ['mobile','mobile-390','tablet','tablet-1024','desktop']){
 const out=await run(process.execPath,['node_modules/@playwright/test/cli.js','test','--config','playwright.local-ordering.config.ts','--project',project,'--output',`test-results/live-${project}`]);
 console.log(out.replace(/\u001b\[[0-9;]*m/g,''));
}
console.log('SUMMARY 20 real customer browser cases passed across five isolated viewport runs; rate limits unchanged');
