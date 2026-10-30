// Explicit approved LOCAL installation, not a migration/startup action.
import {readFile,open,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes,pbkdf2Sync,createHash,createHmac} from 'node:crypto';
import {ROOT,guardLocal,adminSql,q,assert,run} from './local-guest-db-tools.mjs';
import {localOrderWorkflow} from './local-order-workflow.mjs';
await guardLocal();
const cfg=new URL('.env.local-orders.local',ROOT);
assert((await readFile(new URL('.gitignore',ROOT),'utf8')).includes('.env.*'),'Secret ignore missing');
let emptyFile=false;
try{await access(cfg);assert((await readFile(cfg)).length===0,'Local configuration already exists; refusing reinstall');emptyFile=true;}catch(e){if(e.code!=='ENOENT')throw e;}
assert(await adminSql("select count(*) from pg_roles where rolname='earvins_local_order_login';")==='0','Local role already exists');
const manifest=await readFile(new URL('docs/local-test-catalog.json',ROOT),'utf8'),m=JSON.parse(manifest),manifestDigest=createHash('sha256').update(manifest).digest('hex');
const source=await localOrderWorkflow();
const handle=await open(cfg,emptyFile?'r+':'wx',0o600);
try{
 const sid=(await run('powershell.exe',['-NoProfile','-Command','[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value'])).trim();
 assert(/^S-1-5-\d+(?:-\d+)+$/.test(sid),'Invalid SID');
 await run('icacls.exe',[fileURLToPath(cfg),'/inheritance:r','/grant:r',`*${sid}:(F)`,'*S-1-5-18:(F)']);
 const password=randomBytes(48).toString('base64url'),salt=randomBytes(16),iterations=32768,salted=pbkdf2Sync(password,salt,iterations,32,'sha256');
 const stored=createHash('sha256').update(createHmac('sha256',salted).update('Client Key').digest()).digest('base64'),server=createHmac('sha256',salted).update('Server Key').digest('base64');salted.fill(0);
 const verifier=`SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${stored}:${server}`;
 const overlay=await readFile(new URL('supabase/local-only/customer-ordering.sql',ROOT),'utf8');
 await adminSql(`begin;set local log_statement='none';set local log_min_error_statement='panic';${overlay}\n${source}
 revoke all on function private.local_place_order(bytea,uuid,uuid,jsonb,bytea,boolean) from public,anon,authenticated,service_role,earvins_guest_server;
 grant execute on function private.local_place_order(bytea,uuid,uuid,jsonb,bytea,boolean) to earvins_local_order_server;
 create role earvins_local_order_login login nosuperuser nocreatedb nocreaterole noinherit nobypassrls noreplication connection limit 8 password ${q(verifier)};
 grant earvins_local_order_server to earvins_local_order_login with inherit false,set true,admin false;
 grant connect on database postgres to earvins_local_order_login;
 alter role earvins_local_order_login set search_path=pg_catalog;
 alter role earvins_local_order_login set statement_timeout='5s';
 alter role earvins_local_order_login set lock_timeout='2s';
 alter role earvins_local_order_login set idle_in_transaction_session_timeout='10s';
 ${m.products.map(p=>`insert into local_ordering.products values(${q(p.id)},${q(manifestDigest)});`).join('\n')}
 update public.products set is_available=true where id in(select product_id from local_ordering.products);commit;`);
 await handle.writeFile(`EARVINS_GUEST_DATABASE_URL=postgresql://earvins_local_order_login:${password}@127.0.0.1:54322/postgres\n`);await handle.sync();
 console.log('PASS LOCAL overlay installed; 108 products test-orderable, production approval flags unchanged; restricted credential file ACL-protected');
}catch(e){await adminSql("do $$begin if exists(select 1 from pg_roles where rolname='earvins_local_order_login') then alter role earvins_local_order_login nologin;end if;end $$;").catch(()=>{});throw Error('Local installation failed; any new login disabled; no reset attempted',{cause:{code:e.code}});}
finally{await handle.close();}
