// Offline tests only. No browser/server, environment loading or network database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {ORIGIN,PLAN,target,args,Metrics,marker,validateJournal,validateOwned,cleanupSQL} from './load25-core.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const journal=()=>({version:1,runId:id(1),origin:ORIGIN,startedAt:'2026-10-17T00:00:00.000Z',ipHash:'a'.repeat(64),guests:[{vu:1,hash:'b'.repeat(64),key:id(2),expectedTotal:2,orderId:id(3)}]});
const rows=()=>({sessions:[{id:id(4),hash:'b'.repeat(64),created_at:'2026-10-17T00:00:01Z'}],orders:[{id:id(3),hash:'b'.repeat(64),idempotency_key:id(2),is_local_test:true,notes:[marker(id(1),1)],business_date:'2026-10-17',queue_number:101,total_amount:2,item_total:2,status:'Pending Payment',paid:false,held:false,refunds:0}],sessionEvents:1,foreignEvents:0});
test('only 25 paced HTTP users are supported; no larger-level switch',()=>{
 assert.equal(PLAN.users,25);assert.equal(PLAN.rampSpacingMs,10000);assert.equal(PLAN.checkoutSpacingMs,10000);assert.equal(PLAN.trackingMs,20000);assert.equal(PLAN.productionAllowed,false);
 assert.equal(args([]).mode,'plan');assert.equal(args(['--execute-reviewed-25']).mode,'execute');assert.equal(args(['--cleanup-reviewed='+id(1)]).id,id(1));
 for(const a of [['--execute'],['--users=50'],['--origin=https://project.supabase.co'],['--execute-reviewed-25','--users=25'],['--cleanup-reviewed=../..']])assert.throws(()=>args(a));
});
test('strict loopback URL and QR validation rejects redirects/remote paths',()=>{
 for(const path of ['https://example.com','//example.com','/\\example.com','/admin','/api/admin/login','/api/catalog?remote=yes','/menu?qr=not-a-uuid','/menu?qr='+id(1)+'&qr='+id(2)])assert.throws(()=>target(path));
 assert.equal(target('/menu?qr='+id(1)).origin,ORIGIN);assert.equal(target('/api/catalog').origin,ORIGIN);
});
test('metrics separate intentional rejection, throttling, server and transport errors',()=>{
 const m=new Metrics();for(const [n,status]of [200,200,304,401,404,429,503,0].entries())m.add({start:n*1000,ms:n+1,status,bytes:status===304?0:10,kind:'fixture',expected:[401,404].includes(status)});
 const r=m.report();assert.equal(r.totalRequests,8);assert.equal(r.successfulRequests,3);assert.equal(r.intentionalSecurityRejections,2);assert.equal(r.rateLimited,1);assert.equal(r.serverErrors,1);assert.equal(r.transportFailures,1);assert.equal(r.successfulLatencyMs.p99,3);assert.equal(r.peakRollingRequestsPerMinute,8);
});
test('peak rate uses a rolling minute, not average elapsed rate',()=>{
 const m=new Metrics();for(const start of [0,1000,59000,60000,61000])m.add({start,ms:1,status:200,bytes:0,kind:'x'});assert.equal(m.report().peakRollingRequestsPerMinute,3);
});
test('valid exact provenance passes; incomplete sessions never authorize guessed cleanup',()=>{
 assert.equal(validateOwned(journal(),rows(),1).orders,1);assert.throws(()=>validateOwned(journal(),rows(),2),/UNIDENTIFIED_BOOTSTRAP/);
 const r=rows();r.sessions[0].created_at='2026-10-16T00:00:00Z';assert.throws(()=>validateOwned(journal(),r,1),/FOREIGN_OR_OLD/);
});
for(const [label,mutate] of [
 ['foreign session',r=>r.orders[0].hash='c'.repeat(64)],['wrong key',r=>r.orders[0].idempotency_key=id(20)],['not local',r=>r.orders[0].is_local_test=false],['untagged note',r=>r.orders[0].notes=['real customer']],['incorrect total',r=>r.orders[0].total_amount=99],['wrong response ID',r=>r.orders[0].id=id(99)],['missing successful order',r=>r.orders=[]],
])test('refuses '+label,()=>{const r=rows();mutate(r);assert.throws(()=>validateOwned(journal(),r,1));});
for(const [label,mutate] of [['payment',r=>r.orders[0].paid=true],['hold',r=>r.orders[0].held=true],['refund',r=>r.orders[0].refunds=1],['staff transition',r=>r.orders[0].status='Preparing'],['foreign events',r=>r.foreignEvents=1]])test('cleanup refuses '+label,()=>{const r=rows();mutate(r);assert.throws(()=>cleanupSQL(journal(),r));});
test('journal malformed/duplicate fields and SQL scope are rejected',()=>{
 const a=journal();a.guests.push({...a.guests[0]});assert.throws(()=>validateJournal(a));
 const b=journal();b.guests[0].expectedTotal='2';assert.throws(()=>validateJournal(b));
 const c=journal();c.guests[0].extra='$$;danger';assert.doesNotMatch(cleanupSQL(c,rows()),/danger/);
 const sql=cleanupSQL(journal(),rows());assert.match(sql,/for update/);assert.match(sql,/Order provenance/);assert.match(sql,/set local session_replication_role=replica/);assert.match(sql,/set local session_replication_role=origin;commit/);
 assert.doesNotMatch(sql,/truncate|disable row level|delete from public\.daily_queue|update public\.daily_queue|delete from public\.products|delete from storage\./i);
});
test('CLI default is offline and exposes no run execution',()=>{
 const result=spawnSync(process.execPath,[fileURLToPath(new URL('./load25-local.mjs',import.meta.url))],{encoding:'utf8',windowsHide:true});assert.equal(result.status,0);assert.equal(JSON.parse(result.stdout).status,'NOT_EXECUTED_REVIEW_REQUIRED');
});

// Actual cleanup SQL is also executed ONLY in a tiny in-memory PostgreSQL
// stand-in. This validates syntax/row scope, not remote privileges or load.
const require=createRequire(import.meta.url);
const {PGlite}=await import(pathToFileURL(require.resolve('@electric-sql/pglite',{paths:[fileURLToPath(new URL('../tmp/schema-tools/',import.meta.url))]})).href);
async function sandbox(change=''){
 const db=new PGlite();await db.exec(`create schema private;
 create table private.guest_sessions(id uuid primary key,token_hash bytea,created_at timestamptz);
 create table public.orders(id uuid primary key,guest_session_id uuid,is_local_test boolean,status text,payment_confirmed_at timestamptz,payment_hold_until timestamptz,idempotency_key uuid,total_amount numeric);
 create table public.order_items(id uuid primary key,order_id uuid,customer_note text,line_total numeric);
 create table public.order_item_customizations(order_item_id uuid);
 create table public.order_status_history(order_id uuid);
 create table public.order_refunds(order_id uuid);
 create table private.request_events(ip_hash bytea,guest_session_id uuid,kind text);
 create table public.daily_queue_counters(last_number integer);insert into public.daily_queue_counters values(101);
 insert into private.guest_sessions values('${id(4)}',decode('${'b'.repeat(64)}','hex'),'2026-10-17T00:00:01Z'),('${id(40)}',decode('${'c'.repeat(64)}','hex'),'2026-10-16T00:00:00Z');
 insert into public.orders values('${id(3)}','${id(4)}',true,'Pending Payment',null,null,'${id(2)}',2),('${id(30)}','${id(40)}',false,'Pending Payment',null,null,'${id(20)}',2);
 insert into public.order_items values('${id(5)}','${id(3)}','${marker(id(1),1)}',2),('${id(50)}','${id(30)}','Owner order',2);
 insert into private.request_events values(decode('${'a'.repeat(64)}','hex'),null,'session'),(decode('${'a'.repeat(64)}','hex'),'${id(4)}','order');
 create function private.no_delete() returns trigger language plpgsql as $$begin raise exception 'Immutable';end $$;
 create trigger no_delete before delete on public.orders for each row execute function private.no_delete();
 ${change}`);return db;
}
test('in-memory cleanup deletes only tagged fixture, preserving old order and counter',async()=>{
 const db=await sandbox();try{await db.exec(cleanupSQL(journal(),rows()));assert.equal((await db.query('select id from public.orders')).rows[0].id,id(30));assert.equal((await db.query('select count(*)::int n from private.guest_sessions')).rows[0].n,1);assert.equal((await db.query('select last_number from public.daily_queue_counters')).rows[0].last_number,101);}finally{await db.close();}
});
for(const [label,change]of [
 ['staff payment race',`update public.orders set status='Preparing',payment_confirmed_at=now() where id='${id(3)}';`],
 ['changed marker race',`update public.order_items set customer_note='Owner note' where order_id='${id(3)}';`],
 ['unknown bootstrap',`insert into private.request_events values(decode('${'a'.repeat(64)}','hex'),null,'session');`],
])test('in-memory cleanup rolls back on '+label,async()=>{const db=await sandbox(change);try{await assert.rejects(db.exec(cleanupSQL(journal(),rows())));await db.exec('rollback');assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n,2);}finally{await db.close();}});
test('runner has no hosted connection, signed upload or reset/grant path',async()=>{
 const code=await readFile(new URL('./load25-local.mjs',import.meta.url),'utf8');assert.doesNotMatch(code,/supabase\.co|db push|db reset|supabase link|grant |alter role|createUser|createSignedUploadUrl/);
 assert.match(code,/redirect:'error'/);assert.match(code,/localOrderConfig/);assert.match(code,/guardLocal/);assert.match(code,/portFree/);
});

test('private journal ACL uses typed SIDs and fails on PowerShell errors',async()=>{
 const code=await readFile(new URL('./load25-local.mjs',import.meta.url),'utf8');
 assert.match(code,/\$ErrorActionPreference='Stop'/);
 assert.match(code,/SecurityIdentifier\]::new\('S-1-5-18'\)/);
 assert.match(code,/FileSystemAccessRule\]::new\(\$taskSid/);
 assert.doesNotMatch(code,/New-Object System\.Security\.AccessControl\.FileSystemAccessRule\(/);
});
