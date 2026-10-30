-- Future read-only postcheck only; not executed by preparation.
begin transaction read only;set local statement_timeout='10s';
select version,encode(sha256(convert_to(statements[1],'UTF8')),'hex')as sha256 from supabase_migrations.schema_migrations order by version;
select n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')order by 1,2;
select n.nspname,p.proname,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE')as anon_execute,has_function_privilege('earvins_guest_server',p.oid,'EXECUTE')as guest_execute from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'order by 1,2;
select(select count(*)from public.products)as products,(select count(*)from public.orders)as orders,(select count(*)from public.cafe_tables)as tables,(select count(*)from public.user_roles)as staff_roles,(select count(*)from private.product_publication_audit)as publications;
select rolname,rolcanlogin,rolsuper,rolcreaterole,rolcreatedb,rolbypassrls from pg_roles where rolname like 'earvins%';
select has_column_privilege('anon','public.products','name','SELECT')as catalog_column,has_column_privilege('anon','public.products','price_approval_reason','SELECT')as private_approval_column,has_column_privilege('anon','public.products','catalog_review','SELECT')as private_review_column;
select policyname,permissive,roles,qual from pg_policies where schemaname='public'and tablename='products'and policyname='product_authenticated_staff_read';
rollback;
