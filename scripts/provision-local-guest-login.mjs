// Explicit operator command; never run by migrations, next build or application startup.
import { open, access, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomBytes, pbkdf2Sync, createHash, createHmac } from 'node:crypto';
import { LOGIN,CONFIG,q,assert,run,guardLocal,adminSql,loginSql,readConfig,audit } from './local-guest-db-tools.mjs';
let createdFile=false,createdRole=false;
function credentials(){
  const password=randomBytes(48).toString('base64url'),salt=randomBytes(16),iterations=32768;
  const salted=pbkdf2Sync(password,salt,iterations,32,'sha256');
  const stored=createHash('sha256').update(createHmac('sha256',salted).update('Client Key').digest()).digest('base64');
  const server=createHmac('sha256',salted).update('Server Key').digest('base64');salted.fill(0);
  return {password,verifier:`SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${stored}:${server}`};
}
const configuration=password=>`# LOCAL ONLY. Not loaded automatically by Next.js; never expose through NEXT_PUBLIC_.\nEARVINS_GUEST_DATABASE_URL=postgresql://${LOGIN}:${password}@127.0.0.1:54322/postgres\n`;
try{
  const mode=process.argv[2];assert(['--create','--verify','--resume','--rotate','--revoke'].includes(mode),'choose-explicit-local-mode');
  await guardLocal();
  // Read-only Git check. No Git index, branch or repository changes.
  await run('git',['check-ignore','--quiet','--','.env.guest-db.local']);
  if(mode==='--create'){
    try{await access(CONFIG);throw new Error('config-already-exists');}catch(e){if(e.code!=='ENOENT')throw e;}
    assert(await adminSql(`select count(*) from pg_roles where rolname=${q(LOGIN)};`)==='0','login-already-exists');
    const handle=await open(CONFIG,'wx',0o600);createdFile=true;
    try{
      const sid=(await run('powershell.exe',['-NoProfile','-Command','[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value'])).trim();
      assert(/^S-1-5-\d+(?:-\d+)+$/.test(sid),'invalid-owner-sid');
      // Restrict the EMPTY file before writing any secret on Windows.
      await run('icacls.exe',[fileURLToPath(CONFIG),'/inheritance:r','/grant:r',`*${sid}:(F)`,'*S-1-5-18:(F)']);
      const {password,verifier}=credentials();
      // Only a SCRAM verifier (never the plaintext password) reaches SQL.
      await adminSql(`begin;
        set local log_statement='none';
        set local log_min_error_statement='panic';
        create role ${LOGIN} login nosuperuser nocreatedb nocreaterole noinherit nobypassrls noreplication connection limit 8 password ${q(verifier)};
        grant earvins_guest_server to ${LOGIN} with inherit false, set true, admin false;
        grant connect on database postgres to ${LOGIN};
        alter role ${LOGIN} set search_path=pg_catalog;
        alter role ${LOGIN} set statement_timeout='5s';
        alter role ${LOGIN} set lock_timeout='2s';
        alter role ${LOGIN} set idle_in_transaction_session_timeout='10s';
        commit;`);createdRole=true;
      await handle.writeFile(configuration(password),'utf8');
      await handle.sync();
    }finally{await handle.close();}
  }
  let cfg=await readConfig();
  if(mode==='--rotate'||mode==='--revoke'){
    await audit({allowDisabled:true});
    await adminSql(`alter role ${LOGIN} nologin;select pg_terminate_backend(pid)from pg_stat_activity where usename=${q(LOGIN)} and pid<>pg_backend_pid();`);
    createdRole=true; // Any later failure keeps the login disabled.
    if(mode==='--revoke'){
      await adminSql(`revoke earvins_guest_server from ${LOGIN};`);
      console.log('PASS local login disabled, sessions terminated and guest membership revoked; configuration retained but unusable');
      process.exit(0);
    }
    const {password,verifier}=credentials();
    await adminSql(`begin;set local log_statement='none';set local log_min_error_statement='panic';alter role ${LOGIN} password ${q(verifier)};commit;`);
    const data=configuration(password),handle=await open(CONFIG,'r+');
    try{await handle.write(data,0,'utf8');await handle.truncate(Buffer.byteLength(data));await handle.sync();}finally{await handle.close();}
    await adminSql(`alter role ${LOGIN} login;`);cfg=await readConfig();
  }
  if(mode==='--resume'){
    await audit({allowDisabled:true});
    await adminSql(`alter role ${LOGIN} login;`);createdRole=true;
  }
  const identity=JSON.parse(await loginSql("select jsonb_build_object('session_user',session_user,'current_user',current_user,'tcp',inet_client_addr() is not null);",cfg.password));
  assert(identity.session_user===LOGIN&&identity.current_user===LOGIN&&identity.tcp,'incorrect-connection-identity');
  let wrongRejected=false;try{await loginSql('select 1;',randomBytes(48).toString('base64url'));}catch(e){assert(e.code==='28P01','password-authentication-not-confirmed');wrongRejected=true;}
  assert(wrongRejected,'password-authentication-bypassed');
  const report=await audit();
  console.log('PASS actual local TCP login and incorrect-password rejection (SCRAM)');
  console.log('PASS only guest-server SET membership; no admin, inherited or protected-table privileges');
  console.log(`AUDIT PUBLIC TEMP remains: ${report.public_temp}; default PUBLIC function execution for future private functions: ${report.private_default_function_public_execute}`);
  console.log('PASS local configuration is Git-ignored, ACL-restricted and separate from .env.local');
}catch(e){
  // Do not strand an active new role when creation or authentication fails.
  if(createdRole){try{await adminSql(`alter role ${LOGIN} nologin;`);}catch{}}
  if(createdFile&&!createdRole){try{await unlink(CONFIG);}catch{}}
  console.log(`FAIL local provisioning (${e.code||e.message}); any newly created role is disabled on failure`);process.exitCode=1;
}
