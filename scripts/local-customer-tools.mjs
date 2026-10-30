import {readFile} from 'node:fs/promises';
import {Client} from 'pg';
import {fileURLToPath} from 'node:url';
import {ROOT,run,assert} from './local-guest-db-tools.mjs';
export async function localOrderConfig(){
 const path=fileURLToPath(new URL('.env.local-orders.local',ROOT)).replaceAll("'","''");
 const acl=JSON.parse(await run('powershell.exe',['-NoProfile','-Command',`$a=Get-Acl -LiteralPath '${path}';$sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value;[pscustomobject]@{Protected=$a.AreAccessRulesProtected;Unexpected=@($a.Access|Where-Object{$_.IsInherited -or $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -notin @($sid,'S-1-5-18')}).Count}|ConvertTo-Json -Compress`]));
 assert(acl.Protected&&acl.Unexpected===0,'Unsafe local secret ACL');
 const text=(await readFile(path,'utf8')).trim();assert(text.startsWith('EARVINS_GUEST_DATABASE_URL=')&&!text.includes('\n'),'Invalid local config');
 const url=new URL(text.slice(text.indexOf('=')+1));assert(url.protocol==='postgresql:'&&url.hostname==='127.0.0.1'&&url.port==='54322'&&url.username==='earvins_local_order_login'&&url.pathname==='/postgres'&&!url.search,'Invalid local target');
 return url.toString();
}
export async function localOrderSql(sql,args=[]){
 const db=new Client({connectionString:await localOrderConfig(),connectionTimeoutMillis:3000});
 try{await db.connect();await db.query('begin');await db.query('set local role earvins_local_order_server');const r=await db.query(sql,args);await db.query('commit');return r.rows;}
 catch(e){await db.query('rollback').catch(()=>{});throw Object.assign(new Error('Local database test request failed'),{code:e.code});}
 finally{await db.end();}
}
