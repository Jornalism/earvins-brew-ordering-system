// Preparation ONLY: no HTTP, database, environment, subprocess or file-write APIs.
// Execution needs separate approval and a reviewed runner/fixture plan.
import {pathToFileURL} from 'node:url';

export const CUSTOMER_LEVELS=Object.freeze([25,50,75,90,100]);
export const BURST_LEVELS=Object.freeze([5,10,15,...CUSTOMER_LEVELS]);
export const PROFILES=Object.freeze(['browsing','arrival-spike','tracking','checkout-burst']);
export const MEASUREMENTS=Object.freeze({imageCount:108,imageBytes:8738664,meanImageBytes:8738664/108});

export function localTarget(value='http://127.0.0.1:3107'){
  // Dedicated future test server, not the owner's interactive server on 3002.
  if(value!=='http://127.0.0.1:3107')throw new Error('Only the dedicated loopback test origin is permitted.');
  return value;
}

export function estimateUsage(visitors){
  if(!Number.isSafeInteger(visitors)||visitors<1||visitors>100000)throw new Error('Invalid visitor estimate.');
  // Assumptions, not observations: one menu mount, 20 lazy-loaded images,
  // 60% checkout conversion, one new session, 60 tracking reads per order.
  // Guest transaction: BEGIN, audit, ROLE, two timeouts, SELECT, COMMIT = 7.
  // Submission has one extra SELECT. Initial session GET/401 has no SQL.
  return {
    visitorsPerDay:visitors,
    expectedOrdersPerDay:visitors*.6,
    customerApiRequestsPerDay:Math.round(visitors*(22+.6*63)),
    sqlStatementsPerDayIfAllUseHyperdrive:Math.round(visitors*(22*7+.6*(7+8+60*7))),
    imageOriginGBPer30Days:Math.round(visitors*30*20*MEASUREMENTS.meanImageBytes/1e9*100)/100,
    exclusions:['HTML/RSC/prefetch/JS/fonts','staff traffic','refocus/reconnect/retries','JSON egress','managed service internal SQL'],
  };
}

export function buildPlan({profile='browsing',customers=25,origin}={}){
  if(!PROFILES.includes(profile))throw new Error('Unknown profile.');
  if(!(profile==='checkout-burst'?BURST_LEVELS:CUSTOMER_LEVELS).includes(customers))throw new Error('Unsupported customer level.');
  const checkout=profile==='checkout-burst',spike=profile==='arrival-spike';
  const tracking=profile==='tracking';
  return {
    version:1,mode:'PLAN_ONLY',executionImplemented:false,executionApproved:false,
    target:localTarget(origin),profile,customers,
    concurrencyMeaning:checkout?'independent simultaneous order submissions':tracking?'independent active order trackers':'open customer sessions, NOT simultaneous checkout',
    rampSeconds:checkout||spike?0:120,
    holdSeconds:checkout?0:600,cooldownSeconds:120,
    thinkTimeSeconds:checkout?[0,0]:[5,20],
    imagesPerVisitor:tracking||checkout?0:20,
    tableDistribution:'round-robin across eight existing active DB-generated QR identifiers; never print QR values',
    workflow:checkout?[
      'Before burst: approved, paced independent cookie/session+CSRF setup; select valid catalog options.',
      'One submission per guest, fresh idempotency key; no client prices, spoofed IPs or challenge bypass.',
      'Separate run: retry the same body/key for accepted orders; verify same order and no extra queue allocation.',
    ]:tracking?[
      'Requires separately approved disposable orders and their independent owner cookies.',
      'Read each own order every 10 seconds; preserve actual current behavior, including terminal polling.',
    ]:[
      'GET menu HTML; GET catalog; POST table validation with legitimate same-origin headers.',
      'Fetch 20 menu images gradually with bounded parallelism, not all 108 on arrival.',
      'Browse categories/product/cart with think time; do not submit or create guest sessions.',
      'Small separate browser checks cover rendering, refresh and offline/reconnect; HTTP VUs do not execute React.',
    ],
    createsRecordsDuringWorkload:checkout,
    requiresExistingOwnerOrders:tracking,
    requiresApprovalBeforeExecution:true,
    perGuestInFlightRequests:checkout||tracking?1:2,
    expectedConstraint:tracking?`${customers*6} status requests/min competes with current shared 180/min ingress.`:
      checkout?'Current same-IP challenge threshold 30 new orders/min and table threshold 15/min; excess denials expected.':
      spike?`${customers*2} immediate catalog/table metadata requests compete with 180/min ingress; images additionally stress DB.`:
      'Paced browsing may pass, but image requests currently bypass the metadata ingress bucket and hit DB/Storage.',
    safety:{
      productionAllowed:false,changeLimits:false,resetDatabase:false,automaticCleanup:false,
      retryPolicy:'Honor Retry-After plus jitter; bounded retry, same key/body for uncertain writes; never retry 401/403 blindly.',
      stop:'Stop new arrivals on sustained >1% 5xx for 30s, p95 >5s for 30s, ownership/price/queue invariant failure, or manual interrupt.',
      logs:'Aggregate counts/latencies/bytes only. No cookies, CSRF, authorization headers, QR URLs, request bodies or raw errors.',
      fixtures:'Separate approved run manifest; retain exact created-order IDs privately. Do not delete real history or reset counters.',
    },
    measurements:['offered/achieved arrivals','active VUs vs in-flight requests','2xx p50/p95/p99 separately','429 and Retry-After','401/403/422/503/timeouts','image bytes and cache hits','pool wait and lock wait','queue/idempotency/ownership/price invariants'],
    provisionalPassCriteria:checkout?[
      'Within existing quotas: no unexpected 5xx; p95 <=2s; no duplicate queues/orders or wrong prices.',
      'Over quota: safe documented 429, not falsely classified as successful 100-checkout capacity.',
    ]:['No page regressions or unexpected 5xx; API p95 <=1s and image p95 <=2s on warmed local production server.',
      'Report current-limit 429 separately; cannot claim a fully served stage when requests are rejected.'],
  };
}

export function parseArgs(args){
  const result={};const seen=new Set();
  for(const arg of args){
    const match=/^--(profile|customers|origin)=(.+)$/.exec(arg);
    if(!match||seen.has(match[1]))throw new Error('Unknown/duplicate argument; load execution is not available.');
    seen.add(match[1]);
    if(match[1]==='customers'){
      if(!/^\d+$/.test(match[2]))throw new Error('Invalid customer level.');
      result.customers=Number(match[2]);
    }else result[match[1]]=match[2];
  }
  return result;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const options=parseArgs(process.argv.slice(2));
    const plans=Object.keys(options).length?[buildPlan(options)]:PROFILES.flatMap(profile=>
      (profile==='checkout-burst'?BURST_LEVELS:CUSTOMER_LEVELS).map(customers=>buildPlan({profile,customers})));
    console.log(JSON.stringify({notice:'Preparation only. No requests or database changes performed.',plans,
      usage:[50,100,250,500].map(estimateUsage)},null,2));
  }catch{console.error('Invalid preparation arguments. Only supported profiles, levels and the dedicated loopback origin are allowed. No load executed.');process.exitCode=1;}
}
