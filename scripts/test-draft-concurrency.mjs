// Independent PG connections in a disposable, network-isolated restored copy.
import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {guardLocal,run,DB,ROOT} from './local-guest-db-tools.mjs';
await guardLocal();const token=randomUUID(),name='earvins-draft-test-'+token.slice(0,8),checks=[];let created=false;
const backup=JSON.parse(await readFile(new URL('tmp/phase5n-backup-current.json',ROOT),'utf8'));assert(backup.verified);
const source=JSON.parse(await run('docker',['inspect',DB]))[0];
const psql=(sql)=>run('docker',['exec','-i',name,'psql','-h','/tmp','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'],sql);
function binary(args,input){return new Promise((resolve,reject)=>{const p=spawn('docker',args,{windowsHide:true});p.stdout.resume();let error='';p.stderr.on('data',b=>error+=b);p.on('error',reject);p.on('close',code=>code?reject(new Error('Isolated restore failed '+(error.match(/ERROR:\s*([A-Z0-9]{5})/)?.[1]||code))):resolve());p.stdin.end(input);});}
const ok=(v,n)=>{assert(v,n);checks.push(n);};
try{
 await run('docker',['run','-d','--name',name,'--label',`earvins.draft.test=${token}`,'--network','none','--memory','1g','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,nosuid,size=512m','--tmpfs','/tmp:rw,nosuid,size=256m','--user','root','--entrypoint','bash',source.Config.Image,'-c',"chown postgres:postgres /var/lib/postgresql/data && chmod 700 /var/lib/postgresql/data && exec gosu postgres bash -c 'initdb -U supabase_admin -D /var/lib/postgresql/data --auth-local=trust --auth-host=reject && exec postgres -D /var/lib/postgresql/data -c listen_addresses= -c unix_socket_directories=/tmp -c shared_preload_libraries=pg_stat_statements'"]);created=true;
 const isolated=JSON.parse(await run('docker',['inspect',name]))[0];ok(isolated.HostConfig.NetworkMode==='none'&&Object.keys(isolated.HostConfig.PortBindings||{}).length===0,'isolated database has no network or host ports');
 let ready=false;for(let i=0;i<40;i++){try{await psql('select 1');ready=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}assert(ready);
 await binary(['exec','-i',name,'psql','-h','/tmp','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1'],(await readFile(backup.backupFolder+'/roles.sql','utf8')).replace(/^CREATE ROLE supabase_admin;\r?\n/m,''));
 await binary(['exec','-i',name,'pg_restore','-h','/tmp','-U','supabase_admin','-d','postgres','--exit-on-error'],await readFile(backup.backupFolder+'/database.dump'));
 await psql(await readFile(new URL('supabase/migrations/20261020001200_developer_product_drafts.sql',ROOT),'utf8'));
 const identity=(await psql("select user_id from public.user_roles where role='developer'and is_active limit 1;")).trim();assert(/^[0-9a-f-]{36}$/.test(identity));
 const category=(await psql('select id from public.categories where is_active limit 1;')).trim(),section=(await psql('select id from public.menu_sections where is_active limit 1;')).trim();
 const payload=n=>JSON.stringify({name:'LOCAL isolated concurrency '+n,description:'',categoryId:category,sectionId:section,basePrice:1,imageAlt:'Fixture',sizes:[{label:'16oz',price:1,active:true}],sweetness:[]});
 const begin=`begin;set local statement_timeout='8s';select set_config('request.jwt.claims','${JSON.stringify({sub:identity,role:'authenticated',aal:'aal2'})}',true);set local role authenticated;`;
 const call=(key,n,pause=0)=>psql(begin+`select public.create_product_draft('${key}','${payload(n)}')->>'productId';${pause?`select pg_sleep(${pause});`:''}commit;`).then(s=>s.trim().split(/\r?\n/).find(l=>/^[0-9a-f-]{36}$/.test(l)));
 const key=randomUUID();const a=call(key,'same',.6);await new Promise(r=>setTimeout(r,80));const b=call(key,'same');const ids=await Promise.all([a,b]);ok(ids[0]===ids[1]&&!!ids[0],'simultaneous same-key requests commit one stable product');
 ok((await psql(`select count(*)from private.product_creation_requests where request_id='${key}';`)).trim()==='1','one durable retry receipt');
 const distinct=await Promise.all(Array.from({length:4},(_,i)=>call(randomUUID(),'distinct '+i)));ok(new Set(distinct).size===4,'four independent distinct creations have unique IDs');
 const collision=await Promise.allSettled([call(randomUUID(),'collision',.2),call(randomUUID(),'collision')]);ok(collision.filter(x=>x.status==='fulfilled').length===1&&collision.some(x=>x.status==='rejected'&&x.reason.code==='23505'),'simultaneous duplicate identity rejects without partial product');
 const before=(await psql('select count(*)from private.product_creation_requests;')).trim();
 await assert.rejects(()=>psql(begin+`select public.create_product_draft('${randomUUID()}','${payload('bad').replace(section,'00000000-0000-4000-8000-000000000000')}');commit;`));
 ok((await psql('select count(*)from private.product_creation_requests;')).trim()===before,'failed transaction rolls back request reservation');
 ok((await psql("select count(*)from public.products where catalog_publication_state='draft'and (is_available or price_is_approved);")).trim()==='0','all committed fixture drafts remain unavailable and unapproved');
 ok((await psql('select count(*)from public.orders;')).trim()==='3','restored historical orders remain unchanged');
 console.log(JSON.stringify({passed:checks.length,checks,localSupabaseUntouched:true}));
}finally{
 if(created){const info=JSON.parse(await run('docker',['inspect',name]))[0];assert.equal(info.Config.Labels['earvins.draft.test'],token);await run('docker',['rm','-f','-v',name]);}
}
await writeFile(new URL('docs/phase-5p-concurrency-tests.json',ROOT),JSON.stringify({passed:checks.length,checks,isolatedContainerRemoved:true,localSupabaseUntouched:true},null,2)+'\n');
