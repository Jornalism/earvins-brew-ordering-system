-- PREPARATION ONLY. Hosted execution requires separate remote-read approval.
-- Metadata only: no passwords, tokens, guest hashes, customer or order contents.
begin transaction read only;
select current_setting('server_version_num')::integer as postgres_version_num,
  r.rolcreaterole as migration_role_can_create_roles,r.rolsuper as migration_role_is_superuser,
  r.rolbypassrls as migration_role_bypasses_rls
from pg_roles r where r.rolname=current_user;
select to_regclass('auth.users') is not null as auth_users_exists,
  to_regprocedure('auth.uid()') is not null as auth_uid_exists,
  to_regprocedure('auth.jwt()') is not null as auth_jwt_exists,
  to_regclass('storage.buckets') is not null as storage_buckets_exists,
  to_regclass('storage.objects') is not null as storage_objects_exists,
  to_regprocedure('pg_catalog.gen_random_uuid()') is not null as core_uuid_exists,
  to_regprocedure('pg_catalog.sha256(bytea)') is not null as core_sha256_exists,
  to_regprocedure('pg_catalog.hashtextextended(text,bigint)') is not null as advisory_hash_exists,
  exists(select 1 from pg_language where lanname='plpgsql') as plpgsql_exists,
  exists(select 1 from pg_timezone_names where name='Asia/Manila') as manila_timezone_exists;
select table_schema,table_name,column_name,data_type from information_schema.columns
where (table_schema='auth' and table_name='users' and column_name in('id','is_anonymous'))
   or (table_schema='storage' and table_name='buckets' and column_name in('id','name','public','file_size_limit','allowed_mime_types'))
   or (table_schema='storage' and table_name='objects' and column_name in('id','bucket_id','name','metadata'))
order by table_schema,table_name,column_name;
-- Conflicts require review; do not skip/recreate objects or force history repair.
select x.object_name,to_regclass(x.object_name) is not null as relation_conflict
from(values('public.categories'),('public.products'),('public.product_sizes'),('public.product_sweetness_options'),
 ('public.product_images'),('public.cafe_tables'),('public.user_roles'),('public.orders'),('public.order_items'),
 ('public.order_item_customizations'),('public.order_status_history'),('public.daily_queue_counters'),('public.order_refunds'),
 ('private.security_settings'),('private.guest_sessions'),('private.request_events')) x(object_name);
select to_regtype('public.order_status') is not null as order_status_type_conflict,
  to_regtype('public.app_role') is not null as app_role_type_conflict,
  to_regnamespace('private') is not null as private_schema_requires_review;
select rolname as existing_target_role from pg_roles where rolname in('earvins_guest_server','earvins_maintenance');
select p.proname as existing_rpc_conflict from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in('rotate_table_qr','resolve_table_qr','transition_order','hold_counter_payment','record_manual_refund');
select n.nspname as schema_name,c.relname as managed_relation,c.relrowsecurity as rls_enabled,
  has_table_privilege(current_user,c.oid,'SELECT') as migration_role_can_read,
  has_table_privilege(current_user,c.oid,'REFERENCES') as migration_role_can_reference,
  pg_has_role(current_user,c.relowner,'USAGE') as migration_role_has_owner_privileges
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='auth' and c.relname='users') or (n.nspname='storage' and c.relname in('buckets','objects'));
select n.nspname as schema_name,d.defaclobjtype as object_type,d.defaclacl::text as default_acl
from pg_default_acl d left join pg_namespace n on n.oid=d.defaclnamespace
where n.nspname in('public','private') or d.defaclnamespace=0;
select p.policyname,p.cmd,p.roles,p.permissive from pg_policies p
where p.schemaname='storage' and p.tablename='objects' order by p.policyname;
select to_regclass('supabase_migrations.schema_migrations') is not null as migration_history_exists;
do $$ begin
  if to_regclass('storage.buckets') is not null then
    if exists(select 1 from storage.buckets where id='earvins-product-images' or name='earvins-product-images') then
      raise exception 'Target bucket already exists: stop and review';
    end if;
  end if;
end $$;
rollback;
-- Also check API Exposed Schemas in Dashboard: private must not be exposed.
-- This inventory does not verify actual API behavior or hidden inherited grants.
