// Real restricted connections, LOCAL only. No catalog/order mutations or grants.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {randomInt} from 'node:crypto';
import ts from 'typescript';
import pg from 'pg';
import {guardLocal,adminSql} from './local-guest-db-tools.mjs';
import {localOrderConfig} from './local-customer-tools.mjs';
await guardLocal();const config={databaseUrl:await localOrderConfig(),localTest:true};
const require=createRequire(import.meta.url);
const source=(await readFile(new URL('../src/lib/guest/database.ts',import.meta.url),'utf8')).replace("import 'server-only';",'').replace("import { Pool, type PoolClient } from 'pg';",`import pg from '${pathToFileURL(require.resolve('pg')).href}'; const {Pool}=pg;`).replace(/import \{ GuestError, type GuestConfig \} from '.\/config';/,"class GuestError extends Error {constructor(status,code){super(code);this.status=status;}} ");
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {guestTransaction:tx}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
let passed=0;async function check(name,fn){await fn();console.log('PASS '+name);passed++;}
await check('least-privilege role and request transaction',async()=>{const r=await tx(config,db=>db.query('select current_user, session_user'));assert.equal(r.rows[0].current_user,'earvins_local_order_server');assert.equal(r.rows[0].session_user,'earvins_local_order_login');});
await check('direct order read denied and rollback/cleanup recover',async()=>{await assert.rejects(tx(config,db=>db.query('select * from public.orders')),e=>e.code==='42501');await tx(config,db=>db.query('select 1'));});
await check('abort closes a blocked query without retained sockets',async()=>{const abort=new AbortController();const job=tx(config,db=>db.query('select pg_sleep(3)'),abort.signal);setTimeout(()=>abort.abort(),250);await assert.rejects(job);await tx(config,db=>db.query('select 1'));});
await check('independent transaction advisory locks release after commit',async()=>{const key=randomInt(1000000000,2000000000);let unlock;const held=new Promise(r=>unlock=r);let acquired;const ready=new Promise(r=>acquired=r);const first=tx(config,async db=>{await db.query('select pg_advisory_xact_lock($1)',[key]);acquired();await held;});await ready;try{const denied=await tx(config,db=>db.query('select pg_try_advisory_xact_lock($1) as value',[key]));assert.equal(denied.rows[0].value,false);}finally{unlock();await first;}const allowed=await tx(config,db=>db.query('select pg_try_advisory_xact_lock($1) as value',[key]));assert.equal(allowed.rows[0].value,true);});
await check('query failure followed by healthy new connection',async()=>{await assert.rejects(tx(config,db=>db.query('select 1/0')));await tx(config,db=>db.query('select 1'));});
await check('TLS required fails closed against SSL-disabled local database',async()=>{const client=new pg.Client({connectionString:config.databaseUrl,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:2000});try{await assert.rejects(client.connect(),e=>String(e.message).includes('does not support SSL'));}finally{await client.end().catch(()=>{});}});
// TCP close is immediate client-side; PostgreSQL may notice a disconnected
// pg_sleep only when the statement finishes (bounded by statement_timeout).
let remaining='';const until=Date.now()+6000;
do{remaining=await adminSql("select count(*) from pg_stat_activity where application_name='earvins-local-guest-http';");if(remaining==='0')break;await new Promise(r=>setTimeout(r,100));}while(Date.now()<until);
assert.equal(remaining,'0');
console.log(JSON.stringify({passed,remainingAppConnections:0,tlsRehearsal:'BLOCKED: local database SSL and pooler disabled; no settings changed'}));
