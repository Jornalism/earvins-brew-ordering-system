# Explicitly authorized READ-ONLY hosted inventory. No raw responses or secrets.
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class EarvinsReadCredential {
 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct CRED {
  public uint Flags, Type; public string Target, Comment; public long Written;
  public uint Size; public IntPtr Blob; public uint Persist, Count; public IntPtr Attributes;
  public string Alias, User;
 }
 [DllImport("advapi32", EntryPoint="CredReadW", CharSet=CharSet.Unicode, SetLastError=true)]
 static extern bool Read(string target,uint type,uint flags,out IntPtr credential);
 [DllImport("advapi32")] static extern void CredFree(IntPtr credential);
 public static string Load() {
  IntPtr p; if(!Read("Supabase CLI:supabase",1,0,out p)) return null;
  try { var c=Marshal.PtrToStructure<CRED>(p); byte[] b=new byte[c.Size]; Marshal.Copy(c.Blob,b,0,b.Length);
   var s=System.Text.Encoding.Unicode.GetString(b).TrimEnd('\0');
   if(!s.StartsWith("sbp_")) s=System.Text.Encoding.UTF8.GetString(b).TrimEnd('\0');
   Array.Clear(b,0,b.Length); return s;
  } finally { CredFree(p); }
 }
}
'@
$token = [EarvinsReadCredential]::Load()
if (!$token -or $token -notmatch '^sbp_') { Write-Output 'Credential unavailable; hosted inspection stopped.'; exit 1 }
$headers = @{Authorization="Bearer $token"}
function Read-Api([string]$path, [string]$query='') {
 if ($path -notmatch '^/v1/(projects(?:/[a-z0-9]{20}(?:/(?:config/auth|config/database/pooler|ssl-enforcement|database/backups|database/migrations|database/query/read-only))?)?)$') { throw 'Unapproved API path' }
 try {
  if ($query) {
   if (!$path.EndsWith('/database/query/read-only') -or $query -notmatch '^select ' -or $query -match '(?i)\b(insert|update|delete|alter|create|drop|truncate|grant|revoke|copy|pg_read_file|dblink)\b') { throw 'Unapproved query' }
   $value=Invoke-RestMethod -Uri ("https://api.supabase.com"+$path) -Headers $headers -Method Post -ContentType 'application/json' -Body (@{query=$query}|ConvertTo-Json -Compress) -TimeoutSec 20
  } else { $value=Invoke-RestMethod -Uri ("https://api.supabase.com"+$path) -Headers $headers -Method Get -TimeoutSec 20 }
  return @{ok=$true;value=$value;http=200}
 } catch { $status=0;try{$status=[int]$_.Exception.Response.StatusCode}catch{};return @{ok=$false;http=$status} }
}
try {
 $projects=Read-Api '/v1/projects'; if(!$projects.ok){throw 'Project listing unavailable'}
 $target=@($projects.value|Where-Object name -eq 'earvins-brew-ordering-system');if($target.Count-ne 1){throw 'Project selection ambiguous'}
 $project=$target[0];$root='/v1/projects/'+$project.id
 @{check='project';status=$project.status;region=$project.region;version=$project.database.version}|ConvertTo-Json -Compress
 $auth=Read-Api ($root+'/config/auth')
 if($auth.ok){@{check='auth';http=200;disable_signup=$auth.value.disable_signup;anonymous_auth=$auth.value.external_anonymous_users_enabled;totp_enroll=$auth.value.mfa_totp_enroll_enabled;totp_verify=$auth.value.mfa_totp_verify_enabled;site_is_local=($auth.value.site_url -match '^http://(localhost|127\.0\.0\.1)');redirect_count=@(($auth.value.uri_allow_list -split ',')|Where-Object{$_}).Count}|ConvertTo-Json -Compress}else{@{check='auth';http=$auth.http}|ConvertTo-Json -Compress}
 $ssl=Read-Api ($root+'/ssl-enforcement');@{check='ssl';http=$ssl.http;database_enforced=$ssl.value.currentConfig.database;applied=$ssl.value.appliedSuccessfully}|ConvertTo-Json -Compress
 $pool=Read-Api ($root+'/config/database/pooler');if($pool.ok){foreach($p in $pool.value){@{check='pooler';http=200;host=$p.db_host;port=$p.db_port;mode=$p.pool_mode;pool_size=$p.default_pool_size;max_clients=$p.max_client_conn;scram=$p.is_using_scram_auth}|ConvertTo-Json -Compress}}else{@{check='pooler';http=$pool.http}|ConvertTo-Json -Compress}
 $backup=Read-Api ($root+'/database/backups');@{check='backup';http=$backup.http;pitr=$backup.value.pitr_enabled;backup_count=if($backup.ok){@($backup.value.backups).Count}else{$null}}|ConvertTo-Json -Compress
 $history=Read-Api ($root+'/database/migrations');@{check='migration_history';http=$history.http;versions=if($history.ok){@($history.value|ForEach-Object{$_.version})}else{@()}}|ConvertTo-Json -Compress
 $query="select pg_catalog.json_build_object('version',pg_catalog.current_setting('server_version'),'extensions',(select pg_catalog.json_agg(extname) from pg_catalog.pg_extension),'application_tables',(select pg_catalog.json_agg(pg_catalog.json_build_object('schema',n.nspname,'name',c.relname,'rls',c.relrowsecurity,'force_rls',c.relforcerowsecurity)) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where c.relkind in('r','p') and n.nspname in('public','private')),'application_roles',(select pg_catalog.json_agg(pg_catalog.json_build_object('name',rolname,'login',rolcanlogin,'super',rolsuper,'bypass',rolbypassrls,'create_role',rolcreaterole,'create_db',rolcreatedb)) from pg_catalog.pg_roles where rolname like 'earvins%'),'storage_operation_helper',pg_catalog.to_regprocedure('storage.allow_any_operation(text[])') is not null,'policies',(select pg_catalog.json_agg(pg_catalog.json_build_object('schema',schemaname,'table',tablename,'name',policyname,'command',cmd,'roles',roles)) from pg_catalog.pg_policies where schemaname in('public','private','storage')),'buckets',(select pg_catalog.json_agg(pg_catalog.json_build_object('id',id,'public',public,'limit',file_size_limit,'mime',allowed_mime_types)) from storage.buckets),'manila',(select count(*)=1 from pg_catalog.pg_timezone_names where name='Asia/Manila')) as inventory"
 $sql=Read-Api ($root+'/database/query/read-only') $query
 if($sql.ok){@{check='readonly_sql';http=200;inventory=$sql.value}|ConvertTo-Json -Depth 12 -Compress}else{@{check='readonly_sql';http=$sql.http;note='No write-capable fallback attempted'}|ConvertTo-Json -Compress}
} catch { Write-Output 'Hosted inventory stopped safely; raw diagnostics suppressed.';exit 1 }
finally { $headers.Clear();$token=$null }
