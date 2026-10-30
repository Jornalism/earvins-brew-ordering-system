-- PREPARATION ONLY. Remote execution requires separate read-only approval.
-- Metadata only; no credentials, customer rows, user identities or QR values.
-- Existing objects require review, not automatic migration retries.
begin transaction read only;
set local statement_timeout='10s';
set local lock_timeout='2s';
select current_setting('server_version_num')::integer as postgres_version_num,
 current_setting('transaction_read_only')='on' as read_only,
 exists(select 1 from pg_timezone_names where name='Asia/Manila') as manila_available,
 exists(select 1 from pg_language where lanname='plpgsql') as plpgsql_available;
select dependency,case when kind='relation' then to_regclass(dependency) is not null
 else to_regprocedure(dependency) is not null end as present
from(values('relation','auth.users'),('relation','storage.buckets'),('relation','storage.objects'),
 ('function','auth.uid()'),('function','auth.jwt()'),('function','pg_catalog.gen_random_uuid()'),
 ('function','pg_catalog.hashtextextended(text,bigint)'),('function','pg_catalog.pg_advisory_xact_lock(bigint)'),
 ('function','storage.allow_any_operation(text[])'))d(kind,dependency);
select table_schema,table_name,column_name,data_type from information_schema.columns
where (table_schema='auth' and table_name='users' and column_name in('id','is_anonymous','deleted_at','banned_until'))
 or (table_schema='storage' and table_name='buckets' and column_name in('id','name','public','file_size_limit','allowed_mime_types'))
 or (table_schema='storage' and table_name='objects' and column_name in('id','bucket_id','name','metadata'))
order by table_schema,table_name,column_name;
select n.nspname as schema_name,c.relname,c.relrowsecurity,c.relforcerowsecurity,
 has_table_privilege(current_user,c.oid,'REFERENCES') as can_reference,
 pg_has_role(current_user,c.relowner,'USAGE') as has_owner_privileges
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='auth' and c.relname='users') or (n.nspname='storage' and c.relname in('buckets','objects'));
select rolcreaterole as migration_connection_can_create_roles,
 rolsuper as migration_connection_superuser,rolbypassrls as migration_connection_bypassrls
from pg_roles where rolname=current_user;
select rolname,rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolinherit,rolbypassrls,rolreplication
from pg_roles where rolname like 'earvins\_%' escape '\';
select x.object_name,to_regclass(x.object_name) is not null as already_present
from(values('public.categories'),('public.products'),('public.product_sizes'),('public.product_sweetness_options'),
 ('public.product_images'),('public.cafe_tables'),('public.user_roles'),('public.orders'),('public.order_items'),
 ('public.order_item_customizations'),('public.order_status_history'),('public.daily_queue_counters'),
 ('public.order_refunds'),('private.security_settings'),('private.guest_sessions'),('private.request_events'))x(object_name);
select n.nspname as schema_name,c.relname,c.relrowsecurity,
 (select count(*)from pg_policies p where p.schemaname=n.nspname and p.tablename=c.relname) as policies
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind in('r','p') and n.nspname in('public','private')
 and c.relname in('categories','products','product_sizes','product_sweetness_options','product_images',
 'cafe_tables','user_roles','orders','order_items','order_item_customizations','order_status_history',
 'daily_queue_counters','order_refunds','security_settings','guest_sessions','request_events');
select e.enumlabel from pg_enum e join pg_type t on t.oid=e.enumtypid join pg_namespace n on n.oid=t.typnamespace
where n.nspname='public' and t.typname='order_status' order by e.enumsortorder;
select n.nspname,p.proname,p.prosecdef,p.proconfig,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where (n.nspname='private' and p.proname in('create_guest_session','place_order','read_guest_order',
 'is_staff','is_developer','allocate_queue','require_approved_order_item_price'))
 or (n.nspname='public' and p.proname in('save_existing_product','approve_product_prices',
 'rotate_table_qr','resolve_table_qr','transition_order','record_manual_refund'));
select to_regnamespace('local_ordering') is not null as forbidden_local_schema,
 exists(select 1 from pg_roles where rolname like 'earvins\_local\_%' escape '\') as forbidden_local_role,
 exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname like 'local\_%' escape '\') as forbidden_local_function,
 exists(select 1 from information_schema.columns where table_schema='public' and table_name='orders'
  and column_name='is_local_test') as local_overlay_column_requires_review;
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='earvins-product-images';
select policyname,cmd,roles,permissive from pg_policies where schemaname='storage' and tablename='objects' order by policyname;
select to_regclass('supabase_migrations.schema_migrations') is not null as migration_history_present;
-- After confirming history exists, inspect version identifiers separately, not
-- statement columns. Dashboard checks: project identity, exposed schemas, TOTP,
-- signup policy, Auth URL allowlist, Storage version and operation semantics.
rollback;
