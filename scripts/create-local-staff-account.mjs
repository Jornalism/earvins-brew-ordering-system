// Operator-only LOCAL provisioning. Never import this file into application code.
// Credentials arrive through private entry/pipe, never argv, env or credential files.
import {createClient} from '@supabase/supabase-js';
import {mkdir,writeFile,access} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {privateDialog} from './local-staff-private-dialog.mjs';
import {ROOT,guardLocal,adminSql,run,assert,q} from './local-guest-db-tools.mjs';

const directory=new URL('tmp/local-staff-setup/',ROOT);
const resultFile=new URL('result.json',directory);
const base='http://127.0.0.1:54321';
let service,client,createdId='',completed=false,step='preflight';
async function catalog(){return JSON.parse(await adminSql(`select jsonb_build_object('count',count(*),'php1',count(*)filter(where base_price=1),'digest',md5(string_agg(id::text||':'||base_price::text||':'||price_is_approved::text||':'||price_is_test_placeholder::text,',' order by id))) from public.products;`));}
async function preflight(){
 await guardLocal();
 assert(await adminSql("select count(*) from supabase_migrations.schema_migrations where version='20261016000700';")==='1','007-required');
 const baseline=await catalog();assert(baseline.count===108&&baseline.php1===108,'catalog-baseline');
 try{await access(resultFile);throw Error('setup-result-exists');}catch(e){if(e.code!=='ENOENT')throw e;}
 return baseline;
}
async function privateInput(){
 let text='';for await(const chunk of process.stdin){text+=chunk.toString('utf8');assert(Buffer.byteLength(text)<=8192,'input-size');}
 const value=JSON.parse(text);text='';
 assert(value&&Object.keys(value).sort().join(',')==='email,password','input-shape');
 assert(typeof value.email==='string'&&value.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim()),'email-format');
 assert(typeof value.password==='string'&&value.password.length>=12&&value.password.length<=128,'password-policy');
 return {email:value.email.trim().toLowerCase(),password:value.password};
}
async function interactiveInput(){
 assert(process.stdin.isTTY&&process.stdout.isTTY,'private-terminal-required');
 let muted=false;
 const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
 const terminal=createInterface({input:process.stdin,output,terminal:true,historySize:0});
 try{
  console.log('LOCAL Supabase only. Use a unique local password, not a production password.');
  console.log('Password input is hidden. No credentials will be printed, saved to files or passed in command arguments.');
  const email=(await terminal.question('Your LOCAL login email: ')).trim().toLowerCase();
  assert(email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'email-format');
  process.stdout.write('LOCAL password (12-128 characters; hidden): ');muted=true;
  const password=await terminal.question('');muted=false;process.stdout.write('\n');
  process.stdout.write('Confirm LOCAL password (hidden): ');muted=true;
  const confirmation=await terminal.question('');muted=false;process.stdout.write('\n');
  assert(password===confirmation&&password.length>=12&&password.length<=128,'password-confirmation');
  return {email,password};
 }finally{muted=false;terminal.close();}
}
const localFetch=(input,init)=>{
 const url=new URL(typeof input==='string'?input:input instanceof URL?input.toString():input.url);
 assert(url.origin===base,'nonlocal-request');
 return fetch(input,{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
};
try{
 const before=await preflight();
 if(process.argv[2]==='--preflight'){console.log('LOCAL preflight passed: migration 007, 108 PHP 1 prices, no previous setup receipt.');process.exit(0);}
 assert(['--interactive','--private-stdin','--private-dialog'].includes(process.argv[2]),'Use private interactive entry');
 step='private-input';const input=process.argv[2]==='--private-dialog'?await privateDialog():process.argv[2]==='--interactive'?await interactiveInput():await privateInput();
 await mkdir(directory,{recursive:true});
 // Exclusive file creation prevents concurrent setup or silent reruns.
 await writeFile(resultFile,JSON.stringify({status:'in-progress',startedAt:new Date().toISOString()}),{flag:'wx'});
 const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
 const status=JSON.parse(raw.slice(raw.indexOf('{')));assert(status.API_URL===base,'nonlocal-api');
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch}};
 assert(status.SERVICE_ROLE_KEY&&status.ANON_KEY,'local-api-configuration');
 service=createClient(base,status.SERVICE_ROLE_KEY,options);client=createClient(base,status.ANON_KEY,options);
 step='create-new-local-account';
 const created=await service.auth.admin.createUser({email:input.email,password:input.password,email_confirm:true});
 if(created.error)throw Error('account-create-rejected');
 createdId=created.data.user.id;assert(/^[0-9a-f-]{36}$/i.test(createdId),'invalid-created-id');
 step='assign-developer-role';
 // The already-authorized local operator assigns an application role, not a
 // PostgreSQL LOGIN/SUPERUSER/BYPASSRLS role. No memberships/grants are altered.
 await adminSql(`insert into public.user_roles(user_id,role,is_active) values(${q(createdId)},'developer',true);`);
 step='verify-password-login';
 const login=await client.auth.signInWithPassword(input);input.password='';input.email='';
 assert(!login.error&&login.data.user?.id===createdId,'login-verification');
 const aal=await client.auth.mfa.getAuthenticatorAssuranceLevel();assert(!aal.error&&aal.data.currentLevel==='aal1','mfa-not-bypassed');
 assert(await adminSql(`select count(*) from public.user_roles r join auth.users u on u.id=r.user_id where r.user_id=${q(createdId)} and r.role='developer' and r.is_active and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp());`)==='1','role-verification');
 const after=await catalog();assert(before.digest===after.digest&&after.php1===108,'prices-changed-concurrently');
 await client.auth.signOut({scope:'local'});
 completed=true;
 await writeFile(resultFile,JSON.stringify({status:'created',createdAt:new Date().toISOString(),localUserId:createdId,role:'developer',passwordLoginVerified:true,mfaEnrollmentRequired:true,catalogUnchanged:true,products:108,php1Prices:108},null,2));
 console.log('LOCAL developer account created. Password login verified. MFA is still required.');
 console.log('Next: open http://127.0.0.1:3002/admin/orders and sign in privately.');
 console.log('Choose Set up authenticator, scan privately, and verify its six-digit code.');
}catch{
 let cleanup='not-required';
 if(createdId&&!completed){
  try{await client?.auth.signOut({scope:'local'});await adminSql(`delete from public.user_roles where user_id=${q(createdId)};`);const r=await service.auth.admin.deleteUser(createdId);assert(!r.error,'cleanup');cleanup='new-account-only-removed';}catch{cleanup='operator-review-required';}
 }
 try{await writeFile(new URL('failure.json',directory),JSON.stringify({status:'failed',step,cleanup,at:new Date().toISOString()},null,2));}catch{/* No credential-bearing fallback output. */}
 console.error(`LOCAL setup stopped at ${step}. No existing account was promoted or password reset. Cleanup: ${cleanup}.`);
 console.error('Do not retry over a previous setup receipt; review its credential-free status first.');
 process.exitCode=1;
}
