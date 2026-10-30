import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {CUSTOMER_LEVELS,BURST_LEVELS,PROFILES,localTarget,estimateUsage,buildPlan,parseArgs} from './prepare-local-load-testing.mjs';

test('all requested customer levels are present',()=>assert.deepEqual(CUSTOMER_LEVELS,[25,50,75,90,100]));
for(const profile of PROFILES)for(const customers of profile==='checkout-burst'?BURST_LEVELS:CUSTOMER_LEVELS){
  test(`${profile}/${customers}: safe bounded plan`,()=>{
    const p=buildPlan({profile,customers});
    assert.equal(p.mode,'PLAN_ONLY');assert.equal(p.executionImplemented,false);assert.equal(p.executionApproved,false);
    assert.equal(p.target,'http://127.0.0.1:3107');assert.equal(p.requiresApprovalBeforeExecution,true);
    assert.equal(p.safety.productionAllowed,false);assert.equal(p.safety.resetDatabase,false);assert.equal(p.safety.changeLimits,false);
    assert.ok(p.cooldownSeconds>=60);assert.ok(p.perGuestInFlightRequests<=2);
  });
}
test('rejects external origins, credentials, alternate ports and URL suffixes',()=>{
  for(const value of ['https://example.com','https://project.supabase.co','http://127.0.0.1:3002','http://127.0.0.1:3107/','http://user:pass@127.0.0.1:3107','http://127.0.0.1:3107?token=private'])assert.throws(()=>localTarget(value));
});
test('no execute/apply flags or duplicate arguments',()=>{
  for(const args of [['--execute'],['--apply'],['--profile=browsing','--profile=tracking'],['--customers=100x'],['--customers=1e2']])assert.throws(()=>parseArgs(args));
});
test('rejects unsupported workloads and excessive VUs',()=>{
  for(const customers of [0,1,101,1000,NaN])assert.throws(()=>buildPlan({customers}));
  assert.throws(()=>buildPlan({profile:'write-products'}));
});
test('usage arithmetic is explicit and not a performance benchmark',()=>{
  const p=estimateUsage(500);assert.equal(p.customerApiRequestsPerDay,29900);
  assert.equal(p.sqlStatementsPerDayIfAllUseHyperdrive,207500);assert.equal(p.imageOriginGBPer30Days,24.27);
  assert.throws(()=>estimateUsage(-1));assert.throws(()=>estimateUsage(1.5));
});
test('browsing and tracking are read-only workloads; tracking requires approved existing orders',()=>{
  assert.equal(buildPlan().createsRecordsDuringWorkload,false);
  assert.equal(buildPlan({profile:'tracking'}).createsRecordsDuringWorkload,false);
  assert.equal(buildPlan({profile:'tracking'}).requiresExistingOwnerOrders,true);
  assert.equal(buildPlan({profile:'checkout-burst'}).createsRecordsDuringWorkload,true);
  assert.match(buildPlan({profile:'tracking',customers:100}).expectedConstraint,/600 status requests/);
});
test('preparation implementation imports no network, database or environment helpers',async()=>{
  const source=await readFile(new URL('./prepare-local-load-testing.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(source,/\bfetch\s*\(|process\.env|from ['"](?:pg|node:(?:http|https|net|child_process|fs)|@supabase)/);
});
test('CLI defaults to plan only; rejected inputs do not echo credential-like content',()=>{
  const file=fileURLToPath(new URL('./prepare-local-load-testing.mjs',import.meta.url));
  const good=spawnSync(process.execPath,[file,'--profile=browsing','--customers=25'],{encoding:'utf8',windowsHide:true});
  assert.equal(good.status,0);assert.equal(JSON.parse(good.stdout).plans[0].mode,'PLAN_ONLY');
  const bad=spawnSync(process.execPath,[file,'--origin=http://secret-value@example.com'],{encoding:'utf8',windowsHide:true});
  assert.equal(bad.status,1);assert.doesNotMatch(bad.stdout+bad.stderr,/secret-value/);
});
