// Private LOCAL backup + isolated restore. No application account creation.
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {guardLocal,DB,adminSql,run} from './local-guest-db-tools.mjs';
const root=resolve(import.meta.dirname,'..'),id=randomUUID(),folder=join(root,'tmp','complete-menu-backup-'+id),name='earvins-menu-restore-'+id.slice(0,8);
const hash=b=>createHash('sha256').update(b).digest('hex');
const phase5k=process.argv[2]==='--phase5k';
const phase5n=process.argv[2]==='--phase5n';
const phase5r=process.argv[2]==='--phase5r';
const phase5s=process.argv[2]==='--phase5s';
assert(process.argv.length===(phase5k||phase5n||phase5r||phase5s?3:2),'Unsupported backup arguments');
const expectedProducts=phase5s?145:phase5r?144:phase5n?143:phase5k?120:108;
async function binary(args,input){return new Promise((res,rej)=>{const p=spawn('docker',args,{windowsHide:true}),chunks=[];let code='COMMAND',diagnostic='';const timer=setTimeout(()=>p.kill(),180000);p.stdout.on('data',b=>chunks.push(b));p.stderr.on('data',b=>{code=String(b).match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1]||code;diagnostic+=String(b);});p.on('error',()=>rej(Error('Backup process failed')));p.on('close',n=>{clearTimeout(timer);const message=(diagnostic.match(/ERROR:\s*([^\r\n]+)/)?.[1]||diagnostic.match(/error:\s*([^\r\n]+)/)?.[1]||code).replace(/SCRAM-SHA-256\S+|md5[a-f0-9]{32}|[A-Za-z0-9_+/=-]{40,}/g,'[redacted]').replace(/(?:postgres(?:ql)?|https?):\/\/\S+/g,'[endpoint]');if(n===0)res(Buffer.concat(chunks));else rej(Error('Backup/restore failed: '+message.slice(0,180)));});p.stdin.end(input);});}
await guardLocal();await mkdir(folder,{recursive:true});
const escaped=folder.replaceAll("'","''");
await run('powershell.exe',['-NoProfile','-Command',`$p='${escaped}';$sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User;$a=Get-Acl -LiteralPath $p;$a.SetAccessRuleProtection($true,$false);$a.SetAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')));$a.SetAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule('SYSTEM','FullControl','ContainerInherit,ObjectInherit','None','Allow')));Set-Acl -LiteralPath $p -AclObject $a`]);
const relations=JSON.parse(await adminSql("select jsonb_agg(format('%I.%I',n.nspname,c.relname)order by n.nspname,c.relname)from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in('public','private','auth','storage','supabase_migrations','local_ordering');"));
const fingerprintSql='select jsonb_object_agg(name,value)from('+relations.map(t=>`select '${t}' as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(row_to_json(x)::text,E'\\n' order by row_to_json(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t;';
const before=JSON.parse(await adminSql(fingerprintSql));
await writeFile(join(folder,'fingerprints.json'),JSON.stringify(before,null,2));
const imageInfo=JSON.parse(await run('docker',['inspect',DB]))[0];
let container=false,verified=false,stage='dump';
try{
 const dump=await binary(['exec',DB,'pg_dump','-U','supabase_admin','-d','postgres','-Fc']);assert(dump.length>10000);
 const globals=await binary(['exec',DB,'pg_dumpall','-U','supabase_admin','--globals-only']);
 const storage=await binary(['exec','supabase_storage_Earvins-Brew-Website','tar','-C','/mnt','-cf','-','.']);assert(storage.length>1000000);
 for(const [file,bytes]of[['database.dump',dump],['roles.sql',globals],['storage.tar',storage]])await writeFile(join(folder,file),bytes);
 await run('docker',['run','-d','--name',name,'--label',`earvins.menu.restore=${id}`,'--network','none','--memory','1g','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,nosuid,size=512m','--tmpfs','/tmp:rw,nosuid,size=256m','--user','root','--entrypoint','bash',imageInfo.Config.Image,'-c',"chown postgres:postgres /var/lib/postgresql/data && chmod 700 /var/lib/postgresql/data && exec gosu postgres bash -c 'initdb -U supabase_admin -D /var/lib/postgresql/data --auth-local=trust --auth-host=reject && exec postgres -D /var/lib/postgresql/data -c listen_addresses= -c unix_socket_directories=/tmp -c shared_preload_libraries=pg_stat_statements'"]);container=true;
 const inspect=JSON.parse(await run('docker',['inspect',name]))[0];assert.equal(inspect.HostConfig.NetworkMode,'none');assert.equal(Object.keys(inspect.HostConfig.PortBindings||{}).length,0);
 let ready=false;for(let i=0;i<40;i++){try{await run('docker',['exec',name,'psql','-h','/tmp','-U','supabase_admin','-d','postgres','-Atc','select 1']);ready=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}assert(ready,'Isolated restore not ready');
 // Restore the original role definitions into the disposable cluster only.
 // Match the source cluster's OID-10 bootstrap identity so PostgreSQL 17
 // preserves GRANTED BY provenance. No Auth account API is called.
 assert.equal(await adminSql("select rolname from pg_roles where oid=10;"),'supabase_admin');
 stage='restore roles';await binary(['exec','-i',name,'psql','-h','/tmp','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1'],globals.toString().replace(/^CREATE ROLE supabase_admin;\r?\n/m,''));
 stage='restore database';await binary(['exec','-i',name,'pg_restore','-h','/tmp','-U','supabase_admin','-d','postgres','--exit-on-error'],dump);
 const restored=JSON.parse((await run('docker',['exec','-i',name,'psql','-h','/tmp','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],fingerprintSql)).trim());
 const mismatches=Object.keys(before).filter(k=>JSON.stringify(restored[k])!==JSON.stringify(before[k]));
 assert.equal(mismatches.length,0,'Restored fingerprint mismatch in: '+mismatches.join(', '));
 assert.deepEqual(JSON.parse(await adminSql(fingerprintSql)),before,'Existing database changed during backup; do not import');
 await binary(['exec','-i',name,'bash','-c','mkdir /tmp/storage-restore && tar -xf - -C /tmp/storage-restore'],storage);
 stage='verify Storage';
 const originalStorage=await binary(['exec','supabase_storage_Earvins-Brew-Website','sh','-c','cd /mnt && find . -type f -print0 | sort -z | xargs -0 sha256sum']);
 const restoredStorage=await binary(['exec',name,'bash','-c','cd /tmp/storage-restore && find . -type f -print0 | sort -z | xargs -0 sha256sum']);
 assert.equal(hash(restoredStorage),hash(originalStorage),'Storage restore fingerprints differ');
 assert.equal(before['public.orders'].count,3);assert.equal(before['public.products'].count,expectedProducts);assert.equal(before['storage.objects'].count,expectedProducts);
 const receipt={verified:true,backupFolder:folder,localDatabase:DB,tablesCompared:relations.length,orders:3,products:expectedProducts,images:expectedProducts,storageFilesCompared:true,storageFingerprint:hash(originalStorage),databaseSha256:hash(dump),rolesSha256:hash(globals),storageSha256:hash(storage),fingerprintsSha256:hash(await readFile(join(folder,'fingerprints.json')))};
 await writeFile(join(folder,'verified.json'),JSON.stringify(receipt,null,2));
 await writeFile(join(root,'tmp',phase5s?'phase5s-backup-current.json':phase5r?'phase5r-backup-current.json':phase5n?'phase5n-backup-current.json':phase5k?'phase5k-backup-current.json':'complete-menu-backup-current.json'),JSON.stringify({backupFolder:folder,verified:true},null,2));verified=true;
 console.log(JSON.stringify({backupVerified:true,restoreTablesCompared:relations.length,orders:3,products:expectedProducts,recoverableImageObjects:expectedProducts,storageByteHashesMatch:true,privateBackupFolder:folder}));
}catch(error){console.log(JSON.stringify({backupVerified:false,stage,error:error.message,code:error.code||null,backupRetained:true}));process.exitCode=1;}
finally{if(container){const c=JSON.parse(await run('docker',['inspect',name]))[0];assert.equal(c.Config.Labels['earvins.menu.restore'],id);await run('docker',['rm','-f','-v',name]);}if(!verified)console.log('STOP: backup/restore not verified; catalog writes are prohibited.');}
