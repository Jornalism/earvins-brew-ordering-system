-- READ ONLY, AFTER separately approved baseline application. Not run now.
begin transaction read only;
set local statement_timeout='10s';
select h.version,h.name,pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(h.statements[1],'UTF8')),'hex')=e.sha256 as source_matches
from supabase_migrations.schema_migrations h full join(values
('20261015000100','7e5519830283640bdb8cbf40cfe6a40ea967ffe241032fff67f79e1423cbb14e'),
('20261015000200','41772a58c86e942bba37f6359eacd1fa4b3ca6b51aacc27955e4442c5e9f6513'),
('20261015000300','d0c3d4d549f8d5b315121e971e91420e7ed019ba091cb2b67235a0ba5383a9c6'),
('20261015000400','0f23d508b1297cf7b01337e543a8fe3044b4d3f0ead7c7a88b64f7a1a02c4217'),
('20261015000500','175f16f1c8ecdff2d7496b38bc9ce83dab783aa93460a98f8fa93dda5a853122'),
('20261016000600','228710ae52fb139c2a38911cd29cec1b17e37b7900155e01642277a99b39a2c1'),
('20261016000700','0bd21c549873c49bb35ebe46ba3036d5e6c76cec64d6628547f2a0ad6b6af6bb'),
('20261017000800','f9715871b1c8f339ef7bb8033c60bc42ad6fd7b6bcc67af55d12b4896f875fc1'),
('20261018000900','789d4aba7cf916b786579c47c944efed84ebfcccec9b39be86fe9f643dc5f568'),
('20261018001000','4bd19653919d2a0c2aae6906db5b7718aa452932dcdcdbce0fa165f364cb6d59'),
('20261020001100','dcebd7a2551423dd25648e41ece6541d6b763a5a4ae1c3be47395dccf40a32bf'),
('20261020001200','2dee35942b6b099b325619f858b6d1fc680bd60a5bafa1bfc171eff613ecafe1'),
('20261020001300','533c972122ca119f7f4ac646c9cad3f6908cf6f1c262d07b39dcfe4448d5fbdc')
)e(version,sha256)on h.version=e.version order by h.version;
select n.nspname,c.relname,c.relrowsecurity from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname in('public','private')and c.relkind in('r','p')order by 1,2; -- exactly 21, every RLS=true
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
