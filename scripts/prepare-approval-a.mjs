// Filesystem-only preparation. NO network, database connection or SQL execution.
import{productionBaseline}from'./production-baseline.mjs';
import{mkdir,writeFile}from'node:fs/promises';import{createHash}from'node:crypto';import assert from'node:assert/strict';
import{transactionalBody,storagePolicyGuard}from'./approval-a-sql.mjs';
const root=new URL('../',import.meta.url),all=await productionBaseline(),entries=all.slice(0,13);
assert.equal(all.length,14);assert.equal(entries.length,13);assert(!entries.some(e=>e.version.endsWith('001400')));
const sha=s=>createHash('sha256').update(s).digest('hex'),literal=s=>"'"+s.replaceAll("'","''")+"'";
const bodies=entries.map(transactionalBody);
const tables=[...new Set(bodies.flatMap(e=>[...e.body.matchAll(/\bcreate table\s+([a-z_]+\.[a-z_]+)/gi)].map(m=>m[1])))].sort();
const header=`-- PROPOSED Approval A ONLY. DO NOT EXECUTE without explicit approval and
-- verified operator backup/recovery. Project yzcyhxokibfyprpbkrkv ONLY.
-- Single transaction: 001-013 and migration bookkeeping; NO 014 or catalog.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('earvins:approval-a:001-013',0));
do $preflight$ begin
 if current_database()<>'postgres' or current_user<>'postgres' then raise exception 'Unexpected migration database/operator';end if;
 if current_setting('server_version_num')::integer not between 170000 and 179999 then raise exception 'PostgreSQL version changed';end if;
 if pg_catalog.to_regnamespace('private') is not null or pg_catalog.to_regclass('supabase_migrations.schema_migrations') is not null then raise exception 'Schema/history changed: STOP, do not retry';end if;
 if exists(select 1 from pg_catalog.pg_roles where rolname like 'earvins%')then raise exception 'Existing application roles';end if;
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in('r','p','S','v','m','f'))then raise exception 'Public schema changed';end if;
 if exists(select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public'and p.proname<>'rls_auto_enable')then raise exception 'Public routines changed';end if;
 if exists(select 1 from storage.buckets)or exists(select 1 from pg_catalog.pg_policies where schemaname='storage'and tablename='objects')then raise exception 'Storage baseline changed';end if;
 ${storagePolicyGuard}
 if pg_catalog.to_regprocedure('storage.allow_any_operation(text[])') is null or pg_catalog.to_regprocedure('auth.uid()') is null or pg_catalog.to_regprocedure('auth.jwt()') is null then raise exception 'Managed dependency missing';end if;
end $preflight$;
-- Standard-shaped Supabase migration history. No application privileges added.
create schema if not exists supabase_migrations;
create table supabase_migrations.schema_migrations(version text primary key,statements text[],name text);
alter table supabase_migrations.schema_migrations enable row level security;
revoke all on schema supabase_migrations from public,anon,authenticated,service_role;
revoke all on supabase_migrations.schema_migrations from public,anon,authenticated,service_role;
`;
const payload=bodies.map(e=>`\n-- ${e.source}; SHA256 ${e.sha256}\n${e.body}\ninsert into supabase_migrations.schema_migrations(version,name,statements)values(${literal(e.version)},${literal(e.source.split('/').at(-1).replace(/\.sql$/,''))},array[${literal(e.canonical)}]);\n`).join('');
const trailer=`
do $verify$ begin
 if (select count(*)from supabase_migrations.schema_migrations)<>13 then raise exception 'History mismatch';end if;
 if (select count(*)from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p'))<>${tables.length} then raise exception 'Table inventory mismatch';end if;
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')and not c.relrowsecurity)then raise exception 'RLS missing';end if;
 if exists(select 1 from public.products)or exists(select 1 from public.orders)or exists(select 1 from public.cafe_tables)or exists(select 1 from public.user_roles)then raise exception 'Unexpected application data';end if;
 if pg_catalog.to_regprocedure('private.read_customer_catalog(uuid,uuid)') is not null or pg_catalog.to_regprocedure('public.publish_product(uuid,timestamp with time zone,bigint,text)') is not null then raise exception 'Approval B capability present';end if;
 if (select count(*)from storage.buckets where id='earvins-product-images'and not public and file_size_limit=1048576 and allowed_mime_types=array['image/webp'])<>1 then raise exception 'Unsafe/missing image bucket';end if;
end $verify$;
commit;
`;
const sql=header+payload+trailer,dir=new URL('deployment/approval-a/',root);await mkdir(dir,{recursive:true});
const manifest={status:'PROPOSED_NOT_EXECUTED',projectName:'earvins-brew-ordering-system',projectRef:'yzcyhxokibfyprpbkrkv',region:'ap-southeast-1',excluded:'20261021001400',atomic:true,ledgerBootstrapRequiresApproval:true,sqlSha256:sha(sql),expectedTables:tables,entries:entries.map(e=>({version:e.version,source:e.source,sha256:e.sha256}))};
await writeFile(new URL('baseline-001-013.proposed.sql',dir),sql);
await writeFile(new URL('manifest.json',dir),JSON.stringify(manifest,null,2)+'\n');
const verification=`-- READ ONLY, AFTER separately approved baseline application. Not run now.
begin transaction read only;
set local statement_timeout='10s';
select h.version,h.name,pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(h.statements[1],'UTF8')),'hex')=e.sha256 as source_matches
from supabase_migrations.schema_migrations h full join(values
${entries.map(e=>`(${literal(e.version)},${literal(e.sha256)})`).join(',\n')}
)e(version,sha256)on h.version=e.version order by h.version;
select n.nspname,c.relname,c.relrowsecurity from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname in('public','private')and c.relkind in('r','p')order by 1,2; -- exactly ${tables.length}, every RLS=true
select rolname,rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolreplication from pg_catalog.pg_roles where rolname like 'earvins%'; -- two NOLOGIN/no-admin roles
select schemaname,tablename,policyname,cmd,roles,qual,with_check from pg_catalog.pg_policies where schemaname in('public','private','storage')order by 1,2,3;
select n.nspname,p.proname,p.prosecdef,p.proconfig,pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')as anon_execute,
pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')as authenticated_execute from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where n.nspname='private'order by p.proname; -- audit against reviewed baseline, empty search paths
select n.nspname,p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where n.nspname not in('pg_catalog','information_schema')and pg_catalog.has_schema_privilege('earvins_guest_server',n.oid,'USAGE')and pg_catalog.has_function_privilege('earvins_guest_server',p.oid,'EXECUTE')order by 1,2;
-- Guest allowlist only: create_guest_session, place_order, read_guest_order.
select e.enumlabel from pg_catalog.pg_enum e join pg_catalog.pg_type t on t.oid=e.enumtypid join pg_catalog.pg_namespace n on n.oid=t.typnamespace
where n.nspname='public'and t.typname='order_status'order by e.enumsortorder;
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='earvins-product-images';
select(select count(*)from public.products)as products,(select count(*)from public.orders)as orders,(select count(*)from public.cafe_tables)as tables,(select count(*)from public.user_roles)as staff_roles; -- all zero
select pg_catalog.to_regprocedure('private.read_customer_catalog(uuid,uuid)')is null as no_014_catalog,
pg_catalog.to_regprocedure('public.publish_product(uuid,timestamp with time zone,bigint,text)')is null as no_014_publication,
pg_catalog.to_regnamespace('local_ordering')is null as no_local_overlay;
rollback;
`;
await writeFile(new URL('verify-after.sql',dir),verification);
console.log(JSON.stringify({preparationOnly:true,migrations:entries.length,expectedTables:tables.length,packageSha256:manifest.sqlSha256,hostedCalls:0,sqlExecuted:false}));
