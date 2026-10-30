// Local operator/test tooling only. Never import into frontend or application code.
import { spawn } from 'node:child_process';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
export const ROOT=new URL('../',import.meta.url);
export const DB='supabase_db_Earvins-Brew-Website';
export const LOGIN='earvins_guest_login_local';
export const CONFIG=new URL('.env.guest-db.local',ROOT);
export const q=s=>`'${String(s).replaceAll("'","''")}'`;
export function assert(ok,label='assertion'){if(!ok)throw new Error(label);}
export function run(cmd,args,input){
  const childEnv={...process.env,DO_NOT_TRACK:'1'};
  // Windows PowerShell cannot load PowerShell 7's modules inherited from the
  // parent shell. Let this child build its native module path; no system edit.
  if(cmd.toLowerCase()==='powershell.exe')for(const k of Object.keys(childEnv))if(k.toLowerCase()==='psmodulepath')delete childEnv[k];
  return new Promise((resolve,reject)=>{
    const p=spawn(cmd,args,{cwd:ROOT,windowsHide:true,env:childEnv});let out='',err='';
    p.stdout.on('data',x=>out+=x);p.stderr.on('data',x=>err+=x);
    p.on('error',()=>reject(new Error('process-start')));
    p.on('close',code=>code===0?resolve(out):reject(Object.assign(new Error('command-failed'),{
      code:err.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1]||(/password authentication failed/i.test(err)?'28P01':`exit-${code}`)
    })));
    p.stdin.end(input);
  });
}
export async function guardLocal(){
  const ctx=JSON.parse(await run('docker',['context','inspect']));assert(ctx[0].Endpoints.docker.Host.startsWith('npipe:'),'nonlocal-docker');
  try{await access(new URL('supabase/.temp/project-ref',ROOT));throw new Error('hosted-link-present');}catch(e){if(e.code!=='ENOENT')throw e;}
  const d=JSON.parse(await run('docker',['inspect',DB]))[0];assert(d.State.Running&&d.Name===`/${DB}`,'local-db-not-running');
  assert(d.NetworkSettings.Ports['5432/tcp'].some(p=>p.HostPort==='54322'),'unexpected-port');
  const count=await adminSql("select count(*) from supabase_migrations.schema_migrations where version in('20261015000100','20261015000200','20261015000300','20261015000400','20261015000500');");assert(count==='5','migration-precondition');
}
export async function adminSql(sql){return (await run('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'],sql)).trim();}
export async function readConfig(){
  const path=fileURLToPath(CONFIG).replaceAll("'","''");
  const acl=JSON.parse(await run('powershell.exe',['-NoProfile','-Command',`$a=Get-Acl -LiteralPath '${path}' -ErrorAction Stop; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value; $unexpected=@($a.Access | Where-Object { $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -notin @($sid,'S-1-5-18') -or $_.IsInherited }); [pscustomobject]@{Protected=$a.AreAccessRulesProtected; UnexpectedRules=$unexpected.Count} | ConvertTo-Json -Compress`]));
  assert(acl.Protected&&acl.UnexpectedRules===0,'unsafe-config-acl');
  const text=await readFile(CONFIG,'utf8');const lines=text.split(/\r?\n/).filter(s=>s&&!s.startsWith('#'));
  assert(lines.length===1&&lines[0].startsWith('EARVINS_GUEST_DATABASE_URL='),'invalid-local-config');
  const url=new URL(lines[0].slice('EARVINS_GUEST_DATABASE_URL='.length));
  assert(url.protocol==='postgresql:'&&url.hostname==='127.0.0.1'&&url.port==='54322'&&url.pathname==='/postgres'&&url.username===LOGIN&&url.password&&!url.search,'nonlocal-config');
  return {password:decodeURIComponent(url.password),url};
}
export async function loginSql(sql,password){
  // The password travels only through a non-echoing stdin pipe into PGPASSWORD.
  // psql authenticates through Docker Desktop's published local port (SCRAM),
  // not the container's 127.0.0.1 trust rule. It never authenticates as admin.
  assert(/^[A-Za-z0-9_-]{40,}$/.test(password),'unexpected-password-format');
  const shell='IFS= read -r PGPASSWORD; export PGPASSWORD PGCONNECT_TIMEOUT=5; exec psql -X -w -h host.docker.internal -p 54322 -U earvins_guest_login_local -d postgres -qAt -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate';
  return (await run('docker',['exec','-i',DB,'sh','-c',shell],`${password}\n${sql}`)).trim();
}
export async function audit({allowDisabled=false}={}){
  const value=JSON.parse(await adminSql(`select jsonb_build_object(
    'role',(select to_jsonb(r) from(select rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolinherit,rolbypassrls,rolreplication,rolconnlimit from pg_roles where rolname=${q(LOGIN)})r),
    'scoped_role',(select to_jsonb(r) from(select rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolinherit,rolbypassrls,rolreplication from pg_roles where rolname='earvins_guest_server')r),
    'memberships',(select coalesce(jsonb_agg(jsonb_build_object('role',t.rolname,'admin',m.admin_option,'inherit',m.inherit_option,'set',m.set_option)),'[]') from pg_auth_members m join pg_roles t on t.oid=m.roleid join pg_roles r on r.oid=m.member where r.rolname=${q(LOGIN)}),
    'protected_relation_grants',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private','auth','storage','vault') and c.relkind in('r','p','S','v','m') and(has_table_privilege(${q(LOGIN)},c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_table_privilege('earvins_guest_server',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))),
    'assumable_other_roles',(select count(*) from pg_roles r where r.rolname not in(${q(LOGIN)},'earvins_guest_server') and pg_has_role(${q(LOGIN)},r.oid,'SET')),
    'schema_create',(select count(*) from pg_namespace n where n.nspname not like 'pg_temp_%' and n.nspname not like 'pg_toast_temp_%' and(has_schema_privilege(${q(LOGIN)},n.oid,'CREATE') or has_schema_privilege('earvins_guest_server',n.oid,'CREATE'))),
    'guest_functions',(select jsonb_agg(n.nspname||'.'||p.proname order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname not in('pg_catalog','information_schema') and has_schema_privilege('earvins_guest_server',n.oid,'USAGE') and has_function_privilege('earvins_guest_server',p.oid,'EXECUTE')),
    'public_temp',has_database_privilege(${q(LOGIN)},'postgres','TEMP'),
    'default_acl_entries',(select count(*) from pg_default_acl),
    'private_default_function_public_execute',not exists(select 1 from pg_default_acl where defaclrole='postgres'::regrole and defaclnamespace=0 and defaclobjtype='f' and not exists(select 1 from aclexplode(defaclacl) where grantee=0 and privilege_type='EXECUTE'))
  );`));
  const r=value.role;assert(r&&(r.rolcanlogin||allowDisabled)&&!r.rolsuper&&!r.rolcreatedb&&!r.rolcreaterole&&!r.rolinherit&&!r.rolbypassrls&&!r.rolreplication&&r.rolconnlimit===8,'unsafe-login-flags');
  const s=value.scoped_role;assert(s&&!s.rolcanlogin&&!s.rolsuper&&!s.rolcreatedb&&!s.rolcreaterole&&!s.rolinherit&&!s.rolbypassrls&&!s.rolreplication,'unsafe-scoped-role-flags');
  assert(value.memberships.length===1&&value.memberships[0].role==='earvins_guest_server'&&!value.memberships[0].admin&&!value.memberships[0].inherit&&value.memberships[0].set,'unsafe-membership');
  assert(value.protected_relation_grants===0&&value.assumable_other_roles===0&&value.schema_create===0,'unexpected-effective-privileges');
  assert(JSON.stringify(value.guest_functions)===JSON.stringify(['private.create_guest_session','private.place_order','private.read_guest_order']),'unexpected-callable-functions');
  return value;
}
