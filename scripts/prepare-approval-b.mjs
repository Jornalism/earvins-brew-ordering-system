// Filesystem-only. Does not load environment credentials or open connections.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {productionBaseline} from './production-baseline.mjs';
import {transactionalBody} from './approval-a-sql.mjs';
const root=new URL('../',import.meta.url),all=await productionBaseline(),entry=transactionalBody(all[13]);
assert.equal(entry.version,'20261021001400');
assert.equal(entry.sha256,'8a3e4408061fe4da293b302dffdb3f8fd4a28f5a10bf6971eb2b3687a7a15b1d');
const a=JSON.parse(await readFile(new URL('deployment/approval-a/manifest.json',root),'utf8'));
assert.equal(a.entries.length,13);for(let i=0;i<13;i++)assert.equal(a.entries[i].sha256,all[i].sha256);
const lit=s=>"'"+s.replaceAll("'","''")+"'",sha=s=>createHash('sha256').update(s).digest('hex');
const expected=a.entries.map(e=>`(${lit(e.version)},${lit(e.sha256)})`).join(',\n');
const wrapper=`-- PROPOSED ONLY: separate hosted approval required. NO login/data provisioning.
-- Project yzcyhxokibfyprpbkrkv; one atomic 014 + ledger transaction.
begin;
set local lock_timeout='3s';set local statement_timeout='30s';
select pg_advisory_xact_lock(hashtextextended('earvins:approval-b:014',0));
do $guard$begin
 if current_database()<>'postgres' or current_user<>'postgres' or current_setting('server_version_num')::int not between 170000 and 179999 then raise exception 'Wrong operator/database/version';end if;
 if (select count(*)from supabase_migrations.schema_migrations)<>13 then raise exception 'Unexpected migration history; no retry';end if;
 if exists(select 1 from(values ${expected})e(version,sha256)left join supabase_migrations.schema_migrations h using(version)where h.version is null or cardinality(h.statements)<>1 or encode(sha256(convert_to(h.statements[1],'UTF8')),'hex')is distinct from e.sha256)then raise exception 'Baseline checksum mismatch';end if;
 if to_regclass('private.product_publication_audit')is not null or to_regprocedure('private.read_customer_catalog(uuid,uuid)')is not null or to_regprocedure('public.publish_product(uuid,timestamptz,bigint,text)')is not null then raise exception '014 capability already present';end if;
 if to_regnamespace('local_ordering')is not null or exists(select 1 from pg_roles where rolname like 'earvins_local%')then raise exception 'LOCAL overlay present';end if;
 if exists(select 1 from public.products)or exists(select 1 from public.orders)or exists(select 1 from public.cafe_tables)or exists(select 1 from public.user_roles)then raise exception 'Expected empty application baseline';end if;
end $guard$;
${entry.body}
insert into supabase_migrations.schema_migrations(version,name,statements)values(${lit(entry.version)},'production_catalog_publication',array[${lit(entry.canonical)}]);
do $verify$begin
 if(select count(*)from supabase_migrations.schema_migrations)<>14 or(select count(*)from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p'))<>22 then raise exception 'Unexpected history/table count';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')and not c.relrowsecurity)then raise exception 'RLS missing';end if;
 if exists(select 1 from public.products)or exists(select 1 from public.orders)or exists(select 1 from public.cafe_tables)or exists(select 1 from public.user_roles)then raise exception 'Unexpected initialization';end if;
end $verify$;
commit;
`;
const verify=`-- Future read-only postcheck only; not executed by preparation.
begin transaction read only;set local statement_timeout='10s';
select version,encode(sha256(convert_to(statements[1],'UTF8')),'hex')as sha256 from supabase_migrations.schema_migrations order by version;
select n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')order by 1,2;
select n.nspname,p.proname,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE')as anon_execute,has_function_privilege('earvins_guest_server',p.oid,'EXECUTE')as guest_execute from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'order by 1,2;
select(select count(*)from public.products)as products,(select count(*)from public.orders)as orders,(select count(*)from public.cafe_tables)as tables,(select count(*)from public.user_roles)as staff_roles,(select count(*)from private.product_publication_audit)as publications;
select rolname,rolcanlogin,rolsuper,rolcreaterole,rolcreatedb,rolbypassrls from pg_roles where rolname like 'earvins%';
select has_column_privilege('anon','public.products','name','SELECT')as catalog_column,has_column_privilege('anon','public.products','price_approval_reason','SELECT')as private_approval_column,has_column_privilege('anon','public.products','catalog_review','SELECT')as private_review_column;
select policyname,permissive,roles,qual from pg_policies where schemaname='public'and tablename='products'and policyname='product_authenticated_staff_read';
rollback;
`;
const directory=new URL('deployment/approval-b/',root);await mkdir(directory,{recursive:true});
await writeFile(new URL('014.proposed.sql',directory),wrapper);
await writeFile(new URL('verify-after.sql',directory),verify);
await writeFile(new URL('manifest.json',directory),JSON.stringify({status:'PROPOSED_NOT_EXECUTED',projectRef:'yzcyhxokibfyprpbkrkv',baselineSha256:a.sqlSha256,version:entry.version,source:entry.source,sourceSha256:entry.sha256,wrapperSha256:sha(wrapper),verificationSha256:sha(verify),expectedTables:22,expectedHistory:14,expectedApplicationRows:0,loginProvisioning:false},null,2)+'\n');
console.log(JSON.stringify({prepared:true,hostedConnections:0,wrapperSha256:sha(wrapper),expectedTables:22}));
