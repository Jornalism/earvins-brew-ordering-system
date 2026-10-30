// Offline-testable rules for one LOCAL, paced 25-customer run. No I/O here.
export const ORIGIN='http://127.0.0.1:3107';
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HASH=/^[0-9a-f]{64}$/;
export const PLAN=Object.freeze({users:25,rampSpacingMs:10000,checkoutSpacingMs:10000,trackingMs:20000,
 holdAfterLastCheckoutMs:120000,maxRuntimeMs:900000,maxRequests:1500,maxBodyBytes:4194304,
 requestTimeoutMs:10000,mode:'HTTP_PROTOCOL_NOT_25_RENDERED_BROWSERS',productionAllowed:false});
export function check(ok,code){if(!ok)throw new Error(code);}
export function target(path){
 check(typeof path==='string'&&path.startsWith('/')&&!path.startsWith('//')&&!path.includes('\\'),'NONLOCAL_TARGET');
 const u=new URL(path,ORIGIN);check(u.origin===ORIGIN&&!u.username&&!u.password&&!u.hash,'NONLOCAL_TARGET');
 check(/^\/(?:menu|cart|product\/[a-f0-9-]{36}|order\/[a-f0-9-]{36}(?:\/status)?|api\/(?:catalog|table|catalog-image\/[a-f0-9-]{36}|guest\/(?:session|orders(?:\/[a-f0-9-]{36})?)))$/.test(u.pathname),'UNEXPECTED_PATH');
 for(const key of u.searchParams.keys())check(u.pathname==='/menu'&&key==='qr','UNEXPECTED_QUERY');
 if(u.search)check(u.searchParams.getAll('qr').length===1&&UUID.test(u.searchParams.get('qr')),'INVALID_QR_QUERY');
 return u;
}
export function args(values){
 if(!values.length)return {mode:'plan'};
 if(values.length===1&&values[0]==='--execute-reviewed-25')return {mode:'execute'};
 if(values.length===1&&values[0].startsWith('--cleanup-reviewed=')&&UUID.test(values[0].slice(19)))return {mode:'cleanup',id:values[0].slice(19)};
 throw new Error('UNREVIEWED_OR_UNSUPPORTED_ARGUMENTS');
}
export function marker(id,vu){check(UUID.test(id)&&Number.isInteger(vu)&&vu>=1&&vu<=25,'INVALID_RUN');return `LOAD25:${id}:VU${String(vu).padStart(2,'0')}`;}
export function quantile(values,p){if(!values.length)return null;const a=[...values].sort((x,y)=>x-y);return a[Math.max(0,Math.ceil(p*a.length)-1)];}
export class Metrics{
 rows=[];
 add(row){check(Number.isFinite(row.start)&&Number.isFinite(row.ms)&&row.ms>=0&&row.ms<3600000,'INVALID_SAMPLE');this.rows.push(row);}
 report(){
  const rows=this.rows,ok=rows.filter(x=>x.status>=200&&x.status<400),times=ok.map(x=>x.ms);
  const statusCounts={};for(const r of rows)statusCounts[r.status]=(statusCounts[r.status]||0)+1;
  const sorted=rows.map(x=>x.start).sort((a,b)=>a-b);let peak=0,left=0;
  for(let right=0;right<sorted.length;right++){while(sorted[right]-sorted[left]>=60000)left++;peak=Math.max(peak,right-left+1);}
  const elapsed=rows.length?Math.max(1,Math.max(...rows.map(x=>x.start+x.ms))-Math.min(...rows.map(x=>x.start))):0;
  return {totalRequests:rows.length,measurementElapsedMs:elapsed,averageRequestsPerMinute:elapsed?rows.length*60000/elapsed:0,successfulRequests:ok.length,intentionalSecurityRejections:rows.filter(x=>x.expected&&x.status>=400).length,
   rateLimited:rows.filter(x=>x.status===429).length,serverErrors:rows.filter(x=>x.status>=500).length,
   transportFailures:rows.filter(x=>x.status===0).length,unexpectedClientErrors:rows.filter(x=>x.status>=400&&x.status<500&&x.status!==429&&!x.expected).length,
   successfulLatencyMs:{average:times.length?times.reduce((a,b)=>a+b,0)/times.length:null,p95:quantile(times,.95),p99:quantile(times,.99)},
   allResponseLatencyMs:{p95:quantile(rows.map(x=>x.ms),.95),p99:quantile(rows.map(x=>x.ms),.99)},
   responseBodyBytes:rows.reduce((sum,x)=>sum+x.bytes,0),peakRollingRequestsPerMinute:peak,statusCounts,
   endpointCounts:Object.fromEntries([...new Set(rows.map(x=>x.kind))].map(kind=>[kind,rows.filter(x=>x.kind===kind).length]))};
 }
}
export function validateJournal(j){
 check(j&&j.version===1&&UUID.test(j.runId)&&j.origin===ORIGIN&&HASH.test(j.ipHash)&&typeof j.startedAt==='string'&&Number.isFinite(Date.parse(j.startedAt)),'INVALID_JOURNAL');
 check(Array.isArray(j.guests)&&j.guests.length<=25,'INVALID_GUESTS');
 const seenHash=new Set(),seenKey=new Set();
 for(const g of j.guests){check(Number.isInteger(g.vu)&&g.vu>=1&&g.vu<=25&&HASH.test(g.hash)&&UUID.test(g.key)&&typeof g.expectedTotal==='number'&&Number.isFinite(g.expectedTotal)&&g.expectedTotal>=0&&g.expectedTotal<=198&&!seenHash.has(g.hash)&&!seenKey.has(g.key),'INVALID_GUEST');seenHash.add(g.hash);seenKey.add(g.key);}
 check(new Set(j.guests.map(x=>x.vu)).size===j.guests.length,'DUPLICATE_VU');
 return j;
}
export function validateOwned(j,rows,sessionEvents){
 validateJournal(j);check(sessionEvents===j.guests.length,'UNIDENTIFIED_BOOTSTRAP_RETAIN_RECORDS');
 const owned=new Map(j.guests.map(g=>[g.hash,g]));check(rows.sessions.length===j.guests.length,'SESSION_PROVENANCE_CONFLICT');
 for(const s of rows.sessions)check(owned.has(s.hash)&&Date.parse(s.created_at)>=Date.parse(j.startedAt),'FOREIGN_OR_OLD_SESSION');
 const keys=new Set(),queues=new Set();
 for(const o of rows.orders){
  const g=owned.get(o.hash);check(g&&o.idempotency_key===g.key&&o.is_local_test&&o.notes.length===1&&o.notes[0]===marker(j.runId,g.vu),'FOREIGN_ORDER');
  check(!keys.has(g.key),'DUPLICATE_ORDER');keys.add(g.key);
  check(!queues.has(o.business_date+':'+o.queue_number),'DUPLICATE_QUEUE');queues.add(o.business_date+':'+o.queue_number);
  check(Number(o.total_amount)===g.expectedTotal&&Number(o.item_total)===g.expectedTotal,'INCORRECT_TOTAL');
  if(g.orderId)check(g.orderId===o.id,'ORDER_ID_MISMATCH');
 }
 for(const g of j.guests)if(g.orderId)check(rows.orders.some(o=>o.id===g.orderId),'LOST_SUCCESSFUL_ORDER');
 return {sessions:rows.sessions.length,orders:rows.orders.length,duplicateOrders:0,duplicateQueues:0,lostSuccessfulOrders:0,incorrectTotals:0};
}
export function cleanupSQL(j,rows){
 validateOwned(j,rows,rows.sessionEvents);check(rows.foreignEvents===0,'FOREIGN_EVENTS_RETAIN_RECORDS');
 check(rows.orders.every(o=>o.status==='Pending Payment'&&!o.paid&&!o.held&&o.refunds===0),'STAFF_TOUCHED_ORDER_RETAIN_RECORDS');
 const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
 for(const r of [...rows.orders,...rows.sessions])check(UUID.test(r.id),'INVALID_ROW_ID');
 const ids=rows.orders.map(o=>quote(o.id)).join(',')||"'00000000-0000-0000-0000-000000000000'";
 const guests=rows.sessions.map(g=>quote(g.id)).join(',')||"'00000000-0000-0000-0000-000000000000'";
 const expected=j.guests.map(({vu,hash,key,expectedTotal})=>({vu,hash,key,expectedTotal}));
 return `begin;set local lock_timeout='2s';set local statement_timeout='5s';
 select id from private.guest_sessions where id in(${guests}) for update;
 select id from public.orders where id in(${ids}) for update;
 do $$declare expected jsonb:=${quote(JSON.stringify(expected))}::jsonb;begin
 if (select count(*)from private.guest_sessions where id in(${guests}))<>${rows.sessions.length} then raise exception 'Session count changed';end if;
 if exists(select 1 from jsonb_array_elements(expected) e where not exists(select 1 from private.guest_sessions g where g.id in(${guests}) and g.token_hash=decode(e->>'hash','hex') and g.created_at>=${quote(new Date(j.startedAt).toISOString())}::timestamptz)) then raise exception 'Session provenance';end if;
 if (select count(*)from public.orders where id in(${ids}))<>${rows.orders.length} then raise exception 'Order count changed';end if;
 if exists(select 1 from public.orders where guest_session_id in(${guests}) and id not in(${ids})) then raise exception 'Foreign order';end if;
 if exists(select 1 from public.orders o join private.guest_sessions g on g.id=o.guest_session_id where o.id in(${ids}) and not exists(select 1 from jsonb_array_elements(expected) e where g.token_hash=decode(e->>'hash','hex') and o.idempotency_key=(e->>'key')::uuid and o.total_amount=(e->>'expectedTotal')::numeric and (select count(*)from public.order_items where order_id=o.id)=1 and (select sum(line_total)from public.order_items where order_id=o.id)=o.total_amount and not exists(select 1 from public.order_items where order_id=o.id and customer_note<>${quote('LOAD25:'+j.runId+':VU')}||lpad(e->>'vu',2,'0')))) then raise exception 'Order provenance';end if;
 if exists(select 1 from public.orders where id in(${ids}) and (not is_local_test or status<>'Pending Payment' or payment_confirmed_at is not null or payment_hold_until is not null)) then raise exception 'Staff activity';end if;
 if exists(select 1 from public.order_refunds where order_id in(${ids})) then raise exception 'Refund activity';end if;
 if (select count(*)from private.request_events where ip_hash=decode(${quote(j.ipHash)},'hex') and kind='session')<>${j.guests.length} then raise exception 'Unknown bootstrap';end if;
 if exists(select 1 from private.request_events where (guest_session_id in(${guests}) and ip_hash<>decode(${quote(j.ipHash)},'hex')) or (ip_hash=decode(${quote(j.ipHash)},'hex') and guest_session_id is not null and guest_session_id not in(${guests}))) then raise exception 'Foreign session activity';end if;
 end $$;
 -- LOCAL OPERATOR ONLY: scoped immutable-record cleanup, never application privilege.
 set local session_replication_role=replica;
 delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id in(${ids}));
 delete from public.order_items where order_id in(${ids});
 delete from public.order_status_history where order_id in(${ids});
 delete from public.orders where id in(${ids});
 delete from private.request_events where ip_hash=decode(${quote(j.ipHash)},'hex') and (guest_session_id is null or guest_session_id in(${guests}));
 delete from private.guest_sessions where id in(${guests});
 set local session_replication_role=origin;commit;`;
}
