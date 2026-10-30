-- PROPOSED Approval A ONLY. DO NOT EXECUTE without explicit approval and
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
 if not pg_catalog.pg_has_role(current_user,(select relowner from pg_catalog.pg_class where oid='storage.objects'::regclass),'USAGE')and not(
 exists(select 1 from pg_catalog.pg_settings where name='supautils.policy_grants'and context='sighup')
 and coalesce((pg_catalog.current_setting('supautils.policy_grants',true)::jsonb->current_user)?'storage.objects',false)
 )then raise exception 'Storage policy authorization unconfirmed: STOP for operator review';end if;
 if pg_catalog.to_regprocedure('storage.allow_any_operation(text[])') is null or pg_catalog.to_regprocedure('auth.uid()') is null or pg_catalog.to_regprocedure('auth.jwt()') is null then raise exception 'Managed dependency missing';end if;
end $preflight$;
-- Standard-shaped Supabase migration history. No application privileges added.
create schema if not exists supabase_migrations;
create table supabase_migrations.schema_migrations(version text primary key,statements text[],name text);
alter table supabase_migrations.schema_migrations enable row level security;
revoke all on schema supabase_migrations from public,anon,authenticated,service_role;
revoke all on supabase_migrations.schema_migrations from public,anon,authenticated,service_role;

-- supabase/migrations/20261015000100_schema.sql; SHA256 7e5519830283640bdb8cbf40cfe6a40ea967ffe241032fff67f79e1423cbb14e


create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Provision login credentials/membership separately after approval. No login or
-- password is created here, and these roles are never granted to browser roles.
create role earvins_guest_server nologin noinherit nobypassrls;
create role earvins_maintenance nologin noinherit nobypassrls;

create table private.security_settings (
  singleton boolean primary key default true check(singleton),
  guest_ttl interval not null default interval '7 days' check(guest_ttl between interval '1 hour' and interval '30 days'),
  expired_token_retention interval not null default interval '30 days' check(expired_token_retention >= interval '0 days'),
  order_retention interval default null check(order_retention is null or order_retention >= interval '365 days'),
  guest_per_minute integer not null default 3 check(guest_per_minute between 1 and 1000),
  guest_per_hour integer not null default 10 check(guest_per_hour between 1 and 10000),
  guest_unpaid_limit integer not null default 2 check(guest_unpaid_limit between 1 and 100),
  ip_challenge_per_minute integer not null default 30 check(ip_challenge_per_minute > 0),
  table_challenge_per_minute integer not null default 15 check(table_challenge_per_minute > 0),
  ip_sessions_per_hour integer not null default 120 check(ip_sessions_per_hour > 0),
  request_event_retention interval not null default interval '2 hours' check(request_event_retention between interval '2 hours' and interval '24 hours'),
  unpaid_expiry_enabled boolean not null default false,
  unpaid_ttl interval not null default interval '30 minutes' check(unpaid_ttl between interval '10 minutes' and interval '2 hours')
);
insert into private.security_settings default values;
create table private.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea unique check(token_hash is null or octet_length(token_hash)=32),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check(expires_at > created_at)
);
create index guest_expiry_idx on private.guest_sessions(expires_at);
create table private.request_events (
  id bigint generated always as identity primary key,
  guest_session_id uuid references private.guest_sessions(id) on delete restrict,
  ip_hash bytea not null check(octet_length(ip_hash)=32),
  table_id uuid,
  kind text not null check(kind in ('session','order')),
  created_at timestamptz not null default clock_timestamp()
);

create type public.order_status as enum (
  'Pending Payment', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'
);
create type public.app_role as enum ('cafe_admin', 'developer');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null unique check (length(btrim(name)) between 1 and 80),
  sort_order integer not null default 0,
  is_active boolean not null default true
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 160),
  description text not null default '' check (length(description) <= 2000),
  base_price numeric(12,2) not null check (base_price between 0 and 1000000),
  is_available boolean not null default true,
  is_archived boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index products_category_idx on public.products(category_id);
create table public.product_sizes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  label text not null check (length(btrim(label)) between 1 and 80),
  price numeric(12,2) not null check (price between 0 and 1000000),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique(product_id, label)
);
create table public.product_sweetness_options (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  label text not null check (length(btrim(label)) between 1 and 80),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique(product_id, label)
);
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products(id) on delete restrict,
  -- Relative path in a future dedicated Storage bucket; never a signed URL.
  storage_path text not null check (
    length(storage_path) between 1 and 500 and storage_path !~ '(^/|\.\.|://)'
  ),
  alt_text text not null default '' check (length(alt_text) <= 200),
  updated_at timestamptz not null default clock_timestamp()
);
create table public.cafe_tables (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null unique check (table_number between 1 and 9999),
  -- Random bearer identifier, not a sequential table number. Rotate when needed.
  qr_identifier uuid not null unique default gen_random_uuid(),
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
alter table private.request_events add foreign key(table_id) references public.cafe_tables(id) on delete restrict;
create index request_guest_time_idx on private.request_events(guest_session_id,created_at);
create index request_ip_time_idx on private.request_events(ip_hash,created_at);
create index request_table_time_idx on private.request_events(table_id,created_at);
create index request_time_idx on private.request_events(created_at);
create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role public.app_role not null,
  is_active boolean not null default true,
  can_cancel_paid boolean not null default false,
  can_record_refund boolean not null default false,
  granted_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);
create table public.daily_queue_counters (
  business_date date primary key,
  last_number integer not null check (last_number > 0)
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  guest_session_id uuid not null references private.guest_sessions(id) on delete restrict,
  table_id uuid not null references public.cafe_tables(id) on delete restrict,
  table_number_snapshot integer not null check (table_number_snapshot > 0),
  business_date date not null,
  queue_number integer not null check (queue_number > 0),
  idempotency_key uuid not null,
  -- Canonical submitted IDs/quantities/notes; no browser price or total fields.
  request_payload jsonb not null check (jsonb_typeof(request_payload) = 'object'),
  status public.order_status not null default 'Pending Payment',
  currency text not null default 'PHP' check (currency = 'PHP'),
  total_amount numeric(14,2) not null check (total_amount >= 0),
  payment_confirmed_at timestamptz,
  payment_confirmed_by uuid references auth.users(id) on delete restrict,
  cancellation_reason text check (length(btrim(cancellation_reason)) between 1 and 500),
  cancelled_by uuid references auth.users(id) on delete restrict,
  cancellation_actor text check(cancellation_actor in ('staff','system')),
  unpaid_expires_at timestamptz not null,
  payment_hold_until timestamptz,
  payment_hold_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  status_updated_at timestamptz not null default clock_timestamp(),
  unique(business_date, queue_number),
  unique(guest_session_id, idempotency_key),
  check (business_date = (created_at at time zone 'Asia/Manila')::date),
  check ((payment_confirmed_at is null) = (payment_confirmed_by is null)),
  check (status not in ('Preparing', 'Ready for Pickup', 'Completed') or payment_confirmed_at is not null),
  check ((status = 'Cancelled') = (cancellation_reason is not null)),
  check ((status = 'Cancelled') = (cancellation_actor is not null)),
  check (cancellation_actor is distinct from 'staff' or cancelled_by is not null)
);
create index orders_guest_created_idx on public.orders(guest_session_id, created_at desc);
create index orders_cancelled_by_idx on public.orders(cancelled_by);
create index orders_hold_by_idx on public.orders(payment_hold_by);
create index orders_unpaid_expiry_idx on public.orders(unpaid_expires_at) where status='Pending Payment';
create index orders_table_idx on public.orders(table_id);
create index orders_payment_actor_idx on public.orders(payment_confirmed_by);
create index orders_active_queue_idx on public.orders(business_date, queue_number)
  where status in ('Pending Payment', 'Preparing', 'Ready for Pickup');
create index orders_history_idx on public.orders(business_date, created_at desc)
  where status in ('Completed', 'Cancelled');
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  line_number integer not null check (line_number > 0),
  product_name_snapshot text not null check (length(btrim(product_name_snapshot)) between 1 and 160),
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12,2) not null check (unit_price between 0 and 1000000),
  line_total numeric(14,2) generated always as (quantity * unit_price) stored,
  customer_note text not null default '' check (length(customer_note) <= 500),
  unique(order_id, line_number)
);
create index order_items_product_idx on public.order_items(product_id);
create table public.order_item_customizations (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  kind text not null check (kind in ('size', 'sweetness')),
  size_option_id uuid references public.product_sizes(id) on delete restrict,
  sweetness_option_id uuid references public.product_sweetness_options(id) on delete restrict,
  label_snapshot text not null check (length(btrim(label_snapshot)) between 1 and 80),
  -- Sizes are full replacement prices, not surcharges. Sweetness is free.
  price_snapshot numeric(12,2) not null check (price_snapshot >= 0),
  unique(order_item_id, kind),
  check ((kind = 'size' and size_option_id is not null and sweetness_option_id is null)
      or (kind = 'sweetness' and sweetness_option_id is not null and size_option_id is null))
);
create index order_customizations_size_idx on public.order_item_customizations(size_option_id);
create index order_customizations_sweetness_idx on public.order_item_customizations(sweetness_option_id);
create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete restrict,
  from_status public.order_status,
  to_status public.order_status not null,
  actor_id uuid references auth.users(id) on delete restrict,
  actor_kind text not null check(actor_kind in ('guest','staff','system')),
  guest_session_id uuid references private.guest_sessions(id) on delete restrict,
  reason text check (length(reason) <= 500),
  changed_at timestamptz not null default clock_timestamp(),
  check ((actor_kind='staff' and actor_id is not null and guest_session_id is null)
    or (actor_kind='guest' and actor_id is null and guest_session_id is not null)
    or (actor_kind='system' and actor_id is null and guest_session_id is null))
);
create index order_history_order_idx on public.order_status_history(order_id, id);
create index order_history_actor_idx on public.order_status_history(actor_id);
create index order_history_guest_idx on public.order_status_history(guest_session_id);
create index user_roles_grantor_idx on public.user_roles(granted_by);

create table public.order_refunds (
  order_id uuid primary key references public.orders(id) on delete restrict,
  required_amount numeric(14,2) not null check(required_amount >= 0),
  status text not null default 'Pending' check(status in ('Pending','Recorded','Waived')),
  recorded_amount numeric(14,2) check(recorded_amount >= 0),
  cancellation_reason text not null,
  cancelled_by uuid not null references auth.users(id) on delete restrict,
  resolved_by uuid references auth.users(id) on delete restrict,
  resolution_reason text check(length(btrim(resolution_reason)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  resolved_at timestamptz,
  check ((status='Pending' and recorded_amount is null and resolved_by is null and resolved_at is null and resolution_reason is null)
    or (status='Recorded' and recorded_amount=required_amount and resolved_by is not null and resolved_at is not null and resolution_reason is not null)
    or (status='Waived' and recorded_amount=0 and resolved_by is not null and resolved_at is not null and resolution_reason is not null))
);
create index refund_cancelled_by_idx on public.order_refunds(cancelled_by);
create index refund_resolved_by_idx on public.order_refunds(resolved_by);

-- Revoke Supabase public-schema defaults explicitly, then whitelist later.
do $$ declare t text; begin
  foreach t in array array['categories','products','product_sizes','product_sweetness_options',
    'product_images','cafe_tables','user_roles','daily_queue_counters','orders',
    'order_items','order_item_customizations','order_status_history','order_refunds'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
revoke all on sequence public.order_status_history_id_seq from public, anon, authenticated, service_role;
alter table private.security_settings enable row level security;
alter table private.guest_sessions enable row level security;
alter table private.request_events enable row level security;
revoke all on all tables in schema private from public, anon, authenticated, service_role, earvins_guest_server, earvins_maintenance;
revoke all on all sequences in schema private from public, anon, authenticated, service_role, earvins_guest_server, earvins_maintenance;

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261015000100','20261015000100_schema',array['-- REVIEW DRAFT. Local preparation only; do not apply to the hosted project yet.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Provision login credentials/membership separately after approval. No login or
-- password is created here, and these roles are never granted to browser roles.
create role earvins_guest_server nologin noinherit nobypassrls;
create role earvins_maintenance nologin noinherit nobypassrls;

create table private.security_settings (
  singleton boolean primary key default true check(singleton),
  guest_ttl interval not null default interval ''7 days'' check(guest_ttl between interval ''1 hour'' and interval ''30 days''),
  expired_token_retention interval not null default interval ''30 days'' check(expired_token_retention >= interval ''0 days''),
  order_retention interval default null check(order_retention is null or order_retention >= interval ''365 days''),
  guest_per_minute integer not null default 3 check(guest_per_minute between 1 and 1000),
  guest_per_hour integer not null default 10 check(guest_per_hour between 1 and 10000),
  guest_unpaid_limit integer not null default 2 check(guest_unpaid_limit between 1 and 100),
  ip_challenge_per_minute integer not null default 30 check(ip_challenge_per_minute > 0),
  table_challenge_per_minute integer not null default 15 check(table_challenge_per_minute > 0),
  ip_sessions_per_hour integer not null default 120 check(ip_sessions_per_hour > 0),
  request_event_retention interval not null default interval ''2 hours'' check(request_event_retention between interval ''2 hours'' and interval ''24 hours''),
  unpaid_expiry_enabled boolean not null default false,
  unpaid_ttl interval not null default interval ''30 minutes'' check(unpaid_ttl between interval ''10 minutes'' and interval ''2 hours'')
);
insert into private.security_settings default values;
create table private.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea unique check(token_hash is null or octet_length(token_hash)=32),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check(expires_at > created_at)
);
create index guest_expiry_idx on private.guest_sessions(expires_at);
create table private.request_events (
  id bigint generated always as identity primary key,
  guest_session_id uuid references private.guest_sessions(id) on delete restrict,
  ip_hash bytea not null check(octet_length(ip_hash)=32),
  table_id uuid,
  kind text not null check(kind in (''session'',''order'')),
  created_at timestamptz not null default clock_timestamp()
);

create type public.order_status as enum (
  ''Pending Payment'', ''Preparing'', ''Ready for Pickup'', ''Completed'', ''Cancelled''
);
create type public.app_role as enum (''cafe_admin'', ''developer'');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ ''^[a-z0-9]+(-[a-z0-9]+)*$''),
  name text not null unique check (length(btrim(name)) between 1 and 80),
  sort_order integer not null default 0,
  is_active boolean not null default true
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ ''^[a-z0-9]+(-[a-z0-9]+)*$''),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 160),
  description text not null default '''' check (length(description) <= 2000),
  base_price numeric(12,2) not null check (base_price between 0 and 1000000),
  is_available boolean not null default true,
  is_archived boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index products_category_idx on public.products(category_id);
create table public.product_sizes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  label text not null check (length(btrim(label)) between 1 and 80),
  price numeric(12,2) not null check (price between 0 and 1000000),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique(product_id, label)
);
create table public.product_sweetness_options (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  label text not null check (length(btrim(label)) between 1 and 80),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique(product_id, label)
);
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products(id) on delete restrict,
  -- Relative path in a future dedicated Storage bucket; never a signed URL.
  storage_path text not null check (
    length(storage_path) between 1 and 500 and storage_path !~ ''(^/|\.\.|://)''
  ),
  alt_text text not null default '''' check (length(alt_text) <= 200),
  updated_at timestamptz not null default clock_timestamp()
);
create table public.cafe_tables (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null unique check (table_number between 1 and 9999),
  -- Random bearer identifier, not a sequential table number. Rotate when needed.
  qr_identifier uuid not null unique default gen_random_uuid(),
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
alter table private.request_events add foreign key(table_id) references public.cafe_tables(id) on delete restrict;
create index request_guest_time_idx on private.request_events(guest_session_id,created_at);
create index request_ip_time_idx on private.request_events(ip_hash,created_at);
create index request_table_time_idx on private.request_events(table_id,created_at);
create index request_time_idx on private.request_events(created_at);
create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role public.app_role not null,
  is_active boolean not null default true,
  can_cancel_paid boolean not null default false,
  can_record_refund boolean not null default false,
  granted_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);
create table public.daily_queue_counters (
  business_date date primary key,
  last_number integer not null check (last_number > 0)
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  guest_session_id uuid not null references private.guest_sessions(id) on delete restrict,
  table_id uuid not null references public.cafe_tables(id) on delete restrict,
  table_number_snapshot integer not null check (table_number_snapshot > 0),
  business_date date not null,
  queue_number integer not null check (queue_number > 0),
  idempotency_key uuid not null,
  -- Canonical submitted IDs/quantities/notes; no browser price or total fields.
  request_payload jsonb not null check (jsonb_typeof(request_payload) = ''object''),
  status public.order_status not null default ''Pending Payment'',
  currency text not null default ''PHP'' check (currency = ''PHP''),
  total_amount numeric(14,2) not null check (total_amount >= 0),
  payment_confirmed_at timestamptz,
  payment_confirmed_by uuid references auth.users(id) on delete restrict,
  cancellation_reason text check (length(btrim(cancellation_reason)) between 1 and 500),
  cancelled_by uuid references auth.users(id) on delete restrict,
  cancellation_actor text check(cancellation_actor in (''staff'',''system'')),
  unpaid_expires_at timestamptz not null,
  payment_hold_until timestamptz,
  payment_hold_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  status_updated_at timestamptz not null default clock_timestamp(),
  unique(business_date, queue_number),
  unique(guest_session_id, idempotency_key),
  check (business_date = (created_at at time zone ''Asia/Manila'')::date),
  check ((payment_confirmed_at is null) = (payment_confirmed_by is null)),
  check (status not in (''Preparing'', ''Ready for Pickup'', ''Completed'') or payment_confirmed_at is not null),
  check ((status = ''Cancelled'') = (cancellation_reason is not null)),
  check ((status = ''Cancelled'') = (cancellation_actor is not null)),
  check (cancellation_actor is distinct from ''staff'' or cancelled_by is not null)
);
create index orders_guest_created_idx on public.orders(guest_session_id, created_at desc);
create index orders_cancelled_by_idx on public.orders(cancelled_by);
create index orders_hold_by_idx on public.orders(payment_hold_by);
create index orders_unpaid_expiry_idx on public.orders(unpaid_expires_at) where status=''Pending Payment'';
create index orders_table_idx on public.orders(table_id);
create index orders_payment_actor_idx on public.orders(payment_confirmed_by);
create index orders_active_queue_idx on public.orders(business_date, queue_number)
  where status in (''Pending Payment'', ''Preparing'', ''Ready for Pickup'');
create index orders_history_idx on public.orders(business_date, created_at desc)
  where status in (''Completed'', ''Cancelled'');
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  line_number integer not null check (line_number > 0),
  product_name_snapshot text not null check (length(btrim(product_name_snapshot)) between 1 and 160),
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12,2) not null check (unit_price between 0 and 1000000),
  line_total numeric(14,2) generated always as (quantity * unit_price) stored,
  customer_note text not null default '''' check (length(customer_note) <= 500),
  unique(order_id, line_number)
);
create index order_items_product_idx on public.order_items(product_id);
create table public.order_item_customizations (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  kind text not null check (kind in (''size'', ''sweetness'')),
  size_option_id uuid references public.product_sizes(id) on delete restrict,
  sweetness_option_id uuid references public.product_sweetness_options(id) on delete restrict,
  label_snapshot text not null check (length(btrim(label_snapshot)) between 1 and 80),
  -- Sizes are full replacement prices, not surcharges. Sweetness is free.
  price_snapshot numeric(12,2) not null check (price_snapshot >= 0),
  unique(order_item_id, kind),
  check ((kind = ''size'' and size_option_id is not null and sweetness_option_id is null)
      or (kind = ''sweetness'' and sweetness_option_id is not null and size_option_id is null))
);
create index order_customizations_size_idx on public.order_item_customizations(size_option_id);
create index order_customizations_sweetness_idx on public.order_item_customizations(sweetness_option_id);
create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete restrict,
  from_status public.order_status,
  to_status public.order_status not null,
  actor_id uuid references auth.users(id) on delete restrict,
  actor_kind text not null check(actor_kind in (''guest'',''staff'',''system'')),
  guest_session_id uuid references private.guest_sessions(id) on delete restrict,
  reason text check (length(reason) <= 500),
  changed_at timestamptz not null default clock_timestamp(),
  check ((actor_kind=''staff'' and actor_id is not null and guest_session_id is null)
    or (actor_kind=''guest'' and actor_id is null and guest_session_id is not null)
    or (actor_kind=''system'' and actor_id is null and guest_session_id is null))
);
create index order_history_order_idx on public.order_status_history(order_id, id);
create index order_history_actor_idx on public.order_status_history(actor_id);
create index order_history_guest_idx on public.order_status_history(guest_session_id);
create index user_roles_grantor_idx on public.user_roles(granted_by);

create table public.order_refunds (
  order_id uuid primary key references public.orders(id) on delete restrict,
  required_amount numeric(14,2) not null check(required_amount >= 0),
  status text not null default ''Pending'' check(status in (''Pending'',''Recorded'',''Waived'')),
  recorded_amount numeric(14,2) check(recorded_amount >= 0),
  cancellation_reason text not null,
  cancelled_by uuid not null references auth.users(id) on delete restrict,
  resolved_by uuid references auth.users(id) on delete restrict,
  resolution_reason text check(length(btrim(resolution_reason)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  resolved_at timestamptz,
  check ((status=''Pending'' and recorded_amount is null and resolved_by is null and resolved_at is null and resolution_reason is null)
    or (status=''Recorded'' and recorded_amount=required_amount and resolved_by is not null and resolved_at is not null and resolution_reason is not null)
    or (status=''Waived'' and recorded_amount=0 and resolved_by is not null and resolved_at is not null and resolution_reason is not null))
);
create index refund_cancelled_by_idx on public.order_refunds(cancelled_by);
create index refund_resolved_by_idx on public.order_refunds(resolved_by);

-- Revoke Supabase public-schema defaults explicitly, then whitelist later.
do $$ declare t text; begin
  foreach t in array array[''categories'',''products'',''product_sizes'',''product_sweetness_options'',
    ''product_images'',''cafe_tables'',''user_roles'',''daily_queue_counters'',''orders'',
    ''order_items'',''order_item_customizations'',''order_status_history'',''order_refunds''] loop
    execute format(''alter table public.%I enable row level security'', t);
    execute format(''revoke all on public.%I from public, anon, authenticated, service_role'', t);
  end loop;
end $$;
revoke all on sequence public.order_status_history_id_seq from public, anon, authenticated, service_role;
alter table private.security_settings enable row level security;
alter table private.guest_sessions enable row level security;
alter table private.request_events enable row level security;
revoke all on all tables in schema private from public, anon, authenticated, service_role, earvins_guest_server, earvins_maintenance;
revoke all on all sequences in schema private from public, anon, authenticated, service_role, earvins_guest_server, earvins_maintenance;
commit;
']);

-- supabase/migrations/20261015000200_security_and_workflow.sql; SHA256 41772a58c86e942bba37f6359eacd1fa4b3ca6b51aacc27955e4442c5e9f6513


create function private.is_staff() returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(auth.jwt()->>'aal','aal1')='aal2' and exists (
    select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=auth.uid() and r.is_active and not coalesce(u.is_anonymous,false)
      and r.role in ('cafe_admin','developer'));
$$;
create function private.is_developer() returns boolean language sql stable security definer set search_path='' as $$
  select private.is_staff() and exists(select 1 from public.user_roles where user_id=auth.uid() and role='developer');
$$;
create function private.can_cancel_paid() returns boolean language sql stable security definer set search_path='' as $$
  select private.is_staff() and exists(select 1 from public.user_roles where user_id=auth.uid() and (role='developer' or can_cancel_paid));
$$;
create function private.can_record_refund() returns boolean language sql stable security definer set search_path='' as $$
  select private.is_staff() and exists(select 1 from public.user_roles where user_id=auth.uid() and (role='developer' or can_record_refund));
$$;
create function private.reject_delete() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Permanent deletion disabled; archive/deactivate instead' using errcode='42501'; end $$;
create function private.immutable_snapshot() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Historical snapshot is immutable' using errcode='42501'; end $$;
create function private.touch_product() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at:=clock_timestamp(); return new; end $$;
create trigger touch_product before update on public.products for each row execute function private.touch_product();
create function private.lock_option_parent() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.product_id<>old.product_id then raise exception 'Cannot reassign option product' using errcode='23514'; end if;
  perform 1 from public.products where id=new.product_id for update;
  return new;
end $$;
create trigger size_parent_lock before insert or update on public.product_sizes for each row execute function private.lock_option_parent();
create trigger sweetness_parent_lock before insert or update on public.product_sweetness_options for each row execute function private.lock_option_parent();

-- Column privileges prevent staff from providing/changing QR identifiers.
-- Rotation alone may change the identifier; no caller-supplied value is accepted.
create function public.rotate_table_qr(p_table_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
  if not private.is_staff() then raise exception 'MFA staff required' using errcode='42501'; end if;
  update public.cafe_tables set qr_identifier=gen_random_uuid() where id=p_table_id returning qr_identifier into v;
  if not found then raise exception 'Unknown table' using errcode='22023'; end if;
  return v;
end $$;

-- Server generates 32 random bytes, keeps only the token in an HttpOnly cookie,
-- hashes with SHA-256, and passes the 32-byte hash over its private DB connection.
create function private.create_guest_session(p_token_hash bytea,p_ip_hash bytea,p_challenge_verified boolean default false)
returns table(session_id uuid,expires_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare cfg private.security_settings; v_id uuid; v_exp timestamptz;
begin
  if p_token_hash is null or p_ip_hash is null or octet_length(p_token_hash)<>32 or octet_length(p_ip_hash)<>32 then
    raise exception 'Invalid hash length' using errcode='22023'; end if;
  select * into strict cfg from private.security_settings;
  perform pg_advisory_xact_lock(hashtextextended('guest-ip:'||encode(p_ip_hash,'hex'),0));
  if (select count(*) from private.request_events where ip_hash=p_ip_hash and kind='session' and created_at>clock_timestamp()-interval '1 hour')>=cfg.ip_sessions_per_hour
    and not coalesce(p_challenge_verified,false) then raise exception 'CAPTCHA required' using errcode='P0001'; end if;
  v_exp:=clock_timestamp()+cfg.guest_ttl;
  insert into private.guest_sessions(token_hash,expires_at) values(p_token_hash,v_exp) returning id into v_id;
  insert into private.request_events(ip_hash,kind) values(p_ip_hash,'session');
  return query select v_id,v_exp;
end $$;
create function private.require_guest(p_token_hash bytea) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if p_token_hash is null or octet_length(p_token_hash)<>32 then raise exception 'Guest session required' using errcode='42501'; end if;
  select id into v_id from private.guest_sessions where token_hash=p_token_hash and revoked_at is null and expires_at>clock_timestamp() for update;
  if not found then raise exception 'Guest session expired or invalid' using errcode='42501'; end if;
  return v_id;
end $$;

-- Isolated internal clock makes midnight tests possible by replacing ONLY the
-- function in the disposable test transaction. Production never reads a test GUC.
create function private.queue_clock() returns timestamptz language sql volatile set search_path='' as $$ select clock_timestamp() $$;
create function private.allocate_queue() returns table(business_date date,queue_number integer,allocated_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare v_time timestamptz; v_date date; v_number integer;
begin
  -- Single protected allocation lock, acquired BEFORE reading Manila date.
  perform pg_advisory_xact_lock(hashtextextended('earvins:queue-allocation',0));
  v_time:=private.queue_clock(); v_date:=(v_time at time zone 'Asia/Manila')::date;
  insert into public.daily_queue_counters as c(business_date,last_number) values(v_date,1)
    on conflict on constraint daily_queue_counters_pkey do update set last_number=c.last_number+1 returning last_number into v_number;
  return query select v_date,v_number,v_time;
end $$;

create function private.guard_order() returns trigger language plpgsql security definer set search_path='' as $$
declare worker boolean:=current_setting('role',true)='earvins_maintenance';
begin
  if tg_op='INSERT' then
    if new.status<>'Pending Payment' or new.payment_confirmed_at is not null or new.payment_confirmed_by is not null
      or new.cancellation_reason is not null or new.cancelled_by is not null or new.cancellation_actor is not null then
      raise exception 'New order must be Pending Payment' using errcode='23514'; end if;
    return new;
  end if;
  if (to_jsonb(new)-array['status','status_updated_at','payment_confirmed_at','payment_confirmed_by','cancellation_reason','cancelled_by','cancellation_actor','payment_hold_until','payment_hold_by'])
    is distinct from (to_jsonb(old)-array['status','status_updated_at','payment_confirmed_at','payment_confirmed_by','cancellation_reason','cancelled_by','cancellation_actor','payment_hold_until','payment_hold_by']) then
    raise exception 'Order identity/prices/queue/expiry immutable' using errcode='42501'; end if;
  if new.status=old.status then
    if not private.is_staff() or old.status<>'Pending Payment' or
      (to_jsonb(new)-array['payment_hold_until','payment_hold_by']) is distinct from (to_jsonb(old)-array['payment_hold_until','payment_hold_by']) then
      raise exception 'Only staff may place an unpaid counter hold' using errcode='42501'; end if;
    new.payment_hold_by:=auth.uid(); return new;
  end if;
  if not private.is_staff() and not (worker and old.status='Pending Payment' and new.status='Cancelled') then
    raise exception 'Authorized staff required' using errcode='42501'; end if;
  if not ((old.status='Pending Payment' and new.status in ('Preparing','Cancelled')) or
    (old.status='Preparing' and new.status in ('Ready for Pickup','Cancelled')) or
    (old.status='Ready for Pickup' and new.status in ('Completed','Cancelled'))) then
    raise exception 'Forbidden transition' using errcode='23514'; end if;
  if new.status='Cancelled' and old.payment_confirmed_at is not null and not private.can_cancel_paid() then
    raise exception 'Additional paid-cancellation authority required' using errcode='42501'; end if;
  if worker and not private.is_staff() then
    if not (select unpaid_expiry_enabled from private.security_settings) or old.unpaid_expires_at>clock_timestamp()
      or coalesce(old.payment_hold_until,'-infinity'::timestamptz)>clock_timestamp() then
      raise exception 'Order not eligible for expiry' using errcode='42501'; end if;
  end if;
  new.status_updated_at:=clock_timestamp();
  if old.status='Pending Payment' and new.status='Preparing' then
    new.payment_confirmed_at:=clock_timestamp(); new.payment_confirmed_by:=auth.uid();
  else new.payment_confirmed_at:=old.payment_confirmed_at;new.payment_confirmed_by:=old.payment_confirmed_by; end if;
  new.payment_hold_until:=old.payment_hold_until;new.payment_hold_by:=old.payment_hold_by;
  if new.status='Cancelled' then
    if new.cancellation_reason is null or length(btrim(new.cancellation_reason)) not between 1 and 500 then
      raise exception 'Cancellation reason required' using errcode='23514'; end if;
    new.cancelled_by:=case when worker and not private.is_staff() then null else auth.uid() end;
    new.cancellation_actor:=case when worker and not private.is_staff() then 'system' else 'staff' end;
  else new.cancellation_reason:=null;new.cancelled_by:=null;new.cancellation_actor:=null; end if;
  return new;
end $$;
create function private.audit_order() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    insert into public.order_status_history(order_id,from_status,to_status,actor_kind,guest_session_id)
      values(new.id,null,new.status,'guest',new.guest_session_id);
  elsif new.status is distinct from old.status then
    insert into public.order_status_history(order_id,from_status,to_status,actor_kind,actor_id,reason)
      values(new.id,old.status,new.status,coalesce(new.cancellation_actor,'staff'),
        case when new.cancellation_actor='system' then null else auth.uid() end,new.cancellation_reason);
    if new.status='Cancelled' and old.payment_confirmed_at is not null then
      insert into public.order_refunds(order_id,required_amount,cancellation_reason,cancelled_by)
        values(new.id,new.total_amount,new.cancellation_reason,new.cancelled_by);
    end if;
  end if;
  return new;
end $$;
create trigger order_guard before insert or update on public.orders for each row execute function private.guard_order();
create trigger order_audit after insert or update on public.orders for each row execute function private.audit_order();
do $$ declare t text; begin
  foreach t in array array['categories','products','product_sizes','product_sweetness_options','product_images','cafe_tables',
    'orders','order_items','order_item_customizations','order_status_history','daily_queue_counters','order_refunds'] loop
    execute format('create trigger no_delete before delete on public.%I for each row execute function private.reject_delete()',t);
  end loop;
  foreach t in array array['order_items','order_item_customizations','order_status_history'] loop
    execute format('create trigger no_update before update on public.%I for each row execute function private.immutable_snapshot()',t);
  end loop;
end $$;

create policy categories_public_read on public.categories for select to anon,authenticated using(is_active);
create policy categories_staff_read on public.categories for select to authenticated using((select private.is_staff()));
create policy categories_developer_insert on public.categories for insert to authenticated with check((select private.is_developer()));
create policy categories_developer_update on public.categories for update to authenticated using((select private.is_developer())) with check((select private.is_developer()));
create policy products_public_read on public.products for select to anon,authenticated using(not is_archived and exists(select 1 from public.categories c where c.id=category_id and c.is_active));
create policy products_staff_read on public.products for select to authenticated using((select private.is_staff()));
create policy products_developer_insert on public.products for insert to authenticated with check((select private.is_developer()));
create policy products_staff_update on public.products for update to authenticated using((select private.is_staff())) with check((select private.is_staff()));
do $$ declare t text; begin
  foreach t in array array['product_sizes','product_sweetness_options','product_images'] loop
    execute format('create policy catalog_read on public.%I for select to anon,authenticated using(%s exists(select 1 from public.products p where p.id=product_id))',t,case when t='product_images' then '' else 'is_active and' end);
    execute format('create policy staff_read on public.%I for select to authenticated using((select private.is_staff()))',t);
    execute format('create policy staff_insert on public.%I for insert to authenticated with check((select private.is_staff()))',t);
    execute format('create policy staff_update on public.%I for update to authenticated using((select private.is_staff())) with check((select private.is_staff()))',t);
  end loop;
end $$;
create policy tables_staff_read on public.cafe_tables for select to authenticated using((select private.is_staff()));
create policy tables_staff_insert on public.cafe_tables for insert to authenticated with check((select private.is_staff()));
create policy tables_staff_update on public.cafe_tables for update to authenticated using((select private.is_staff())) with check((select private.is_staff()));
create policy roles_read on public.user_roles for select to authenticated using(user_id=auth.uid() or (select private.is_developer()));
do $$ declare t text; begin
  foreach t in array array['orders','order_items','order_item_customizations','order_status_history','order_refunds'] loop
    execute format('create policy staff_read on public.%I for select to authenticated using((select private.is_staff()))',t);
  end loop;
end $$;
grant select on public.categories,public.products,public.product_sizes,public.product_sweetness_options,public.product_images to anon,authenticated;
grant select on public.cafe_tables,public.user_roles,public.orders,public.order_items,public.order_item_customizations,public.order_status_history,public.order_refunds to authenticated;
grant insert on public.categories,public.products,public.product_sizes,public.product_sweetness_options to authenticated;
-- First image association is developer-only; staff can replace the existing slot.
drop policy staff_insert on public.product_images;
create policy developer_insert on public.product_images for insert to authenticated with check((select private.is_developer()));
grant insert on public.product_images to authenticated;
grant insert(table_number,is_active) on public.cafe_tables to authenticated;
grant update(table_number,is_active) on public.cafe_tables to authenticated;
grant update(name,sort_order,is_active) on public.categories to authenticated;
grant update(category_id,name,description,base_price,is_available,is_archived) on public.products to authenticated;
grant update(label,price,is_active,sort_order) on public.product_sizes to authenticated;
grant update(label,is_active,sort_order) on public.product_sweetness_options to authenticated;
-- Image paths are fixed at creation; replacements overwrite the authorized object.
grant update(alt_text) on public.product_images to authenticated;

create function public.resolve_table_qr(p_qr_identifier uuid) returns table(table_number integer)
language sql stable security definer set search_path='' as $$
  select t.table_number from public.cafe_tables t where t.qr_identifier=p_qr_identifier and t.is_active;
$$;

-- No public/anonymous RPC for guest creation, submission or order reads.
create function private.place_order(p_token_hash bytea,p_qr_identifier uuid,p_idempotency_key uuid,p_items jsonb,
  p_ip_hash bytea,p_challenge_verified boolean default false) returns public.orders
language plpgsql security definer set search_path='' as $$
declare
  guest uuid; cfg private.security_settings; req jsonb; old_order public.orders; result public.orders;
  tab public.cafe_tables; prod public.products; sz public.product_sizes; sweet public.product_sweetness_options;
  item jsonb; price numeric(12,2); total numeric(14,2):=0; qty integer; line integer:=0; item_id uuid;
  queue record;
begin
  guest:=private.require_guest(p_token_hash); -- Per-guest row lock serializes limits and retries.
  if p_qr_identifier is null or p_idempotency_key is null or p_items is null or jsonb_typeof(p_items)<>'array'
    or p_ip_hash is null or octet_length(p_ip_hash)<>32 then raise exception 'Invalid request' using errcode='22023'; end if;
  if jsonb_array_length(p_items) not between 1 and 50 or octet_length(p_items::text)>32768 then
    raise exception 'Order request too large' using errcode='22023'; end if;
  req:=jsonb_build_object('qr_identifier',p_qr_identifier,'items',p_items);
  select * into old_order from public.orders where guest_session_id=guest and idempotency_key=p_idempotency_key;
  if found then
    if old_order.request_payload<>req then raise exception 'Idempotency conflict' using errcode='22023'; end if;
    return old_order; -- No allowance consumed, no new event/queue, even after QR deactivation.
  end if;
  select * into strict cfg from private.security_settings;
  if (select count(*) from public.orders where guest_session_id=guest and created_at>clock_timestamp()-interval '1 minute')>=cfg.guest_per_minute
    or (select count(*) from public.orders where guest_session_id=guest and created_at>clock_timestamp()-interval '1 hour')>=cfg.guest_per_hour
    or (select count(*) from public.orders where guest_session_id=guest and status='Pending Payment')>=cfg.guest_unpaid_limit then
    raise exception 'Guest order allowance reached; retry later' using errcode='P0001'; end if;
  -- Fixed lock order: guest -> IP -> table -> product(s) -> global allocation.
  perform pg_advisory_xact_lock(hashtextextended('order-ip:'||encode(p_ip_hash,'hex'),0));
  select * into tab from public.cafe_tables where qr_identifier=p_qr_identifier and is_active for update;
  if not found then raise exception 'Inactive or invalid table QR' using errcode='22023'; end if;
  if not coalesce(p_challenge_verified,false) and (
    (select count(*) from private.request_events where kind='order' and ip_hash=p_ip_hash and created_at>clock_timestamp()-interval '1 minute')>=cfg.ip_challenge_per_minute
    or (select count(*) from private.request_events where kind='order' and table_id=tab.id and created_at>clock_timestamp()-interval '1 minute')>=cfg.table_challenge_per_minute) then
    raise exception 'CAPTCHA required for unusual traffic' using errcode='P0001'; end if;
  perform p.id from public.products p where p.id in(select (x->>'product_id')::uuid from jsonb_array_elements(p_items) x) order by p.id for share;
  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item)<>'object' or exists(select 1 from jsonb_object_keys(item) k where k not in('product_id','quantity','size_option_id','sweetness_option_id','note')) then
      raise exception 'Unsupported item fields' using errcode='22023'; end if;
    if jsonb_typeof(item->'quantity') is distinct from 'number' or (item->>'quantity')!~'^[0-9]{1,2}$' then
      raise exception 'Quantity must be 1-99' using errcode='22023'; end if;
    qty:=(item->>'quantity')::integer;
    if qty<1 or (item ? 'note' and jsonb_typeof(item->'note')<>'string') or length(coalesce(item->>'note',''))>500 then
      raise exception 'Invalid quantity or note' using errcode='22023'; end if;
    select p.* into prod from public.products p join public.categories c on c.id=p.category_id
      where p.id=(item->>'product_id')::uuid and p.is_available and not p.is_archived and c.is_active for share of p,c;
    if not found then raise exception 'Unavailable product' using errcode='22023'; end if;
    price:=prod.base_price;
    if exists(select 1 from public.product_sizes where product_id=prod.id and is_active) then
      select * into sz from public.product_sizes where id=(item->>'size_option_id')::uuid and product_id=prod.id and is_active;
      if not found then raise exception 'Valid size required' using errcode='22023'; end if;
      price:=sz.price;
    elsif item->>'size_option_id' is not null then raise exception 'Unexpected size' using errcode='22023'; end if;
    if exists(select 1 from public.product_sweetness_options where product_id=prod.id and is_active) then
      select * into sweet from public.product_sweetness_options where id=(item->>'sweetness_option_id')::uuid and product_id=prod.id and is_active;
      if not found then raise exception 'Valid sweetness required' using errcode='22023'; end if;
    elsif item->>'sweetness_option_id' is not null then raise exception 'Unexpected sweetness' using errcode='22023'; end if;
    total:=total+price*qty;
  end loop;
  select * into queue from private.allocate_queue();
  insert into public.orders(guest_session_id,table_id,table_number_snapshot,business_date,queue_number,idempotency_key,
    request_payload,total_amount,created_at,status_updated_at,unpaid_expires_at)
    values(guest,tab.id,tab.table_number,queue.business_date,queue.queue_number,p_idempotency_key,req,total,
      queue.allocated_at,queue.allocated_at,queue.allocated_at+cfg.unpaid_ttl) returning * into result;
  for item in select value from jsonb_array_elements(p_items) loop
    line:=line+1;select * into strict prod from public.products where id=(item->>'product_id')::uuid;price:=prod.base_price;
    if item->>'size_option_id' is not null then select * into strict sz from public.product_sizes where id=(item->>'size_option_id')::uuid;price:=sz.price;end if;
    insert into public.order_items(order_id,product_id,line_number,product_name_snapshot,quantity,unit_price,customer_note)
      values(result.id,prod.id,line,prod.name,(item->>'quantity')::integer,price,coalesce(item->>'note','')) returning id into item_id;
    if item->>'size_option_id' is not null then
      insert into public.order_item_customizations(order_item_id,kind,size_option_id,label_snapshot,price_snapshot) values(item_id,'size',sz.id,sz.label,sz.price);end if;
    if item->>'sweetness_option_id' is not null then
      select * into strict sweet from public.product_sweetness_options where id=(item->>'sweetness_option_id')::uuid;
      insert into public.order_item_customizations(order_item_id,kind,sweetness_option_id,label_snapshot,price_snapshot) values(item_id,'sweetness',sweet.id,sweet.label,0);end if;
  end loop;
  insert into private.request_events(guest_session_id,ip_hash,table_id,kind) values(guest,p_ip_hash,tab.id,'order');
  return result;
end $$;
create function private.read_guest_order(p_token_hash bytea,p_order_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare guest uuid; ord public.orders; result jsonb;
begin
  guest:=private.require_guest(p_token_hash);
  select * into ord from public.orders where id=p_order_id and guest_session_id=guest;
  if not found then raise exception 'Order not found' using errcode='42501';end if;
  -- Curated response omits hashes, raw request/QR, staff UUIDs and internal session ID.
  select jsonb_build_object('id',ord.id,'queue_number',ord.queue_number,'business_date',ord.business_date,
    'table_number',ord.table_number_snapshot,'status',ord.status,'total',ord.total_amount,'currency',ord.currency,
    'unpaid_expires_at',ord.unpaid_expires_at,'payment_hold_until',ord.payment_hold_until,
    'items',coalesce((select jsonb_agg(jsonb_build_object('name',i.product_name_snapshot,'quantity',i.quantity,
      'unit_price',i.unit_price,'line_total',i.line_total,'note',i.customer_note,'customizations',
      coalesce((select jsonb_agg(jsonb_build_object('kind',c.kind,'label',c.label_snapshot,'price',c.price_snapshot))
        from public.order_item_customizations c where c.order_item_id=i.id),'[]'::jsonb)) order by i.line_number)
      from public.order_items i where i.order_id=ord.id),'[]'::jsonb)) into result;
  return result;
end $$;

create function public.transition_order(p_order_id uuid,p_expected_status public.order_status,p_next_status public.order_status,p_reason text default null)
returns public.orders language plpgsql security definer set search_path='' as $$
declare ord public.orders;
begin
  if not private.is_staff() then raise exception 'MFA staff required' using errcode='42501';end if;
  select * into ord from public.orders where id=p_order_id for update;
  if not found then raise exception 'Unknown order' using errcode='22023';end if;
  if ord.status is distinct from p_expected_status then raise exception 'Stale order state' using errcode='40001';end if;
  update public.orders set status=p_next_status,cancellation_reason=case when p_next_status='Cancelled' then p_reason else null end
    where id=p_order_id returning * into ord;return ord;
end $$;
create function public.hold_counter_payment(p_order_id uuid,p_minutes integer default 10) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare v timestamptz;
begin
  if not private.is_staff() then raise exception 'MFA staff required' using errcode='42501';end if;
  if p_minutes is null or p_minutes not between 1 and 15 then raise exception 'Hold must be 1-15 minutes' using errcode='22023';end if;
  update public.orders set payment_hold_until=greatest(coalesce(payment_hold_until,'-infinity'::timestamptz),clock_timestamp()+make_interval(mins=>p_minutes)),payment_hold_by=auth.uid()
    where id=p_order_id and status='Pending Payment' returning payment_hold_until into v;
  if not found then raise exception 'Unpaid order required' using errcode='22023';end if;return v;
end $$;
create function public.record_manual_refund(p_order_id uuid,p_amount numeric,p_reason text,p_waive boolean default false)
returns public.order_refunds language plpgsql security definer set search_path='' as $$
declare r public.order_refunds;
begin
  if not private.can_record_refund() or (coalesce(p_waive,false) and not private.is_developer()) then
    raise exception 'Additional refund authority required' using errcode='42501';end if;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 500 then raise exception 'Refund reason required' using errcode='22023';end if;
  select * into r from public.order_refunds where order_id=p_order_id for update;
  if not found or r.status<>'Pending' then raise exception 'Pending refund required' using errcode='22023';end if;
  if p_amount is null or p_amount<>(case when coalesce(p_waive,false) then 0 else r.required_amount end) then
    raise exception 'Record full refund amount; waiver requires developer' using errcode='22023';end if;
  update public.order_refunds set status=case when coalesce(p_waive,false) then 'Waived' else 'Recorded' end,
    recorded_amount=p_amount,resolved_by=auth.uid(),resolution_reason=p_reason,resolved_at=clock_timestamp()
    where order_id=p_order_id returning * into r;return r;
end $$;
create function private.expire_unpaid_orders(p_limit integer default 100) returns integer
language plpgsql security definer set search_path='' as $$
declare ord record; n integer:=0;
begin
  if current_setting('role',true)<>'earvins_maintenance' then raise exception 'Maintenance role required' using errcode='42501';end if;
  if not (select unpaid_expiry_enabled from private.security_settings) then return 0;end if;
  if p_limit is null or p_limit not between 1 and 1000 then raise exception 'Invalid batch size' using errcode='22023';end if;
  for ord in select id from public.orders where status='Pending Payment' and unpaid_expires_at<=clock_timestamp()
    and coalesce(payment_hold_until,'-infinity'::timestamptz)<=clock_timestamp()
    order by unpaid_expires_at for update skip locked limit p_limit loop
    update public.orders set status='Cancelled',cancellation_reason='Unpaid order expired; please place a new order at the counter if needed' where id=ord.id;
    n:=n+1;
  end loop;return n;
end $$;
create function private.clean_expired_guest_tokens() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  update private.guest_sessions set token_hash=null where token_hash is not null and
    expires_at<clock_timestamp()-(select expired_token_retention from private.security_settings);
  get diagnostics n=row_count;
  delete from private.request_events where created_at<clock_timestamp()-(select request_event_retention from private.security_settings);
  return n; -- No guest/order/history/refund rows are deleted.
end $$;

-- Expose invoker wrappers; privileged implementations stay outside API schemas.
alter function public.rotate_table_qr(uuid) set schema private;
alter function public.resolve_table_qr(uuid) set schema private;
alter function public.transition_order(uuid,public.order_status,public.order_status,text) set schema private;
alter function public.hold_counter_payment(uuid,integer) set schema private;
alter function public.record_manual_refund(uuid,numeric,text,boolean) set schema private;
create function public.rotate_table_qr(p_table_id uuid) returns uuid language sql volatile security invoker set search_path='' as $$select private.rotate_table_qr(p_table_id)$$;
create function public.resolve_table_qr(p_qr_identifier uuid) returns table(table_number integer) language sql stable security invoker set search_path='' as $$select * from private.resolve_table_qr(p_qr_identifier)$$;
create function public.transition_order(p_order_id uuid,p_expected_status public.order_status,p_next_status public.order_status,p_reason text default null)
returns public.orders language sql volatile security invoker set search_path='' as $$select private.transition_order(p_order_id,p_expected_status,p_next_status,p_reason)$$;
create function public.hold_counter_payment(p_order_id uuid,p_minutes integer default 10) returns timestamptz language sql volatile security invoker set search_path='' as $$select private.hold_counter_payment(p_order_id,p_minutes)$$;
create function public.record_manual_refund(p_order_id uuid,p_amount numeric,p_reason text,p_waive boolean default false) returns public.order_refunds language sql volatile security invoker set search_path='' as $$select private.record_manual_refund(p_order_id,p_amount,p_reason,p_waive)$$;

-- Explicit execution whitelist. Fresh private schema is a precondition.
do $$ declare f record; begin
  for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='private' or (n.nspname='public' and p.proname in('rotate_table_qr','resolve_table_qr',
      'transition_order','hold_counter_payment','record_manual_refund')) loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance',f.signature);
  end loop;
end $$;
grant usage on schema private to anon,authenticated,earvins_guest_server,earvins_maintenance;
grant usage on schema public to earvins_guest_server,earvins_maintenance;
grant execute on function private.is_staff(),private.is_developer() to authenticated;
grant execute on function public.resolve_table_qr(uuid),private.resolve_table_qr(uuid) to anon,authenticated;
grant execute on function public.rotate_table_qr(uuid),public.transition_order(uuid,public.order_status,public.order_status,text),
  public.hold_counter_payment(uuid,integer),public.record_manual_refund(uuid,numeric,text,boolean) to authenticated;
grant execute on function private.rotate_table_qr(uuid),private.transition_order(uuid,public.order_status,public.order_status,text),
  private.hold_counter_payment(uuid,integer),private.record_manual_refund(uuid,numeric,text,boolean) to authenticated;
grant execute on function private.create_guest_session(bytea,bytea,boolean),private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean),
  private.read_guest_order(bytea,uuid) to earvins_guest_server;
grant execute on function private.expire_unpaid_orders(integer),private.clean_expired_guest_tokens() to earvins_maintenance;
-- No runtime table access for server roles; their functions enforce every check.

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261015000200','20261015000200_security_and_workflow',array['-- LOCAL REVIEW DRAFT ONLY. Never apply remotely without separate approval.
begin;

create function private.is_staff() returns boolean language sql stable security definer set search_path='''' as $$
  select coalesce(auth.jwt()->>''aal'',''aal1'')=''aal2'' and exists (
    select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=auth.uid() and r.is_active and not coalesce(u.is_anonymous,false)
      and r.role in (''cafe_admin'',''developer''));
$$;
create function private.is_developer() returns boolean language sql stable security definer set search_path='''' as $$
  select private.is_staff() and exists(select 1 from public.user_roles where user_id=auth.uid() and role=''developer'');
$$;
create function private.can_cancel_paid() returns boolean language sql stable security definer set search_path='''' as $$
  select private.is_staff() and exists(select 1 from public.user_roles where user_id=auth.uid() and (role=''developer'' or can_cancel_paid));
$$;
create function private.can_record_refund() returns boolean language sql stable security definer set search_path='''' as $$
  select private.is_staff() and exists(select 1 from public.user_roles where user_id=auth.uid() and (role=''developer'' or can_record_refund));
$$;
create function private.reject_delete() returns trigger language plpgsql set search_path='''' as $$
begin raise exception ''Permanent deletion disabled; archive/deactivate instead'' using errcode=''42501''; end $$;
create function private.immutable_snapshot() returns trigger language plpgsql set search_path='''' as $$
begin raise exception ''Historical snapshot is immutable'' using errcode=''42501''; end $$;
create function private.touch_product() returns trigger language plpgsql set search_path='''' as $$
begin new.updated_at:=clock_timestamp(); return new; end $$;
create trigger touch_product before update on public.products for each row execute function private.touch_product();
create function private.lock_option_parent() returns trigger language plpgsql security definer set search_path='''' as $$
begin
  if tg_op=''UPDATE'' and new.product_id<>old.product_id then raise exception ''Cannot reassign option product'' using errcode=''23514''; end if;
  perform 1 from public.products where id=new.product_id for update;
  return new;
end $$;
create trigger size_parent_lock before insert or update on public.product_sizes for each row execute function private.lock_option_parent();
create trigger sweetness_parent_lock before insert or update on public.product_sweetness_options for each row execute function private.lock_option_parent();

-- Column privileges prevent staff from providing/changing QR identifiers.
-- Rotation alone may change the identifier; no caller-supplied value is accepted.
create function public.rotate_table_qr(p_table_id uuid) returns uuid
language plpgsql security definer set search_path='''' as $$
declare v uuid;
begin
  if not private.is_staff() then raise exception ''MFA staff required'' using errcode=''42501''; end if;
  update public.cafe_tables set qr_identifier=gen_random_uuid() where id=p_table_id returning qr_identifier into v;
  if not found then raise exception ''Unknown table'' using errcode=''22023''; end if;
  return v;
end $$;

-- Server generates 32 random bytes, keeps only the token in an HttpOnly cookie,
-- hashes with SHA-256, and passes the 32-byte hash over its private DB connection.
create function private.create_guest_session(p_token_hash bytea,p_ip_hash bytea,p_challenge_verified boolean default false)
returns table(session_id uuid,expires_at timestamptz)
language plpgsql security definer set search_path='''' as $$
declare cfg private.security_settings; v_id uuid; v_exp timestamptz;
begin
  if p_token_hash is null or p_ip_hash is null or octet_length(p_token_hash)<>32 or octet_length(p_ip_hash)<>32 then
    raise exception ''Invalid hash length'' using errcode=''22023''; end if;
  select * into strict cfg from private.security_settings;
  perform pg_advisory_xact_lock(hashtextextended(''guest-ip:''||encode(p_ip_hash,''hex''),0));
  if (select count(*) from private.request_events where ip_hash=p_ip_hash and kind=''session'' and created_at>clock_timestamp()-interval ''1 hour'')>=cfg.ip_sessions_per_hour
    and not coalesce(p_challenge_verified,false) then raise exception ''CAPTCHA required'' using errcode=''P0001''; end if;
  v_exp:=clock_timestamp()+cfg.guest_ttl;
  insert into private.guest_sessions(token_hash,expires_at) values(p_token_hash,v_exp) returning id into v_id;
  insert into private.request_events(ip_hash,kind) values(p_ip_hash,''session'');
  return query select v_id,v_exp;
end $$;
create function private.require_guest(p_token_hash bytea) returns uuid
language plpgsql security definer set search_path='''' as $$
declare v_id uuid;
begin
  if p_token_hash is null or octet_length(p_token_hash)<>32 then raise exception ''Guest session required'' using errcode=''42501''; end if;
  select id into v_id from private.guest_sessions where token_hash=p_token_hash and revoked_at is null and expires_at>clock_timestamp() for update;
  if not found then raise exception ''Guest session expired or invalid'' using errcode=''42501''; end if;
  return v_id;
end $$;

-- Isolated internal clock makes midnight tests possible by replacing ONLY the
-- function in the disposable test transaction. Production never reads a test GUC.
create function private.queue_clock() returns timestamptz language sql volatile set search_path='''' as $$ select clock_timestamp() $$;
create function private.allocate_queue() returns table(business_date date,queue_number integer,allocated_at timestamptz)
language plpgsql security definer set search_path='''' as $$
declare v_time timestamptz; v_date date; v_number integer;
begin
  -- Single protected allocation lock, acquired BEFORE reading Manila date.
  perform pg_advisory_xact_lock(hashtextextended(''earvins:queue-allocation'',0));
  v_time:=private.queue_clock(); v_date:=(v_time at time zone ''Asia/Manila'')::date;
  insert into public.daily_queue_counters as c(business_date,last_number) values(v_date,1)
    on conflict on constraint daily_queue_counters_pkey do update set last_number=c.last_number+1 returning last_number into v_number;
  return query select v_date,v_number,v_time;
end $$;

create function private.guard_order() returns trigger language plpgsql security definer set search_path='''' as $$
declare worker boolean:=current_setting(''role'',true)=''earvins_maintenance'';
begin
  if tg_op=''INSERT'' then
    if new.status<>''Pending Payment'' or new.payment_confirmed_at is not null or new.payment_confirmed_by is not null
      or new.cancellation_reason is not null or new.cancelled_by is not null or new.cancellation_actor is not null then
      raise exception ''New order must be Pending Payment'' using errcode=''23514''; end if;
    return new;
  end if;
  if (to_jsonb(new)-array[''status'',''status_updated_at'',''payment_confirmed_at'',''payment_confirmed_by'',''cancellation_reason'',''cancelled_by'',''cancellation_actor'',''payment_hold_until'',''payment_hold_by''])
    is distinct from (to_jsonb(old)-array[''status'',''status_updated_at'',''payment_confirmed_at'',''payment_confirmed_by'',''cancellation_reason'',''cancelled_by'',''cancellation_actor'',''payment_hold_until'',''payment_hold_by'']) then
    raise exception ''Order identity/prices/queue/expiry immutable'' using errcode=''42501''; end if;
  if new.status=old.status then
    if not private.is_staff() or old.status<>''Pending Payment'' or
      (to_jsonb(new)-array[''payment_hold_until'',''payment_hold_by'']) is distinct from (to_jsonb(old)-array[''payment_hold_until'',''payment_hold_by'']) then
      raise exception ''Only staff may place an unpaid counter hold'' using errcode=''42501''; end if;
    new.payment_hold_by:=auth.uid(); return new;
  end if;
  if not private.is_staff() and not (worker and old.status=''Pending Payment'' and new.status=''Cancelled'') then
    raise exception ''Authorized staff required'' using errcode=''42501''; end if;
  if not ((old.status=''Pending Payment'' and new.status in (''Preparing'',''Cancelled'')) or
    (old.status=''Preparing'' and new.status in (''Ready for Pickup'',''Cancelled'')) or
    (old.status=''Ready for Pickup'' and new.status in (''Completed'',''Cancelled''))) then
    raise exception ''Forbidden transition'' using errcode=''23514''; end if;
  if new.status=''Cancelled'' and old.payment_confirmed_at is not null and not private.can_cancel_paid() then
    raise exception ''Additional paid-cancellation authority required'' using errcode=''42501''; end if;
  if worker and not private.is_staff() then
    if not (select unpaid_expiry_enabled from private.security_settings) or old.unpaid_expires_at>clock_timestamp()
      or coalesce(old.payment_hold_until,''-infinity''::timestamptz)>clock_timestamp() then
      raise exception ''Order not eligible for expiry'' using errcode=''42501''; end if;
  end if;
  new.status_updated_at:=clock_timestamp();
  if old.status=''Pending Payment'' and new.status=''Preparing'' then
    new.payment_confirmed_at:=clock_timestamp(); new.payment_confirmed_by:=auth.uid();
  else new.payment_confirmed_at:=old.payment_confirmed_at;new.payment_confirmed_by:=old.payment_confirmed_by; end if;
  new.payment_hold_until:=old.payment_hold_until;new.payment_hold_by:=old.payment_hold_by;
  if new.status=''Cancelled'' then
    if new.cancellation_reason is null or length(btrim(new.cancellation_reason)) not between 1 and 500 then
      raise exception ''Cancellation reason required'' using errcode=''23514''; end if;
    new.cancelled_by:=case when worker and not private.is_staff() then null else auth.uid() end;
    new.cancellation_actor:=case when worker and not private.is_staff() then ''system'' else ''staff'' end;
  else new.cancellation_reason:=null;new.cancelled_by:=null;new.cancellation_actor:=null; end if;
  return new;
end $$;
create function private.audit_order() returns trigger language plpgsql security definer set search_path='''' as $$
begin
  if tg_op=''INSERT'' then
    insert into public.order_status_history(order_id,from_status,to_status,actor_kind,guest_session_id)
      values(new.id,null,new.status,''guest'',new.guest_session_id);
  elsif new.status is distinct from old.status then
    insert into public.order_status_history(order_id,from_status,to_status,actor_kind,actor_id,reason)
      values(new.id,old.status,new.status,coalesce(new.cancellation_actor,''staff''),
        case when new.cancellation_actor=''system'' then null else auth.uid() end,new.cancellation_reason);
    if new.status=''Cancelled'' and old.payment_confirmed_at is not null then
      insert into public.order_refunds(order_id,required_amount,cancellation_reason,cancelled_by)
        values(new.id,new.total_amount,new.cancellation_reason,new.cancelled_by);
    end if;
  end if;
  return new;
end $$;
create trigger order_guard before insert or update on public.orders for each row execute function private.guard_order();
create trigger order_audit after insert or update on public.orders for each row execute function private.audit_order();
do $$ declare t text; begin
  foreach t in array array[''categories'',''products'',''product_sizes'',''product_sweetness_options'',''product_images'',''cafe_tables'',
    ''orders'',''order_items'',''order_item_customizations'',''order_status_history'',''daily_queue_counters'',''order_refunds''] loop
    execute format(''create trigger no_delete before delete on public.%I for each row execute function private.reject_delete()'',t);
  end loop;
  foreach t in array array[''order_items'',''order_item_customizations'',''order_status_history''] loop
    execute format(''create trigger no_update before update on public.%I for each row execute function private.immutable_snapshot()'',t);
  end loop;
end $$;

create policy categories_public_read on public.categories for select to anon,authenticated using(is_active);
create policy categories_staff_read on public.categories for select to authenticated using((select private.is_staff()));
create policy categories_developer_insert on public.categories for insert to authenticated with check((select private.is_developer()));
create policy categories_developer_update on public.categories for update to authenticated using((select private.is_developer())) with check((select private.is_developer()));
create policy products_public_read on public.products for select to anon,authenticated using(not is_archived and exists(select 1 from public.categories c where c.id=category_id and c.is_active));
create policy products_staff_read on public.products for select to authenticated using((select private.is_staff()));
create policy products_developer_insert on public.products for insert to authenticated with check((select private.is_developer()));
create policy products_staff_update on public.products for update to authenticated using((select private.is_staff())) with check((select private.is_staff()));
do $$ declare t text; begin
  foreach t in array array[''product_sizes'',''product_sweetness_options'',''product_images''] loop
    execute format(''create policy catalog_read on public.%I for select to anon,authenticated using(%s exists(select 1 from public.products p where p.id=product_id))'',t,case when t=''product_images'' then '''' else ''is_active and'' end);
    execute format(''create policy staff_read on public.%I for select to authenticated using((select private.is_staff()))'',t);
    execute format(''create policy staff_insert on public.%I for insert to authenticated with check((select private.is_staff()))'',t);
    execute format(''create policy staff_update on public.%I for update to authenticated using((select private.is_staff())) with check((select private.is_staff()))'',t);
  end loop;
end $$;
create policy tables_staff_read on public.cafe_tables for select to authenticated using((select private.is_staff()));
create policy tables_staff_insert on public.cafe_tables for insert to authenticated with check((select private.is_staff()));
create policy tables_staff_update on public.cafe_tables for update to authenticated using((select private.is_staff())) with check((select private.is_staff()));
create policy roles_read on public.user_roles for select to authenticated using(user_id=auth.uid() or (select private.is_developer()));
do $$ declare t text; begin
  foreach t in array array[''orders'',''order_items'',''order_item_customizations'',''order_status_history'',''order_refunds''] loop
    execute format(''create policy staff_read on public.%I for select to authenticated using((select private.is_staff()))'',t);
  end loop;
end $$;
grant select on public.categories,public.products,public.product_sizes,public.product_sweetness_options,public.product_images to anon,authenticated;
grant select on public.cafe_tables,public.user_roles,public.orders,public.order_items,public.order_item_customizations,public.order_status_history,public.order_refunds to authenticated;
grant insert on public.categories,public.products,public.product_sizes,public.product_sweetness_options to authenticated;
-- First image association is developer-only; staff can replace the existing slot.
drop policy staff_insert on public.product_images;
create policy developer_insert on public.product_images for insert to authenticated with check((select private.is_developer()));
grant insert on public.product_images to authenticated;
grant insert(table_number,is_active) on public.cafe_tables to authenticated;
grant update(table_number,is_active) on public.cafe_tables to authenticated;
grant update(name,sort_order,is_active) on public.categories to authenticated;
grant update(category_id,name,description,base_price,is_available,is_archived) on public.products to authenticated;
grant update(label,price,is_active,sort_order) on public.product_sizes to authenticated;
grant update(label,is_active,sort_order) on public.product_sweetness_options to authenticated;
-- Image paths are fixed at creation; replacements overwrite the authorized object.
grant update(alt_text) on public.product_images to authenticated;

create function public.resolve_table_qr(p_qr_identifier uuid) returns table(table_number integer)
language sql stable security definer set search_path='''' as $$
  select t.table_number from public.cafe_tables t where t.qr_identifier=p_qr_identifier and t.is_active;
$$;

-- No public/anonymous RPC for guest creation, submission or order reads.
create function private.place_order(p_token_hash bytea,p_qr_identifier uuid,p_idempotency_key uuid,p_items jsonb,
  p_ip_hash bytea,p_challenge_verified boolean default false) returns public.orders
language plpgsql security definer set search_path='''' as $$
declare
  guest uuid; cfg private.security_settings; req jsonb; old_order public.orders; result public.orders;
  tab public.cafe_tables; prod public.products; sz public.product_sizes; sweet public.product_sweetness_options;
  item jsonb; price numeric(12,2); total numeric(14,2):=0; qty integer; line integer:=0; item_id uuid;
  queue record;
begin
  guest:=private.require_guest(p_token_hash); -- Per-guest row lock serializes limits and retries.
  if p_qr_identifier is null or p_idempotency_key is null or p_items is null or jsonb_typeof(p_items)<>''array''
    or p_ip_hash is null or octet_length(p_ip_hash)<>32 then raise exception ''Invalid request'' using errcode=''22023''; end if;
  if jsonb_array_length(p_items) not between 1 and 50 or octet_length(p_items::text)>32768 then
    raise exception ''Order request too large'' using errcode=''22023''; end if;
  req:=jsonb_build_object(''qr_identifier'',p_qr_identifier,''items'',p_items);
  select * into old_order from public.orders where guest_session_id=guest and idempotency_key=p_idempotency_key;
  if found then
    if old_order.request_payload<>req then raise exception ''Idempotency conflict'' using errcode=''22023''; end if;
    return old_order; -- No allowance consumed, no new event/queue, even after QR deactivation.
  end if;
  select * into strict cfg from private.security_settings;
  if (select count(*) from public.orders where guest_session_id=guest and created_at>clock_timestamp()-interval ''1 minute'')>=cfg.guest_per_minute
    or (select count(*) from public.orders where guest_session_id=guest and created_at>clock_timestamp()-interval ''1 hour'')>=cfg.guest_per_hour
    or (select count(*) from public.orders where guest_session_id=guest and status=''Pending Payment'')>=cfg.guest_unpaid_limit then
    raise exception ''Guest order allowance reached; retry later'' using errcode=''P0001''; end if;
  -- Fixed lock order: guest -> IP -> table -> product(s) -> global allocation.
  perform pg_advisory_xact_lock(hashtextextended(''order-ip:''||encode(p_ip_hash,''hex''),0));
  select * into tab from public.cafe_tables where qr_identifier=p_qr_identifier and is_active for update;
  if not found then raise exception ''Inactive or invalid table QR'' using errcode=''22023''; end if;
  if not coalesce(p_challenge_verified,false) and (
    (select count(*) from private.request_events where kind=''order'' and ip_hash=p_ip_hash and created_at>clock_timestamp()-interval ''1 minute'')>=cfg.ip_challenge_per_minute
    or (select count(*) from private.request_events where kind=''order'' and table_id=tab.id and created_at>clock_timestamp()-interval ''1 minute'')>=cfg.table_challenge_per_minute) then
    raise exception ''CAPTCHA required for unusual traffic'' using errcode=''P0001''; end if;
  perform p.id from public.products p where p.id in(select (x->>''product_id'')::uuid from jsonb_array_elements(p_items) x) order by p.id for share;
  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item)<>''object'' or exists(select 1 from jsonb_object_keys(item) k where k not in(''product_id'',''quantity'',''size_option_id'',''sweetness_option_id'',''note'')) then
      raise exception ''Unsupported item fields'' using errcode=''22023''; end if;
    if jsonb_typeof(item->''quantity'') is distinct from ''number'' or (item->>''quantity'')!~''^[0-9]{1,2}$'' then
      raise exception ''Quantity must be 1-99'' using errcode=''22023''; end if;
    qty:=(item->>''quantity'')::integer;
    if qty<1 or (item ? ''note'' and jsonb_typeof(item->''note'')<>''string'') or length(coalesce(item->>''note'',''''))>500 then
      raise exception ''Invalid quantity or note'' using errcode=''22023''; end if;
    select p.* into prod from public.products p join public.categories c on c.id=p.category_id
      where p.id=(item->>''product_id'')::uuid and p.is_available and not p.is_archived and c.is_active for share of p,c;
    if not found then raise exception ''Unavailable product'' using errcode=''22023''; end if;
    price:=prod.base_price;
    if exists(select 1 from public.product_sizes where product_id=prod.id and is_active) then
      select * into sz from public.product_sizes where id=(item->>''size_option_id'')::uuid and product_id=prod.id and is_active;
      if not found then raise exception ''Valid size required'' using errcode=''22023''; end if;
      price:=sz.price;
    elsif item->>''size_option_id'' is not null then raise exception ''Unexpected size'' using errcode=''22023''; end if;
    if exists(select 1 from public.product_sweetness_options where product_id=prod.id and is_active) then
      select * into sweet from public.product_sweetness_options where id=(item->>''sweetness_option_id'')::uuid and product_id=prod.id and is_active;
      if not found then raise exception ''Valid sweetness required'' using errcode=''22023''; end if;
    elsif item->>''sweetness_option_id'' is not null then raise exception ''Unexpected sweetness'' using errcode=''22023''; end if;
    total:=total+price*qty;
  end loop;
  select * into queue from private.allocate_queue();
  insert into public.orders(guest_session_id,table_id,table_number_snapshot,business_date,queue_number,idempotency_key,
    request_payload,total_amount,created_at,status_updated_at,unpaid_expires_at)
    values(guest,tab.id,tab.table_number,queue.business_date,queue.queue_number,p_idempotency_key,req,total,
      queue.allocated_at,queue.allocated_at,queue.allocated_at+cfg.unpaid_ttl) returning * into result;
  for item in select value from jsonb_array_elements(p_items) loop
    line:=line+1;select * into strict prod from public.products where id=(item->>''product_id'')::uuid;price:=prod.base_price;
    if item->>''size_option_id'' is not null then select * into strict sz from public.product_sizes where id=(item->>''size_option_id'')::uuid;price:=sz.price;end if;
    insert into public.order_items(order_id,product_id,line_number,product_name_snapshot,quantity,unit_price,customer_note)
      values(result.id,prod.id,line,prod.name,(item->>''quantity'')::integer,price,coalesce(item->>''note'','''')) returning id into item_id;
    if item->>''size_option_id'' is not null then
      insert into public.order_item_customizations(order_item_id,kind,size_option_id,label_snapshot,price_snapshot) values(item_id,''size'',sz.id,sz.label,sz.price);end if;
    if item->>''sweetness_option_id'' is not null then
      select * into strict sweet from public.product_sweetness_options where id=(item->>''sweetness_option_id'')::uuid;
      insert into public.order_item_customizations(order_item_id,kind,sweetness_option_id,label_snapshot,price_snapshot) values(item_id,''sweetness'',sweet.id,sweet.label,0);end if;
  end loop;
  insert into private.request_events(guest_session_id,ip_hash,table_id,kind) values(guest,p_ip_hash,tab.id,''order'');
  return result;
end $$;
create function private.read_guest_order(p_token_hash bytea,p_order_id uuid) returns jsonb
language plpgsql security definer set search_path='''' as $$
declare guest uuid; ord public.orders; result jsonb;
begin
  guest:=private.require_guest(p_token_hash);
  select * into ord from public.orders where id=p_order_id and guest_session_id=guest;
  if not found then raise exception ''Order not found'' using errcode=''42501'';end if;
  -- Curated response omits hashes, raw request/QR, staff UUIDs and internal session ID.
  select jsonb_build_object(''id'',ord.id,''queue_number'',ord.queue_number,''business_date'',ord.business_date,
    ''table_number'',ord.table_number_snapshot,''status'',ord.status,''total'',ord.total_amount,''currency'',ord.currency,
    ''unpaid_expires_at'',ord.unpaid_expires_at,''payment_hold_until'',ord.payment_hold_until,
    ''items'',coalesce((select jsonb_agg(jsonb_build_object(''name'',i.product_name_snapshot,''quantity'',i.quantity,
      ''unit_price'',i.unit_price,''line_total'',i.line_total,''note'',i.customer_note,''customizations'',
      coalesce((select jsonb_agg(jsonb_build_object(''kind'',c.kind,''label'',c.label_snapshot,''price'',c.price_snapshot))
        from public.order_item_customizations c where c.order_item_id=i.id),''[]''::jsonb)) order by i.line_number)
      from public.order_items i where i.order_id=ord.id),''[]''::jsonb)) into result;
  return result;
end $$;

create function public.transition_order(p_order_id uuid,p_expected_status public.order_status,p_next_status public.order_status,p_reason text default null)
returns public.orders language plpgsql security definer set search_path='''' as $$
declare ord public.orders;
begin
  if not private.is_staff() then raise exception ''MFA staff required'' using errcode=''42501'';end if;
  select * into ord from public.orders where id=p_order_id for update;
  if not found then raise exception ''Unknown order'' using errcode=''22023'';end if;
  if ord.status is distinct from p_expected_status then raise exception ''Stale order state'' using errcode=''40001'';end if;
  update public.orders set status=p_next_status,cancellation_reason=case when p_next_status=''Cancelled'' then p_reason else null end
    where id=p_order_id returning * into ord;return ord;
end $$;
create function public.hold_counter_payment(p_order_id uuid,p_minutes integer default 10) returns timestamptz
language plpgsql security definer set search_path='''' as $$
declare v timestamptz;
begin
  if not private.is_staff() then raise exception ''MFA staff required'' using errcode=''42501'';end if;
  if p_minutes is null or p_minutes not between 1 and 15 then raise exception ''Hold must be 1-15 minutes'' using errcode=''22023'';end if;
  update public.orders set payment_hold_until=greatest(coalesce(payment_hold_until,''-infinity''::timestamptz),clock_timestamp()+make_interval(mins=>p_minutes)),payment_hold_by=auth.uid()
    where id=p_order_id and status=''Pending Payment'' returning payment_hold_until into v;
  if not found then raise exception ''Unpaid order required'' using errcode=''22023'';end if;return v;
end $$;
create function public.record_manual_refund(p_order_id uuid,p_amount numeric,p_reason text,p_waive boolean default false)
returns public.order_refunds language plpgsql security definer set search_path='''' as $$
declare r public.order_refunds;
begin
  if not private.can_record_refund() or (coalesce(p_waive,false) and not private.is_developer()) then
    raise exception ''Additional refund authority required'' using errcode=''42501'';end if;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 500 then raise exception ''Refund reason required'' using errcode=''22023'';end if;
  select * into r from public.order_refunds where order_id=p_order_id for update;
  if not found or r.status<>''Pending'' then raise exception ''Pending refund required'' using errcode=''22023'';end if;
  if p_amount is null or p_amount<>(case when coalesce(p_waive,false) then 0 else r.required_amount end) then
    raise exception ''Record full refund amount; waiver requires developer'' using errcode=''22023'';end if;
  update public.order_refunds set status=case when coalesce(p_waive,false) then ''Waived'' else ''Recorded'' end,
    recorded_amount=p_amount,resolved_by=auth.uid(),resolution_reason=p_reason,resolved_at=clock_timestamp()
    where order_id=p_order_id returning * into r;return r;
end $$;
create function private.expire_unpaid_orders(p_limit integer default 100) returns integer
language plpgsql security definer set search_path='''' as $$
declare ord record; n integer:=0;
begin
  if current_setting(''role'',true)<>''earvins_maintenance'' then raise exception ''Maintenance role required'' using errcode=''42501'';end if;
  if not (select unpaid_expiry_enabled from private.security_settings) then return 0;end if;
  if p_limit is null or p_limit not between 1 and 1000 then raise exception ''Invalid batch size'' using errcode=''22023'';end if;
  for ord in select id from public.orders where status=''Pending Payment'' and unpaid_expires_at<=clock_timestamp()
    and coalesce(payment_hold_until,''-infinity''::timestamptz)<=clock_timestamp()
    order by unpaid_expires_at for update skip locked limit p_limit loop
    update public.orders set status=''Cancelled'',cancellation_reason=''Unpaid order expired; please place a new order at the counter if needed'' where id=ord.id;
    n:=n+1;
  end loop;return n;
end $$;
create function private.clean_expired_guest_tokens() returns integer
language plpgsql security definer set search_path='''' as $$
declare n integer;
begin
  update private.guest_sessions set token_hash=null where token_hash is not null and
    expires_at<clock_timestamp()-(select expired_token_retention from private.security_settings);
  get diagnostics n=row_count;
  delete from private.request_events where created_at<clock_timestamp()-(select request_event_retention from private.security_settings);
  return n; -- No guest/order/history/refund rows are deleted.
end $$;

-- Expose invoker wrappers; privileged implementations stay outside API schemas.
alter function public.rotate_table_qr(uuid) set schema private;
alter function public.resolve_table_qr(uuid) set schema private;
alter function public.transition_order(uuid,public.order_status,public.order_status,text) set schema private;
alter function public.hold_counter_payment(uuid,integer) set schema private;
alter function public.record_manual_refund(uuid,numeric,text,boolean) set schema private;
create function public.rotate_table_qr(p_table_id uuid) returns uuid language sql volatile security invoker set search_path='''' as $$select private.rotate_table_qr(p_table_id)$$;
create function public.resolve_table_qr(p_qr_identifier uuid) returns table(table_number integer) language sql stable security invoker set search_path='''' as $$select * from private.resolve_table_qr(p_qr_identifier)$$;
create function public.transition_order(p_order_id uuid,p_expected_status public.order_status,p_next_status public.order_status,p_reason text default null)
returns public.orders language sql volatile security invoker set search_path='''' as $$select private.transition_order(p_order_id,p_expected_status,p_next_status,p_reason)$$;
create function public.hold_counter_payment(p_order_id uuid,p_minutes integer default 10) returns timestamptz language sql volatile security invoker set search_path='''' as $$select private.hold_counter_payment(p_order_id,p_minutes)$$;
create function public.record_manual_refund(p_order_id uuid,p_amount numeric,p_reason text,p_waive boolean default false) returns public.order_refunds language sql volatile security invoker set search_path='''' as $$select private.record_manual_refund(p_order_id,p_amount,p_reason,p_waive)$$;

-- Explicit execution whitelist. Fresh private schema is a precondition.
do $$ declare f record; begin
  for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname=''private'' or (n.nspname=''public'' and p.proname in(''rotate_table_qr'',''resolve_table_qr'',
      ''transition_order'',''hold_counter_payment'',''record_manual_refund'')) loop
    execute format(''revoke all on function %s from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance'',f.signature);
  end loop;
end $$;
grant usage on schema private to anon,authenticated,earvins_guest_server,earvins_maintenance;
grant usage on schema public to earvins_guest_server,earvins_maintenance;
grant execute on function private.is_staff(),private.is_developer() to authenticated;
grant execute on function public.resolve_table_qr(uuid),private.resolve_table_qr(uuid) to anon,authenticated;
grant execute on function public.rotate_table_qr(uuid),public.transition_order(uuid,public.order_status,public.order_status,text),
  public.hold_counter_payment(uuid,integer),public.record_manual_refund(uuid,numeric,text,boolean) to authenticated;
grant execute on function private.rotate_table_qr(uuid),private.transition_order(uuid,public.order_status,public.order_status,text),
  private.hold_counter_payment(uuid,integer),private.record_manual_refund(uuid,numeric,text,boolean) to authenticated;
grant execute on function private.create_guest_session(bytea,bytea,boolean),private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean),
  private.read_guest_order(bytea,uuid) to earvins_guest_server;
grant execute on function private.expire_unpaid_orders(integer),private.clean_expired_guest_tokens() to earvins_maintenance;
-- No runtime table access for server roles; their functions enforce every check.
commit;
']);

-- supabase/migrations/20261015000300_product_image_storage.sql; SHA256 d0c3d4d549f8d5b315121e971e91420e7ed019ba091cb2b67235a0ba5383a9c6

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('earvins-product-images','earvins-product-images',false,1048576,array['image/webp']);

-- One fixed object slot per product. Staff can replace bytes, not create slots
-- or point metadata at arbitrary objects. Developer creates a new product/slot.
create function private.guard_image_path() returns trigger language plpgsql set search_path='' as $$
begin
  if new.storage_path <> 'products/'||new.product_id::text||'/main.webp' then
    raise exception 'Image must use its product object slot' using errcode='23514'; end if;
  return new;
end $$;
create trigger image_slot before insert or update on public.product_images for each row execute function private.guard_image_path();
create function private.image_readable(p_name text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.product_images i join public.products p on p.id=i.product_id
    join public.categories c on c.id=p.category_id where i.storage_path=p_name and
      (private.is_staff() or (not p.is_archived and c.is_active)));
$$;
create function private.image_writable(p_name text) returns boolean language sql stable security definer set search_path='' as $$
  select private.is_staff() and exists(select 1 from public.product_images where storage_path=p_name);
$$;
create function private.image_object_exists(p_name text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from storage.objects where bucket_id='earvins-product-images' and name=p_name);
$$;
revoke all on function private.guard_image_path(),private.image_readable(text),private.image_writable(text),private.image_object_exists(text)
  from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.image_readable(text) to anon,authenticated;
grant execute on function private.image_writable(text),private.image_object_exists(text) to authenticated;

create policy earvins_image_read on storage.objects for select to anon,authenticated
using(bucket_id='earvins-product-images' and private.image_readable(name));
create policy earvins_image_insert on storage.objects for insert to authenticated
with check(bucket_id='earvins-product-images' and private.is_developer() and private.image_writable(name));
create policy earvins_image_update on storage.objects for update to authenticated
using(bucket_id='earvins-product-images' and private.image_writable(name))
with check(bucket_id='earvins-product-images' and private.image_writable(name) and private.image_object_exists(name));

-- Restrictive guards stop another permissive policy accidentally reopening this
-- bucket. They leave unrelated buckets' policies unchanged.
create policy earvins_image_read_guard on storage.objects as restrictive for select to anon,authenticated
using(bucket_id<>'earvins-product-images' or private.image_readable(name));
create policy earvins_image_insert_guard on storage.objects as restrictive for insert to authenticated
with check(bucket_id<>'earvins-product-images' or (private.is_developer() and private.image_writable(name)));
create policy earvins_image_update_guard on storage.objects as restrictive for update to authenticated
using(bucket_id<>'earvins-product-images' or private.image_writable(name))
with check(bucket_id<>'earvins-product-images' or (private.image_writable(name) and private.image_object_exists(name)));
create policy earvins_image_anon_insert_guard on storage.objects as restrictive for insert to anon with check(bucket_id<>'earvins-product-images');
create policy earvins_image_anon_update_guard on storage.objects as restrictive for update to anon
using(bucket_id<>'earvins-product-images') with check(bucket_id<>'earvins-product-images');
create policy earvins_image_delete_guard on storage.objects as restrictive for delete to anon,authenticated
using(bucket_id<>'earvins-product-images');
-- No object DELETE, bucket mutation, upload tokens, or service-role access is
-- granted by this draft. Use Storage UPDATE, not upsert, for staff replacements.

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261015000300','20261015000300_product_image_storage',array['-- LOCAL REVIEW DRAFT. Requires Supabase''s existing managed storage schema.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values(''earvins-product-images'',''earvins-product-images'',false,1048576,array[''image/webp'']);

-- One fixed object slot per product. Staff can replace bytes, not create slots
-- or point metadata at arbitrary objects. Developer creates a new product/slot.
create function private.guard_image_path() returns trigger language plpgsql set search_path='''' as $$
begin
  if new.storage_path <> ''products/''||new.product_id::text||''/main.webp'' then
    raise exception ''Image must use its product object slot'' using errcode=''23514''; end if;
  return new;
end $$;
create trigger image_slot before insert or update on public.product_images for each row execute function private.guard_image_path();
create function private.image_readable(p_name text) returns boolean language sql stable security definer set search_path='''' as $$
  select exists(select 1 from public.product_images i join public.products p on p.id=i.product_id
    join public.categories c on c.id=p.category_id where i.storage_path=p_name and
      (private.is_staff() or (not p.is_archived and c.is_active)));
$$;
create function private.image_writable(p_name text) returns boolean language sql stable security definer set search_path='''' as $$
  select private.is_staff() and exists(select 1 from public.product_images where storage_path=p_name);
$$;
create function private.image_object_exists(p_name text) returns boolean language sql stable security definer set search_path='''' as $$
  select exists(select 1 from storage.objects where bucket_id=''earvins-product-images'' and name=p_name);
$$;
revoke all on function private.guard_image_path(),private.image_readable(text),private.image_writable(text),private.image_object_exists(text)
  from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.image_readable(text) to anon,authenticated;
grant execute on function private.image_writable(text),private.image_object_exists(text) to authenticated;

create policy earvins_image_read on storage.objects for select to anon,authenticated
using(bucket_id=''earvins-product-images'' and private.image_readable(name));
create policy earvins_image_insert on storage.objects for insert to authenticated
with check(bucket_id=''earvins-product-images'' and private.is_developer() and private.image_writable(name));
create policy earvins_image_update on storage.objects for update to authenticated
using(bucket_id=''earvins-product-images'' and private.image_writable(name))
with check(bucket_id=''earvins-product-images'' and private.image_writable(name) and private.image_object_exists(name));

-- Restrictive guards stop another permissive policy accidentally reopening this
-- bucket. They leave unrelated buckets'' policies unchanged.
create policy earvins_image_read_guard on storage.objects as restrictive for select to anon,authenticated
using(bucket_id<>''earvins-product-images'' or private.image_readable(name));
create policy earvins_image_insert_guard on storage.objects as restrictive for insert to authenticated
with check(bucket_id<>''earvins-product-images'' or (private.is_developer() and private.image_writable(name)));
create policy earvins_image_update_guard on storage.objects as restrictive for update to authenticated
using(bucket_id<>''earvins-product-images'' or private.image_writable(name))
with check(bucket_id<>''earvins-product-images'' or (private.image_writable(name) and private.image_object_exists(name)));
create policy earvins_image_anon_insert_guard on storage.objects as restrictive for insert to anon with check(bucket_id<>''earvins-product-images'');
create policy earvins_image_anon_update_guard on storage.objects as restrictive for update to anon
using(bucket_id<>''earvins-product-images'') with check(bucket_id<>''earvins-product-images'');
create policy earvins_image_delete_guard on storage.objects as restrictive for delete to anon,authenticated
using(bucket_id<>''earvins-product-images'');
-- No object DELETE, bucket mutation, upload tokens, or service-role access is
-- granted by this draft. Use Storage UPDATE, not upsert, for staff replacements.
commit;
']);

-- supabase/migrations/20261015000400_existing_image_replacement.sql; SHA256 0f23d508b1297cf7b01337e543a8fe3044b4d3f0ead7c7a88b64f7a1a02c4217


-- Roles/MFA are checked live by image_writable -> is_staff. Also reject disabled
-- Auth users even when they still hold an otherwise unexpired signed JWT.
create function private.image_write_staff(p_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.image_writable(p_name) and exists (
    select 1 from auth.users u where u.id=auth.uid()
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
  );
$$;
revoke all on function private.image_write_staff(text)
  from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.image_write_staff(text) to authenticated;

-- Both permissive and restrictive policies must admit the narrowly scoped
-- replacement. A staff INSERT/upsert is eligible only if that exact bucket/name
-- ALREADY exists. Metadata must map it to an existing product's fixed main.webp
-- slot. Developers retain initial-upload access to valid, pre-created slots.
alter policy earvins_image_insert on storage.objects
with check (
  bucket_id='earvins-product-images'
  and private.image_write_staff(name)
  and (private.is_developer() or private.image_object_exists(name))
);
alter policy earvins_image_insert_guard on storage.objects
with check (
  bucket_id<>'earvins-product-images'
  or (private.image_write_staff(name)
    and (private.is_developer() or private.image_object_exists(name)))
);

-- Keep existing-object-only UPDATE checks, adding the same live account check.
alter policy earvins_image_update on storage.objects
using(bucket_id='earvins-product-images' and private.image_write_staff(name))
with check(bucket_id='earvins-product-images' and private.image_write_staff(name)
  and private.image_object_exists(name));
alter policy earvins_image_update_guard on storage.objects
using(bucket_id<>'earvins-product-images' or private.image_write_staff(name))
with check(bucket_id<>'earvins-product-images' or
  (private.image_write_staff(name) and private.image_object_exists(name)));

-- No bucket settings, SELECT/DELETE policies, catalog policies, table grants or
-- historical migrations are changed. No service-role bypass is introduced.

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261015000400','20261015000400_existing_image_replacement',array['-- Additive correction for Storage API INSERT/upsert authorization on replacement.
-- Does not grant product creation, image-slot creation, arbitrary paths or DELETE.
begin;

-- Roles/MFA are checked live by image_writable -> is_staff. Also reject disabled
-- Auth users even when they still hold an otherwise unexpired signed JWT.
create function private.image_write_staff(p_name text) returns boolean
language sql stable security definer set search_path='''' as $$
  select private.image_writable(p_name) and exists (
    select 1 from auth.users u where u.id=auth.uid()
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
  );
$$;
revoke all on function private.image_write_staff(text)
  from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.image_write_staff(text) to authenticated;

-- Both permissive and restrictive policies must admit the narrowly scoped
-- replacement. A staff INSERT/upsert is eligible only if that exact bucket/name
-- ALREADY exists. Metadata must map it to an existing product''s fixed main.webp
-- slot. Developers retain initial-upload access to valid, pre-created slots.
alter policy earvins_image_insert on storage.objects
with check (
  bucket_id=''earvins-product-images''
  and private.image_write_staff(name)
  and (private.is_developer() or private.image_object_exists(name))
);
alter policy earvins_image_insert_guard on storage.objects
with check (
  bucket_id<>''earvins-product-images''
  or (private.image_write_staff(name)
    and (private.is_developer() or private.image_object_exists(name)))
);

-- Keep existing-object-only UPDATE checks, adding the same live account check.
alter policy earvins_image_update on storage.objects
using(bucket_id=''earvins-product-images'' and private.image_write_staff(name))
with check(bucket_id=''earvins-product-images'' and private.image_write_staff(name)
  and private.image_object_exists(name));
alter policy earvins_image_update_guard on storage.objects
using(bucket_id<>''earvins-product-images'' or private.image_write_staff(name))
with check(bucket_id<>''earvins-product-images'' or
  (private.image_write_staff(name) and private.image_object_exists(name)));

-- No bucket settings, SELECT/DELETE policies, catalog policies, table grants or
-- historical migrations are changed. No service-role bypass is introduced.
commit;
']);

-- supabase/migrations/20261015000500_block_product_image_upload_delegation.sql; SHA256 175f16f1c8ecdff2d7496b38bc9ce83dab783aa93460a98f8fa93dda5a853122

do $$ begin
  if to_regprocedure('storage.allow_any_operation(text[])') is null then
    raise exception 'Required Storage operation helper missing; review compatibility';
  end if;
end $$;

-- Restrictive guards intersect with every permissive policy and existing path,
-- MFA, account-state and existing-object checks from 003/004. Unknown/missing
-- operations fail closed. No new table/function grants or privileged bypass.
create policy earvins_image_insert_operation_guard on storage.objects
as restrictive for insert to authenticated
with check (
  bucket_id<>'earvins-product-images'
  or storage.allow_any_operation(array['object.upload','object.upload_update'])
);
create policy earvins_image_update_operation_guard on storage.objects
as restrictive for update to authenticated
using (
  bucket_id<>'earvins-product-images'
  or storage.allow_any_operation(array['object.upload','object.upload_update'])
)
with check (
  bucket_id<>'earvins-product-images'
  or storage.allow_any_operation(array['object.upload','object.upload_update'])
);

-- Intentionally excludes sign_upload_url, upload_signed, copy/move, TUS/S3 and
-- other delegated/unknown write paths. Does not alter SELECT/DELETE, bucket
-- privacy/MIME/size, product creation policies, or historical queue counters.

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261015000500','20261015000500_block_product_image_upload_delegation',array['-- Block FUTURE upload delegation only. Already-issued signed upload tokens
-- bypass caller RLS at redemption and retain their own expiry. See runbook.
begin;
do $$ begin
  if to_regprocedure(''storage.allow_any_operation(text[])'') is null then
    raise exception ''Required Storage operation helper missing; review compatibility'';
  end if;
end $$;

-- Restrictive guards intersect with every permissive policy and existing path,
-- MFA, account-state and existing-object checks from 003/004. Unknown/missing
-- operations fail closed. No new table/function grants or privileged bypass.
create policy earvins_image_insert_operation_guard on storage.objects
as restrictive for insert to authenticated
with check (
  bucket_id<>''earvins-product-images''
  or storage.allow_any_operation(array[''object.upload'',''object.upload_update''])
);
create policy earvins_image_update_operation_guard on storage.objects
as restrictive for update to authenticated
using (
  bucket_id<>''earvins-product-images''
  or storage.allow_any_operation(array[''object.upload'',''object.upload_update''])
)
with check (
  bucket_id<>''earvins-product-images''
  or storage.allow_any_operation(array[''object.upload'',''object.upload_update''])
);

-- Intentionally excludes sign_upload_url, upload_signed, copy/move, TUS/S3 and
-- other delegated/unknown write paths. Does not alter SELECT/DELETE, bucket
-- privacy/MIME/size, product creation policies, or historical queue counters.
commit;
']);

-- supabase/migrations/20261016000600_product_price_approval.sql; SHA256 228710ae52fb139c2a38911cd29cec1b17e37b7900155e01642277a99b39a2c1

alter table public.products
  add column price_is_approved boolean not null default false,
  add column price_is_test_placeholder boolean not null default false,
  add column price_revision bigint not null default 0 check(price_revision>=0),
  add column price_approved_by uuid references auth.users(id) on delete restrict,
  add column price_approved_at timestamptz,
  add column price_approval_reason text,
  add column catalog_review jsonb not null default '{}'::jsonb check(jsonb_typeof(catalog_review)='object'),
  add constraint product_price_approval_consistent check(
    (price_is_approved and not price_is_test_placeholder and price_approved_by is not null
      and price_approved_at is not null and price_approval_reason is not null and length(btrim(price_approval_reason)) between 10 and 500)
    or (not price_is_approved and price_approved_by is null and price_approved_at is null and price_approval_reason is null));

-- Column UPDATE grants from 002 deliberately exclude all approval/provenance
-- fields. INSERT still requires developer RLS, and cannot preapprove a product.
create function private.guard_product_price_review() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    new.price_is_approved:=false; new.price_revision:=0;
    new.price_approved_by:=null; new.price_approved_at:=null; new.price_approval_reason:=null;
  elsif new.base_price is distinct from old.base_price then
    new.price_is_approved:=false; new.price_revision:=old.price_revision+1;
    new.price_approved_by:=null; new.price_approved_at:=null; new.price_approval_reason:=null;
  end if;
  return new;
end $$;
create trigger product_price_review before insert or update on public.products
for each row execute function private.guard_product_price_review();

-- Existing BEFORE option trigger takes the same parent lock as approval/order
-- creation. Adding/removing/renaming/activating/repricing a size invalidates the
-- product's approval. An unchanged write does not invalidate it.
create function private.invalidate_size_price_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new is not distinct from old then return new; end if;
  update public.products set price_is_approved=false,price_revision=price_revision+1,
    price_approved_by=null,price_approved_at=null,price_approval_reason=null
    where id=case when tg_op='DELETE' then old.product_id else new.product_id end;
  if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger size_price_review after insert or update or delete on public.product_sizes
for each row execute function private.invalidate_size_price_review();

create function private.approve_product_prices(p_product_id uuid,p_expected_revision bigint,
  p_expected_base_price numeric,p_confirm_owner_prices boolean,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare p public.products;
begin
  if not private.is_staff() or not exists(select 1 from auth.users u where u.id=auth.uid()
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())) then
    raise exception 'Active MFA staff required' using errcode='42501'; end if;
  if p_confirm_owner_prices is distinct from true or p_reason is null or length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'Explicit owner-price confirmation and reason required' using errcode='22023'; end if;
  select * into p from public.products where id=p_product_id for update;
  if not found then raise exception 'Unknown product' using errcode='22023'; end if;
  if p_expected_revision is null or p_expected_base_price is null
    or p.price_revision<>p_expected_revision or p.base_price<>p_expected_base_price then
    raise exception 'Price review is stale; review all current size prices again' using errcode='40001'; end if;
  -- The caller explicitly declares these ACTUAL selling prices, including all
  -- current sizes at the revision they reviewed. PHP 1 is not implicitly valid
  -- or invalid: a legitimate owner-confirmed PHP 1 price is distinguishable.
  update public.products set price_is_approved=true,price_is_test_placeholder=false,
    price_approved_by=auth.uid(),price_approved_at=clock_timestamp(),price_approval_reason=btrim(p_reason)
    where id=p.id;
end $$;
create function public.approve_product_prices(p_product_id uuid,p_expected_revision bigint,
  p_expected_base_price numeric,p_confirm_owner_prices boolean,p_reason text) returns void
language sql security invoker set search_path='' as $$
  select private.approve_product_prices(p_product_id,p_expected_revision,p_expected_base_price,p_confirm_owner_prices,p_reason);
$$;

-- Defense at the persistent write boundary: all callers of place_order, now or
-- in future HTTP/RPC wrappers, must pass this gate. No guest EXECUTE grant is
-- needed. Invalid checkout rolls back its order, queue increment and events.
-- Existing immutable historical snapshots are not modified or revalidated.
create function private.require_approved_order_item_price() returns trigger
language plpgsql security definer set search_path='' as $$
declare approved boolean;
begin
  select p.price_is_approved and not p.price_is_test_placeholder into approved
    from public.products p where p.id=new.product_id for share;
  if approved is distinct from true then raise exception 'Product prices require owner approval' using errcode='22023'; end if;
  return new;
end $$;
create trigger approved_order_item_price before insert on public.order_items
for each row execute function private.require_approved_order_item_price();

revoke all on function private.guard_product_price_review(),private.invalidate_size_price_review(),
  private.require_approved_order_item_price(),
  private.approve_product_prices(uuid,bigint,numeric,boolean,text),
  public.approve_product_prices(uuid,bigint,numeric,boolean,text)
  from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.approve_product_prices(uuid,bigint,numeric,boolean,text),
  private.approve_product_prices(uuid,bigint,numeric,boolean,text) to authenticated;
comment on column public.products.price_is_test_placeholder is
  'Explicit development placeholder, never approval. Only deliberate MFA staff owner-price confirmation can clear it.';
comment on column public.products.catalog_review is
  'Developer-supplied catalog provenance and identity-review flags; not an approval or authorization mechanism.';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261016000600','20261016000600_product_price_approval',array['-- Apply to disposable LOCAL Supabase only until separately approved for hosted use.
begin;
alter table public.products
  add column price_is_approved boolean not null default false,
  add column price_is_test_placeholder boolean not null default false,
  add column price_revision bigint not null default 0 check(price_revision>=0),
  add column price_approved_by uuid references auth.users(id) on delete restrict,
  add column price_approved_at timestamptz,
  add column price_approval_reason text,
  add column catalog_review jsonb not null default ''{}''::jsonb check(jsonb_typeof(catalog_review)=''object''),
  add constraint product_price_approval_consistent check(
    (price_is_approved and not price_is_test_placeholder and price_approved_by is not null
      and price_approved_at is not null and price_approval_reason is not null and length(btrim(price_approval_reason)) between 10 and 500)
    or (not price_is_approved and price_approved_by is null and price_approved_at is null and price_approval_reason is null));

-- Column UPDATE grants from 002 deliberately exclude all approval/provenance
-- fields. INSERT still requires developer RLS, and cannot preapprove a product.
create function private.guard_product_price_review() returns trigger
language plpgsql set search_path='''' as $$
begin
  if tg_op=''INSERT'' then
    new.price_is_approved:=false; new.price_revision:=0;
    new.price_approved_by:=null; new.price_approved_at:=null; new.price_approval_reason:=null;
  elsif new.base_price is distinct from old.base_price then
    new.price_is_approved:=false; new.price_revision:=old.price_revision+1;
    new.price_approved_by:=null; new.price_approved_at:=null; new.price_approval_reason:=null;
  end if;
  return new;
end $$;
create trigger product_price_review before insert or update on public.products
for each row execute function private.guard_product_price_review();

-- Existing BEFORE option trigger takes the same parent lock as approval/order
-- creation. Adding/removing/renaming/activating/repricing a size invalidates the
-- product''s approval. An unchanged write does not invalidate it.
create function private.invalidate_size_price_review() returns trigger
language plpgsql security definer set search_path='''' as $$
begin
  if tg_op=''UPDATE'' and new is not distinct from old then return new; end if;
  update public.products set price_is_approved=false,price_revision=price_revision+1,
    price_approved_by=null,price_approved_at=null,price_approval_reason=null
    where id=case when tg_op=''DELETE'' then old.product_id else new.product_id end;
  if tg_op=''DELETE'' then return old; end if; return new;
end $$;
create trigger size_price_review after insert or update or delete on public.product_sizes
for each row execute function private.invalidate_size_price_review();

create function private.approve_product_prices(p_product_id uuid,p_expected_revision bigint,
  p_expected_base_price numeric,p_confirm_owner_prices boolean,p_reason text) returns void
language plpgsql security definer set search_path='''' as $$
declare p public.products;
begin
  if not private.is_staff() or not exists(select 1 from auth.users u where u.id=auth.uid()
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())) then
    raise exception ''Active MFA staff required'' using errcode=''42501''; end if;
  if p_confirm_owner_prices is distinct from true or p_reason is null or length(btrim(p_reason)) not between 10 and 500 then
    raise exception ''Explicit owner-price confirmation and reason required'' using errcode=''22023''; end if;
  select * into p from public.products where id=p_product_id for update;
  if not found then raise exception ''Unknown product'' using errcode=''22023''; end if;
  if p_expected_revision is null or p_expected_base_price is null
    or p.price_revision<>p_expected_revision or p.base_price<>p_expected_base_price then
    raise exception ''Price review is stale; review all current size prices again'' using errcode=''40001''; end if;
  -- The caller explicitly declares these ACTUAL selling prices, including all
  -- current sizes at the revision they reviewed. PHP 1 is not implicitly valid
  -- or invalid: a legitimate owner-confirmed PHP 1 price is distinguishable.
  update public.products set price_is_approved=true,price_is_test_placeholder=false,
    price_approved_by=auth.uid(),price_approved_at=clock_timestamp(),price_approval_reason=btrim(p_reason)
    where id=p.id;
end $$;
create function public.approve_product_prices(p_product_id uuid,p_expected_revision bigint,
  p_expected_base_price numeric,p_confirm_owner_prices boolean,p_reason text) returns void
language sql security invoker set search_path='''' as $$
  select private.approve_product_prices(p_product_id,p_expected_revision,p_expected_base_price,p_confirm_owner_prices,p_reason);
$$;

-- Defense at the persistent write boundary: all callers of place_order, now or
-- in future HTTP/RPC wrappers, must pass this gate. No guest EXECUTE grant is
-- needed. Invalid checkout rolls back its order, queue increment and events.
-- Existing immutable historical snapshots are not modified or revalidated.
create function private.require_approved_order_item_price() returns trigger
language plpgsql security definer set search_path='''' as $$
declare approved boolean;
begin
  select p.price_is_approved and not p.price_is_test_placeholder into approved
    from public.products p where p.id=new.product_id for share;
  if approved is distinct from true then raise exception ''Product prices require owner approval'' using errcode=''22023''; end if;
  return new;
end $$;
create trigger approved_order_item_price before insert on public.order_items
for each row execute function private.require_approved_order_item_price();

revoke all on function private.guard_product_price_review(),private.invalidate_size_price_review(),
  private.require_approved_order_item_price(),
  private.approve_product_prices(uuid,bigint,numeric,boolean,text),
  public.approve_product_prices(uuid,bigint,numeric,boolean,text)
  from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.approve_product_prices(uuid,bigint,numeric,boolean,text),
  private.approve_product_prices(uuid,bigint,numeric,boolean,text) to authenticated;
comment on column public.products.price_is_test_placeholder is
  ''Explicit development placeholder, never approval. Only deliberate MFA staff owner-price confirmation can clear it.'';
comment on column public.products.catalog_review is
  ''Developer-supplied catalog provenance and identity-review flags; not an approval or authorization mechanism.'';
commit;
']);

-- supabase/migrations/20261016000700_staff_account_state.sql; SHA256 0bd21c549873c49bb35ebe46ba3036d5e6c76cec64d6628547f2a0ad6b6af6bb

-- CREATE OR REPLACE preserves the existing owner, ACL, signature and callers.
-- Read current Auth state, never a browser-editable claim or cached account flag.
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(auth.jwt()->>'aal','aal1')='aal2' and exists (
    select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=auth.uid() and r.is_active
      and r.role in ('cafe_admin','developer')
      and not coalesce(u.is_anonymous,false)
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
  );
$$;
-- is_developer/can_cancel_paid/can_record_refund and all staff RLS/RPC/Storage
-- predicates delegate to this function. No new grants, policies or bypasses.

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261016000700','20261016000700_staff_account_state',array['-- Explicitly approved for LOCAL validation only. Hosted execution requires approval.
begin;
-- CREATE OR REPLACE preserves the existing owner, ACL, signature and callers.
-- Read current Auth state, never a browser-editable claim or cached account flag.
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path='''' as $$
  select coalesce(auth.jwt()->>''aal'',''aal1'')=''aal2'' and exists (
    select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=auth.uid() and r.is_active
      and r.role in (''cafe_admin'',''developer'')
      and not coalesce(u.is_anonymous,false)
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
  );
$$;
-- is_developer/can_cancel_paid/can_record_refund and all staff RLS/RPC/Storage
-- predicates delegate to this function. No new grants, policies or bypasses.
commit;
']);

-- supabase/migrations/20261017000800_atomic_product_save.sql; SHA256 f9715871b1c8f339ef7bb8033c60bc42ad6fd7b6bcc67af55d12b4896f875fc1


-- Size writes already update/lock the parent. Sweetness edits must also make
-- an open editor stale, including direct authenticated REST edits.
create function private.touch_sweetness_product() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new is not distinct from old then return new;end if;
 update public.products set updated_at=clock_timestamp() where id=new.product_id;
 return new;
end $$;
create trigger sweetness_product_version after insert or update on public.product_sweetness_options
for each row execute function private.touch_sweetness_product();
revoke all on function private.touch_sweetness_product() from public,anon,authenticated,service_role;

create function public.save_existing_product(
 p_product_id uuid,p_expected_updated_at timestamptz,p_details jsonb,
 p_sizes jsonb,p_sweetness jsonb,p_confirm_prices boolean default false,
 p_confirmed_prices jsonb default null,p_confirmation_reason text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.products;v jsonb;kind text;option_id uuid;idx integer;seen uuid[];
 actual_prices jsonb;
begin
 if not private.is_staff() then raise exception 'Active MFA staff required' using errcode='42501';end if;
 select * into p from public.products where id=p_product_id for update;
 if not found then raise exception 'Product unavailable' using errcode='42501';end if;
 if p_expected_updated_at is null or p.updated_at<>p_expected_updated_at then
  raise exception 'Product changed; reload before saving' using errcode='40001';end if;
 if jsonb_typeof(p_details) is distinct from 'object' or
   (select count(*) from jsonb_object_keys(p_details))<>6 or
   exists(select 1 from jsonb_object_keys(p_details)k where k not in('name','description','category_id','base_price','is_available','is_archived')) or
   jsonb_typeof(p_details->'name') is distinct from 'string' or length(btrim(p_details->>'name')) not between 1 and 160 or
   jsonb_typeof(p_details->'description') is distinct from 'string' or length(p_details->>'description')>2000 or
   jsonb_typeof(p_details->'base_price') is distinct from 'number' or
   jsonb_typeof(p_details->'is_available') is distinct from 'boolean' or
   jsonb_typeof(p_details->'is_archived') is distinct from 'boolean' or
   jsonb_typeof(p_details->'category_id') is distinct from 'string' then
  raise exception 'Invalid product details' using errcode='22023';end if;
 if (p_details->>'base_price')::numeric not between 0 and 1000000 or
    round((p_details->>'base_price')::numeric,2)<>(p_details->>'base_price')::numeric then
  raise exception 'Invalid price' using errcode='22023';end if;
 if not exists(select 1 from public.categories where id=(p_details->>'category_id')::uuid) then
  raise exception 'Invalid category' using errcode='22023';end if;
 -- Full option set required: omitted existing rows are a conflict, never a
 -- deletion. Disable choices explicitly so historical foreign keys survive.
 foreach kind in array array['size','sweetness'] loop
  v:=case when kind='size' then p_sizes else p_sweetness end;
  if jsonb_typeof(v) is distinct from 'array' then raise exception 'Invalid options' using errcode='22023';end if;
  if jsonb_array_length(v)>50 then raise exception 'Too many options' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(v)x where jsonb_typeof(x) is distinct from 'object') then
   raise exception 'Invalid option' using errcode='22023';end if;
  if (select count(distinct lower(btrim(x->>'label'))) from jsonb_array_elements(v)x)<>jsonb_array_length(v) then
   raise exception 'Option labels must be unique' using errcode='22023';end if;
  seen:='{}';idx:=0;
  for v in select value from jsonb_array_elements(case when kind='size' then p_sizes else p_sweetness end) loop
   if exists(select 1 from jsonb_object_keys(v)k where k not in('id','label','price','is_active')) or
      jsonb_typeof(v->'label') is distinct from 'string' or length(btrim(v->>'label')) not between 1 and 80 or
      jsonb_typeof(v->'is_active') is distinct from 'boolean' or
      (kind='sweetness' and v ? 'price') then raise exception 'Invalid option fields' using errcode='22023';end if;
   if kind='size' then
    if jsonb_typeof(v->'price') is distinct from 'number' then raise exception 'Invalid size price' using errcode='22023';end if;
    if (v->>'price')::numeric not between 0 and 1000000 or round((v->>'price')::numeric,2)<>(v->>'price')::numeric then
     raise exception 'Invalid size price' using errcode='22023';end if;
   end if;
   option_id:=nullif(v->>'id','')::uuid;
   if option_id is not null then
    if option_id=any(seen) then raise exception 'Duplicate option identifiers' using errcode='22023';end if;
    seen:=array_append(seen,option_id);
    if kind='size' then
     update public.product_sizes set label=btrim(v->>'label'),price=(v->>'price')::numeric,is_active=(v->>'is_active')::boolean,sort_order=idx
      where id=option_id and product_id=p_product_id;
    else
     update public.product_sweetness_options set label=btrim(v->>'label'),is_active=(v->>'is_active')::boolean,sort_order=idx
      where id=option_id and product_id=p_product_id;
    end if;
    if not found then raise exception 'Option changed or belongs to another product' using errcode='40001';end if;
   elsif kind='size' then
    insert into public.product_sizes(product_id,label,price,is_active,sort_order)values(p_product_id,btrim(v->>'label'),(v->>'price')::numeric,(v->>'is_active')::boolean,idx) returning id into option_id;
    seen:=array_append(seen,option_id);
   else
    insert into public.product_sweetness_options(product_id,label,is_active,sort_order)values(p_product_id,btrim(v->>'label'),(v->>'is_active')::boolean,idx) returning id into option_id;
    seen:=array_append(seen,option_id);
   end if;
   idx:=idx+1;
  end loop;
  if (kind='size' and exists(select 1 from public.product_sizes where product_id=p_product_id and not(id=any(seen)))) or
     (kind='sweetness' and exists(select 1 from public.product_sweetness_options where product_id=p_product_id and not(id=any(seen)))) then
   raise exception 'Full current option set required; reload' using errcode='40001';end if;
 end loop;
 update public.products set name=btrim(p_details->>'name'),description=p_details->>'description',
  category_id=(p_details->>'category_id')::uuid,base_price=(p_details->>'base_price')::numeric,
  is_available=(p_details->>'is_available')::boolean,is_archived=(p_details->>'is_archived')::boolean where id=p_product_id;
 if p_confirm_prices is true then
  select jsonb_build_object('base_price',base_price,'sizes',(select coalesce(jsonb_object_agg(label,price),'{}')from public.product_sizes where product_id=p_product_id and is_active)) into actual_prices from public.products where id=p_product_id;
  if p_confirmed_prices is null or p_confirmed_prices<>actual_prices then
   raise exception 'Confirm the complete final base and active size prices' using errcode='22023';end if;
  select * into p from public.products where id=p_product_id;
  perform private.approve_product_prices(p.id,p.price_revision,p.base_price,true,p_confirmation_reason);
 elsif p_confirmed_prices is not null then raise exception 'Price confirmation must be explicit' using errcode='22023';
 end if;
 -- An authorization failure or any validation/approval error rolls back ALL
 -- preceding product/option writes in this single RPC transaction.
 if not private.is_staff() then raise exception 'Staff access revoked' using errcode='42501';end if;
 return (select to_jsonb(saved)||jsonb_build_object(
  'product_sizes',(select coalesce(jsonb_agg(to_jsonb(s)order by s.sort_order,s.id),'[]')from public.product_sizes s where product_id=saved.id),
  'product_sweetness_options',(select coalesce(jsonb_agg(to_jsonb(s)order by s.sort_order,s.id),'[]')from public.product_sweetness_options s where product_id=saved.id))from public.products saved where saved.id=p_product_id);
end $$;
revoke all on function public.save_existing_product(uuid,timestamptz,jsonb,jsonb,jsonb,boolean,jsonb,text)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.save_existing_product(uuid,timestamptz,jsonb,jsonb,jsonb,boolean,jsonb,text) to authenticated;

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261017000800','20261017000800_atomic_product_save',array['-- Authorized for LOCAL testing only. Apply hosted only after separate approval.
begin;

-- Size writes already update/lock the parent. Sweetness edits must also make
-- an open editor stale, including direct authenticated REST edits.
create function private.touch_sweetness_product() returns trigger
language plpgsql security definer set search_path='''' as $$
begin
 if tg_op=''UPDATE'' and new is not distinct from old then return new;end if;
 update public.products set updated_at=clock_timestamp() where id=new.product_id;
 return new;
end $$;
create trigger sweetness_product_version after insert or update on public.product_sweetness_options
for each row execute function private.touch_sweetness_product();
revoke all on function private.touch_sweetness_product() from public,anon,authenticated,service_role;

create function public.save_existing_product(
 p_product_id uuid,p_expected_updated_at timestamptz,p_details jsonb,
 p_sizes jsonb,p_sweetness jsonb,p_confirm_prices boolean default false,
 p_confirmed_prices jsonb default null,p_confirmation_reason text default null
) returns jsonb language plpgsql security invoker set search_path='''' as $$
declare p public.products;v jsonb;kind text;option_id uuid;idx integer;seen uuid[];
 actual_prices jsonb;
begin
 if not private.is_staff() then raise exception ''Active MFA staff required'' using errcode=''42501'';end if;
 select * into p from public.products where id=p_product_id for update;
 if not found then raise exception ''Product unavailable'' using errcode=''42501'';end if;
 if p_expected_updated_at is null or p.updated_at<>p_expected_updated_at then
  raise exception ''Product changed; reload before saving'' using errcode=''40001'';end if;
 if jsonb_typeof(p_details) is distinct from ''object'' or
   (select count(*) from jsonb_object_keys(p_details))<>6 or
   exists(select 1 from jsonb_object_keys(p_details)k where k not in(''name'',''description'',''category_id'',''base_price'',''is_available'',''is_archived'')) or
   jsonb_typeof(p_details->''name'') is distinct from ''string'' or length(btrim(p_details->>''name'')) not between 1 and 160 or
   jsonb_typeof(p_details->''description'') is distinct from ''string'' or length(p_details->>''description'')>2000 or
   jsonb_typeof(p_details->''base_price'') is distinct from ''number'' or
   jsonb_typeof(p_details->''is_available'') is distinct from ''boolean'' or
   jsonb_typeof(p_details->''is_archived'') is distinct from ''boolean'' or
   jsonb_typeof(p_details->''category_id'') is distinct from ''string'' then
  raise exception ''Invalid product details'' using errcode=''22023'';end if;
 if (p_details->>''base_price'')::numeric not between 0 and 1000000 or
    round((p_details->>''base_price'')::numeric,2)<>(p_details->>''base_price'')::numeric then
  raise exception ''Invalid price'' using errcode=''22023'';end if;
 if not exists(select 1 from public.categories where id=(p_details->>''category_id'')::uuid) then
  raise exception ''Invalid category'' using errcode=''22023'';end if;
 -- Full option set required: omitted existing rows are a conflict, never a
 -- deletion. Disable choices explicitly so historical foreign keys survive.
 foreach kind in array array[''size'',''sweetness''] loop
  v:=case when kind=''size'' then p_sizes else p_sweetness end;
  if jsonb_typeof(v) is distinct from ''array'' then raise exception ''Invalid options'' using errcode=''22023'';end if;
  if jsonb_array_length(v)>50 then raise exception ''Too many options'' using errcode=''22023'';end if;
  if exists(select 1 from jsonb_array_elements(v)x where jsonb_typeof(x) is distinct from ''object'') then
   raise exception ''Invalid option'' using errcode=''22023'';end if;
  if (select count(distinct lower(btrim(x->>''label''))) from jsonb_array_elements(v)x)<>jsonb_array_length(v) then
   raise exception ''Option labels must be unique'' using errcode=''22023'';end if;
  seen:=''{}'';idx:=0;
  for v in select value from jsonb_array_elements(case when kind=''size'' then p_sizes else p_sweetness end) loop
   if exists(select 1 from jsonb_object_keys(v)k where k not in(''id'',''label'',''price'',''is_active'')) or
      jsonb_typeof(v->''label'') is distinct from ''string'' or length(btrim(v->>''label'')) not between 1 and 80 or
      jsonb_typeof(v->''is_active'') is distinct from ''boolean'' or
      (kind=''sweetness'' and v ? ''price'') then raise exception ''Invalid option fields'' using errcode=''22023'';end if;
   if kind=''size'' then
    if jsonb_typeof(v->''price'') is distinct from ''number'' then raise exception ''Invalid size price'' using errcode=''22023'';end if;
    if (v->>''price'')::numeric not between 0 and 1000000 or round((v->>''price'')::numeric,2)<>(v->>''price'')::numeric then
     raise exception ''Invalid size price'' using errcode=''22023'';end if;
   end if;
   option_id:=nullif(v->>''id'','''')::uuid;
   if option_id is not null then
    if option_id=any(seen) then raise exception ''Duplicate option identifiers'' using errcode=''22023'';end if;
    seen:=array_append(seen,option_id);
    if kind=''size'' then
     update public.product_sizes set label=btrim(v->>''label''),price=(v->>''price'')::numeric,is_active=(v->>''is_active'')::boolean,sort_order=idx
      where id=option_id and product_id=p_product_id;
    else
     update public.product_sweetness_options set label=btrim(v->>''label''),is_active=(v->>''is_active'')::boolean,sort_order=idx
      where id=option_id and product_id=p_product_id;
    end if;
    if not found then raise exception ''Option changed or belongs to another product'' using errcode=''40001'';end if;
   elsif kind=''size'' then
    insert into public.product_sizes(product_id,label,price,is_active,sort_order)values(p_product_id,btrim(v->>''label''),(v->>''price'')::numeric,(v->>''is_active'')::boolean,idx) returning id into option_id;
    seen:=array_append(seen,option_id);
   else
    insert into public.product_sweetness_options(product_id,label,is_active,sort_order)values(p_product_id,btrim(v->>''label''),(v->>''is_active'')::boolean,idx) returning id into option_id;
    seen:=array_append(seen,option_id);
   end if;
   idx:=idx+1;
  end loop;
  if (kind=''size'' and exists(select 1 from public.product_sizes where product_id=p_product_id and not(id=any(seen)))) or
     (kind=''sweetness'' and exists(select 1 from public.product_sweetness_options where product_id=p_product_id and not(id=any(seen)))) then
   raise exception ''Full current option set required; reload'' using errcode=''40001'';end if;
 end loop;
 update public.products set name=btrim(p_details->>''name''),description=p_details->>''description'',
  category_id=(p_details->>''category_id'')::uuid,base_price=(p_details->>''base_price'')::numeric,
  is_available=(p_details->>''is_available'')::boolean,is_archived=(p_details->>''is_archived'')::boolean where id=p_product_id;
 if p_confirm_prices is true then
  select jsonb_build_object(''base_price'',base_price,''sizes'',(select coalesce(jsonb_object_agg(label,price),''{}'')from public.product_sizes where product_id=p_product_id and is_active)) into actual_prices from public.products where id=p_product_id;
  if p_confirmed_prices is null or p_confirmed_prices<>actual_prices then
   raise exception ''Confirm the complete final base and active size prices'' using errcode=''22023'';end if;
  select * into p from public.products where id=p_product_id;
  perform private.approve_product_prices(p.id,p.price_revision,p.base_price,true,p_confirmation_reason);
 elsif p_confirmed_prices is not null then raise exception ''Price confirmation must be explicit'' using errcode=''22023'';
 end if;
 -- An authorization failure or any validation/approval error rolls back ALL
 -- preceding product/option writes in this single RPC transaction.
 if not private.is_staff() then raise exception ''Staff access revoked'' using errcode=''42501'';end if;
 return (select to_jsonb(saved)||jsonb_build_object(
  ''product_sizes'',(select coalesce(jsonb_agg(to_jsonb(s)order by s.sort_order,s.id),''[]'')from public.product_sizes s where product_id=saved.id),
  ''product_sweetness_options'',(select coalesce(jsonb_agg(to_jsonb(s)order by s.sort_order,s.id),''[]'')from public.product_sweetness_options s where product_id=saved.id))from public.products saved where saved.id=p_product_id);
end $$;
revoke all on function public.save_existing_product(uuid,timestamptz,jsonb,jsonb,jsonb,boolean,jsonb,text)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.save_existing_product(uuid,timestamptz,jsonb,jsonb,jsonb,boolean,jsonb,text) to authenticated;
commit;
']);

-- supabase/migrations/20261018000900_developer_catalog_import.sql; SHA256 789d4aba7cf916b786579c47c944efed84ebfcccec9b39be86fe9f643dc5f568


-- Serialize authorization with account bans/deletions/role revocations. The
-- locked tuple values, not a statement-snapshot helper alone, are checked after
-- a concurrent account update finishes. Locks last until transaction end.
create function private.lock_catalog_developer() returns void
language plpgsql security definer set search_path='' as $$
declare u record; r record; caller uuid:=auth.uid();
begin
 if caller is null or coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then
  raise exception 'Active MFA developer required' using errcode='42501'; end if;
 select is_anonymous,deleted_at,banned_until into u from auth.users where id=caller for share;
 if not found then raise exception 'Active MFA developer required' using errcode='42501';end if;
 if coalesce(u.is_anonymous,false) or u.deleted_at is not null or
    (u.banned_until is not null and u.banned_until>clock_timestamp()) then
  raise exception 'Active MFA developer required' using errcode='42501';end if;
 select role,is_active into r from public.user_roles where user_id=caller for share;
 if not found then raise exception 'Active MFA developer required' using errcode='42501';end if;
 if not r.is_active or r.role<>'developer'::public.app_role then
  raise exception 'Active MFA developer required' using errcode='42501';end if;
end $$;
revoke all on function private.lock_catalog_developer()
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.lock_catalog_developer() to authenticated;

create function public.create_catalog_product(
 p_product jsonb,p_sizes jsonb,p_sweetness jsonb,p_image jsonb
) returns uuid language plpgsql security invoker set search_path='' as $$
declare product_id uuid; category_id uuid; item jsonb; kind text; idx integer;
begin
 perform private.lock_catalog_developer();
 if jsonb_typeof(p_product) is distinct from 'object' or
    (select count(*) from jsonb_object_keys(p_product))<>6 or
    exists(select 1 from jsonb_object_keys(p_product)k where k not in('id','slug','category_id','name','description','base_price')) or
    jsonb_typeof(p_product->'id') is distinct from 'string' or
    jsonb_typeof(p_product->'category_id') is distinct from 'string' or
    jsonb_typeof(p_product->'slug') is distinct from 'string' or
    length(p_product->>'slug') not between 1 and 160 or
    (p_product->>'slug')!~'^[a-z0-9]+(-[a-z0-9]+)*$' or
    jsonb_typeof(p_product->'name') is distinct from 'string' or
    length(btrim(p_product->>'name')) not between 1 and 160 or
    jsonb_typeof(p_product->'description') is distinct from 'string' or length(p_product->>'description')>2000 or
    jsonb_typeof(p_product->'base_price') is distinct from 'number' then
  raise exception 'Invalid product payload' using errcode='22023';end if;
 product_id:=(p_product->>'id')::uuid;category_id:=(p_product->>'category_id')::uuid;
 if (p_product->>'base_price')::numeric not between 0 and 1000000 or
    round((p_product->>'base_price')::numeric,2)<>(p_product->>'base_price')::numeric then
  raise exception 'Invalid product price' using errcode='22023';end if;
 perform 1 from public.categories c where c.id=category_id and c.is_active for share;
 if not found then raise exception 'Invalid category' using errcode='22023';end if;
 if jsonb_typeof(p_image) is distinct from 'object' or
    (select count(*)from jsonb_object_keys(p_image))<>1 or
    jsonb_typeof(p_image->'alt_text') is distinct from 'string' or length(p_image->>'alt_text')>200 then
  raise exception 'Invalid image slot' using errcode='22023';end if;
 foreach kind in array array['size','sweetness'] loop
  item:=case when kind='size' then p_sizes else p_sweetness end;
  if jsonb_typeof(item) is distinct from 'array' or jsonb_array_length(item)>50 then
   raise exception 'Invalid options' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(item)x where jsonb_typeof(x) is distinct from 'object') then
   raise exception 'Invalid option' using errcode='22023';end if;
  if (select count(distinct lower(btrim(x->>'label')))from jsonb_array_elements(item)x)<>jsonb_array_length(item) or
     (select count(distinct x->>'id')from jsonb_array_elements(item)x)<>jsonb_array_length(item) then
   raise exception 'Duplicate or missing option identifiers/labels' using errcode='22023';end if;
  for item in select value from jsonb_array_elements(case when kind='size' then p_sizes else p_sweetness end)loop
   if (select count(*)from jsonb_object_keys(item))<>(case when kind='size' then 4 else 3 end) or
      exists(select 1 from jsonb_object_keys(item)k where k not in('id','label','price','is_active')) or
      (kind='sweetness' and item?'price') or
      jsonb_typeof(item->'id') is distinct from 'string' or
      jsonb_typeof(item->'label') is distinct from 'string' or length(btrim(item->>'label')) not between 1 and 80 or
      jsonb_typeof(item->'is_active') is distinct from 'boolean' then
    raise exception 'Invalid option fields' using errcode='22023';end if;
   perform (item->>'id')::uuid;
   if kind='size' then
    if jsonb_typeof(item->'price') is distinct from 'number' then raise exception 'Invalid size price' using errcode='22023';end if;
    if (item->>'price')::numeric not between 0 and 1000000 or round((item->>'price')::numeric,2)<>(item->>'price')::numeric then
     raise exception 'Invalid size price' using errcode='22023';end if;
   end if;
  end loop;
 end loop;
 -- No upsert: a conflicting UUID/slug aborts the entire RPC.
 insert into public.products(id,slug,category_id,name,description,base_price,is_available,is_archived)
 values(product_id,p_product->>'slug',category_id,btrim(p_product->>'name'),p_product->>'description',(p_product->>'base_price')::numeric,false,false);
 foreach kind in array array['size','sweetness'] loop
  idx:=0;
  for item in select value from jsonb_array_elements(case when kind='size' then p_sizes else p_sweetness end)loop
   if kind='size' then
    insert into public.product_sizes(id,product_id,label,price,is_active,sort_order)
     values((item->>'id')::uuid,product_id,btrim(item->>'label'),(item->>'price')::numeric,(item->>'is_active')::boolean,idx);
   else
    insert into public.product_sweetness_options(id,product_id,label,is_active,sort_order)
     values((item->>'id')::uuid,product_id,btrim(item->>'label'),(item->>'is_active')::boolean,idx);
   end if;
   idx:=idx+1;
  end loop;
 end loop;
 insert into public.product_images(product_id,storage_path,alt_text)
 values(product_id,'products/'||product_id::text||'/main.webp',p_image->>'alt_text');
 perform private.lock_catalog_developer();
 return product_id;
end $$;
revoke all on function public.create_catalog_product(jsonb,jsonb,jsonb,jsonb)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.create_catalog_product(jsonb,jsonb,jsonb,jsonb) to authenticated;

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261018000900','20261018000900_developer_catalog_import',array['-- Production-compatible schema change, authorized for LOCAL application only.
-- No local-order capability, credentials, table grants or RLS changes.
begin;

-- Serialize authorization with account bans/deletions/role revocations. The
-- locked tuple values, not a statement-snapshot helper alone, are checked after
-- a concurrent account update finishes. Locks last until transaction end.
create function private.lock_catalog_developer() returns void
language plpgsql security definer set search_path='''' as $$
declare u record; r record; caller uuid:=auth.uid();
begin
 if caller is null or coalesce(auth.jwt()->>''aal'',''aal1'')<>''aal2'' then
  raise exception ''Active MFA developer required'' using errcode=''42501''; end if;
 select is_anonymous,deleted_at,banned_until into u from auth.users where id=caller for share;
 if not found then raise exception ''Active MFA developer required'' using errcode=''42501'';end if;
 if coalesce(u.is_anonymous,false) or u.deleted_at is not null or
    (u.banned_until is not null and u.banned_until>clock_timestamp()) then
  raise exception ''Active MFA developer required'' using errcode=''42501'';end if;
 select role,is_active into r from public.user_roles where user_id=caller for share;
 if not found then raise exception ''Active MFA developer required'' using errcode=''42501'';end if;
 if not r.is_active or r.role<>''developer''::public.app_role then
  raise exception ''Active MFA developer required'' using errcode=''42501'';end if;
end $$;
revoke all on function private.lock_catalog_developer()
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.lock_catalog_developer() to authenticated;

create function public.create_catalog_product(
 p_product jsonb,p_sizes jsonb,p_sweetness jsonb,p_image jsonb
) returns uuid language plpgsql security invoker set search_path='''' as $$
declare product_id uuid; category_id uuid; item jsonb; kind text; idx integer;
begin
 perform private.lock_catalog_developer();
 if jsonb_typeof(p_product) is distinct from ''object'' or
    (select count(*) from jsonb_object_keys(p_product))<>6 or
    exists(select 1 from jsonb_object_keys(p_product)k where k not in(''id'',''slug'',''category_id'',''name'',''description'',''base_price'')) or
    jsonb_typeof(p_product->''id'') is distinct from ''string'' or
    jsonb_typeof(p_product->''category_id'') is distinct from ''string'' or
    jsonb_typeof(p_product->''slug'') is distinct from ''string'' or
    length(p_product->>''slug'') not between 1 and 160 or
    (p_product->>''slug'')!~''^[a-z0-9]+(-[a-z0-9]+)*$'' or
    jsonb_typeof(p_product->''name'') is distinct from ''string'' or
    length(btrim(p_product->>''name'')) not between 1 and 160 or
    jsonb_typeof(p_product->''description'') is distinct from ''string'' or length(p_product->>''description'')>2000 or
    jsonb_typeof(p_product->''base_price'') is distinct from ''number'' then
  raise exception ''Invalid product payload'' using errcode=''22023'';end if;
 product_id:=(p_product->>''id'')::uuid;category_id:=(p_product->>''category_id'')::uuid;
 if (p_product->>''base_price'')::numeric not between 0 and 1000000 or
    round((p_product->>''base_price'')::numeric,2)<>(p_product->>''base_price'')::numeric then
  raise exception ''Invalid product price'' using errcode=''22023'';end if;
 perform 1 from public.categories c where c.id=category_id and c.is_active for share;
 if not found then raise exception ''Invalid category'' using errcode=''22023'';end if;
 if jsonb_typeof(p_image) is distinct from ''object'' or
    (select count(*)from jsonb_object_keys(p_image))<>1 or
    jsonb_typeof(p_image->''alt_text'') is distinct from ''string'' or length(p_image->>''alt_text'')>200 then
  raise exception ''Invalid image slot'' using errcode=''22023'';end if;
 foreach kind in array array[''size'',''sweetness''] loop
  item:=case when kind=''size'' then p_sizes else p_sweetness end;
  if jsonb_typeof(item) is distinct from ''array'' or jsonb_array_length(item)>50 then
   raise exception ''Invalid options'' using errcode=''22023'';end if;
  if exists(select 1 from jsonb_array_elements(item)x where jsonb_typeof(x) is distinct from ''object'') then
   raise exception ''Invalid option'' using errcode=''22023'';end if;
  if (select count(distinct lower(btrim(x->>''label'')))from jsonb_array_elements(item)x)<>jsonb_array_length(item) or
     (select count(distinct x->>''id'')from jsonb_array_elements(item)x)<>jsonb_array_length(item) then
   raise exception ''Duplicate or missing option identifiers/labels'' using errcode=''22023'';end if;
  for item in select value from jsonb_array_elements(case when kind=''size'' then p_sizes else p_sweetness end)loop
   if (select count(*)from jsonb_object_keys(item))<>(case when kind=''size'' then 4 else 3 end) or
      exists(select 1 from jsonb_object_keys(item)k where k not in(''id'',''label'',''price'',''is_active'')) or
      (kind=''sweetness'' and item?''price'') or
      jsonb_typeof(item->''id'') is distinct from ''string'' or
      jsonb_typeof(item->''label'') is distinct from ''string'' or length(btrim(item->>''label'')) not between 1 and 80 or
      jsonb_typeof(item->''is_active'') is distinct from ''boolean'' then
    raise exception ''Invalid option fields'' using errcode=''22023'';end if;
   perform (item->>''id'')::uuid;
   if kind=''size'' then
    if jsonb_typeof(item->''price'') is distinct from ''number'' then raise exception ''Invalid size price'' using errcode=''22023'';end if;
    if (item->>''price'')::numeric not between 0 and 1000000 or round((item->>''price'')::numeric,2)<>(item->>''price'')::numeric then
     raise exception ''Invalid size price'' using errcode=''22023'';end if;
   end if;
  end loop;
 end loop;
 -- No upsert: a conflicting UUID/slug aborts the entire RPC.
 insert into public.products(id,slug,category_id,name,description,base_price,is_available,is_archived)
 values(product_id,p_product->>''slug'',category_id,btrim(p_product->>''name''),p_product->>''description'',(p_product->>''base_price'')::numeric,false,false);
 foreach kind in array array[''size'',''sweetness''] loop
  idx:=0;
  for item in select value from jsonb_array_elements(case when kind=''size'' then p_sizes else p_sweetness end)loop
   if kind=''size'' then
    insert into public.product_sizes(id,product_id,label,price,is_active,sort_order)
     values((item->>''id'')::uuid,product_id,btrim(item->>''label''),(item->>''price'')::numeric,(item->>''is_active'')::boolean,idx);
   else
    insert into public.product_sweetness_options(id,product_id,label,is_active,sort_order)
     values((item->>''id'')::uuid,product_id,btrim(item->>''label''),(item->>''is_active'')::boolean,idx);
   end if;
   idx:=idx+1;
  end loop;
 end loop;
 insert into public.product_images(product_id,storage_path,alt_text)
 values(product_id,''products/''||product_id::text||''/main.webp'',p_image->>''alt_text'');
 perform private.lock_catalog_developer();
 return product_id;
end $$;
revoke all on function public.create_catalog_product(jsonb,jsonb,jsonb,jsonb)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.create_catalog_product(jsonb,jsonb,jsonb,jsonb) to authenticated;
commit;
']);

-- supabase/migrations/20261018001000_menu_sections.sql; SHA256 4bd19653919d2a0c2aae6906db5b7718aa452932dcdcdbce0fa165f364cb6d59

create table public.menu_sections (
 id uuid primary key,
 name text not null unique check(length(btrim(name)) between 1 and 80),
 sort_order integer not null unique,
 is_active boolean not null default true,
 updated_at timestamptz not null default clock_timestamp()
);
alter table public.menu_sections enable row level security;
revoke all on public.menu_sections from public,anon,authenticated,service_role;
grant select on public.menu_sections to anon,authenticated;
grant insert(id,name,sort_order,is_active),update(name,sort_order,is_active) on public.menu_sections to authenticated;
create policy menu_sections_read on public.menu_sections for select to anon,authenticated using(is_active or (select private.is_staff()));
create policy menu_sections_create on public.menu_sections for insert to authenticated with check((select private.is_developer()));
create policy menu_sections_edit on public.menu_sections for update to authenticated using((select private.is_developer())) with check((select private.is_developer()));
create trigger menu_section_version before update on public.menu_sections for each row execute function private.touch_product();
alter table public.products add column menu_section_id uuid references public.menu_sections(id) on delete restrict;
create index products_menu_section_idx on public.products(menu_section_id) where not is_archived;
grant update(menu_section_id) on public.products to authenticated;

create function private.lock_menu_staff() returns void language plpgsql security definer set search_path='' as $$
declare u record;r record;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then raise exception 'Active MFA staff required' using errcode='42501';end if;
 select deleted_at,banned_until,is_anonymous into u from auth.users where id=auth.uid() for share;
 if not found or u.deleted_at is not null or coalesce(u.is_anonymous,false) or (u.banned_until is not null and u.banned_until>clock_timestamp()) then raise exception 'Active MFA staff required' using errcode='42501';end if;
 select role,is_active into r from public.user_roles where user_id=auth.uid() for share;
 if not found or not r.is_active or r.role not in('developer','cafe_admin') then raise exception 'Active MFA staff required' using errcode='42501';end if;
end $$;
revoke all on function private.lock_menu_staff() from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.lock_menu_staff() to authenticated;

-- Only locks/validates one existing active section; never modifies it. This
-- avoids SELECT FOR SHARE inheriting the developer-only UPDATE RLS policy.
create function private.lock_menu_section(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform private.lock_menu_staff();
 perform 1 from public.menu_sections where id=p_id and is_active for share;
 if not found then raise exception 'Invalid or inactive menu section' using errcode='22023';end if;
end $$;
revoke all on function private.lock_menu_section(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.lock_menu_section(uuid) to authenticated;
create function private.validate_menu_section() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.menu_section_id is not null and (tg_op='INSERT' or new.menu_section_id is distinct from old.menu_section_id) then
  perform private.lock_menu_section(new.menu_section_id);
 end if;
 return new;
end $$;
create trigger valid_product_menu_section before insert or update of menu_section_id on public.products for each row execute function private.validate_menu_section();
revoke all on function private.validate_menu_section() from public,anon,authenticated,service_role;

-- Adds a section to the existing atomic editor without weakening its closed
-- details payload, stale version check, options or complete-price confirmation.
create function public.save_existing_product_section(
 p_product_id uuid,p_expected_updated_at timestamptz,p_details jsonb,
 p_sizes jsonb,p_sweetness jsonb,p_section_id uuid,
 p_confirm_prices boolean default false,p_confirmed_prices jsonb default null,
 p_confirmation_reason text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 perform private.lock_menu_staff();
 perform 1 from public.products where id=p_product_id for update;
 if p_section_id is not null then
  perform private.lock_menu_section(p_section_id);
 end if;
 result:=public.save_existing_product(p_product_id,p_expected_updated_at,p_details,p_sizes,p_sweetness,p_confirm_prices,p_confirmed_prices,p_confirmation_reason);
 update public.products set menu_section_id=p_section_id where id=p_product_id and menu_section_id is distinct from p_section_id;
 select result||jsonb_build_object('menu_section_id',p.menu_section_id,'updated_at',p.updated_at) into result from public.products p where p.id=p_product_id;
 perform private.lock_menu_staff();return result;
end $$;
revoke all on function public.save_existing_product_section(uuid,timestamptz,jsonb,jsonb,jsonb,uuid,boolean,jsonb,text) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.save_existing_product_section(uuid,timestamptz,jsonb,jsonb,jsonb,uuid,boolean,jsonb,text) to authenticated;

create function public.manage_menu_section(p_id uuid,p_name text,p_sort_order integer,p_active boolean,p_expected_updated_at timestamptz default null) returns public.menu_sections
language plpgsql security invoker set search_path='' as $$
declare result public.menu_sections;
begin
 perform private.lock_catalog_developer();
 if p_id is null or p_active is null or p_name is null or length(btrim(p_name))not between 1 and 80 or p_sort_order is null then raise exception 'Invalid section' using errcode='22023';end if;
 select * into result from public.menu_sections where id=p_id for update;
 if found then
  if p_expected_updated_at is null or result.updated_at<>p_expected_updated_at then raise exception 'Section changed' using errcode='40001';end if;
  update public.menu_sections set name=btrim(p_name),sort_order=p_sort_order,is_active=p_active where id=p_id returning * into result;
 else
  if p_expected_updated_at is not null then raise exception 'Section unavailable' using errcode='40001';end if;
  insert into public.menu_sections(id,name,sort_order,is_active)values(p_id,btrim(p_name),p_sort_order,p_active)returning * into result;
 end if;
 perform private.lock_catalog_developer();return result;
end $$;
revoke all on function public.manage_menu_section(uuid,text,integer,boolean,timestamptz) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.manage_menu_section(uuid,text,integer,boolean,timestamptz) to authenticated;

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261018001000','20261018001000_menu_sections',array['-- Authorized LOCAL application only; hosted execution needs separate approval.
begin;
create table public.menu_sections (
 id uuid primary key,
 name text not null unique check(length(btrim(name)) between 1 and 80),
 sort_order integer not null unique,
 is_active boolean not null default true,
 updated_at timestamptz not null default clock_timestamp()
);
alter table public.menu_sections enable row level security;
revoke all on public.menu_sections from public,anon,authenticated,service_role;
grant select on public.menu_sections to anon,authenticated;
grant insert(id,name,sort_order,is_active),update(name,sort_order,is_active) on public.menu_sections to authenticated;
create policy menu_sections_read on public.menu_sections for select to anon,authenticated using(is_active or (select private.is_staff()));
create policy menu_sections_create on public.menu_sections for insert to authenticated with check((select private.is_developer()));
create policy menu_sections_edit on public.menu_sections for update to authenticated using((select private.is_developer())) with check((select private.is_developer()));
create trigger menu_section_version before update on public.menu_sections for each row execute function private.touch_product();
alter table public.products add column menu_section_id uuid references public.menu_sections(id) on delete restrict;
create index products_menu_section_idx on public.products(menu_section_id) where not is_archived;
grant update(menu_section_id) on public.products to authenticated;

create function private.lock_menu_staff() returns void language plpgsql security definer set search_path='''' as $$
declare u record;r record;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>''aal'',''aal1'')<>''aal2'' then raise exception ''Active MFA staff required'' using errcode=''42501'';end if;
 select deleted_at,banned_until,is_anonymous into u from auth.users where id=auth.uid() for share;
 if not found or u.deleted_at is not null or coalesce(u.is_anonymous,false) or (u.banned_until is not null and u.banned_until>clock_timestamp()) then raise exception ''Active MFA staff required'' using errcode=''42501'';end if;
 select role,is_active into r from public.user_roles where user_id=auth.uid() for share;
 if not found or not r.is_active or r.role not in(''developer'',''cafe_admin'') then raise exception ''Active MFA staff required'' using errcode=''42501'';end if;
end $$;
revoke all on function private.lock_menu_staff() from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.lock_menu_staff() to authenticated;

-- Only locks/validates one existing active section; never modifies it. This
-- avoids SELECT FOR SHARE inheriting the developer-only UPDATE RLS policy.
create function private.lock_menu_section(p_id uuid) returns void language plpgsql security definer set search_path='''' as $$
begin
 perform private.lock_menu_staff();
 perform 1 from public.menu_sections where id=p_id and is_active for share;
 if not found then raise exception ''Invalid or inactive menu section'' using errcode=''22023'';end if;
end $$;
revoke all on function private.lock_menu_section(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.lock_menu_section(uuid) to authenticated;
create function private.validate_menu_section() returns trigger language plpgsql security invoker set search_path='''' as $$
begin
 if new.menu_section_id is not null and (tg_op=''INSERT'' or new.menu_section_id is distinct from old.menu_section_id) then
  perform private.lock_menu_section(new.menu_section_id);
 end if;
 return new;
end $$;
create trigger valid_product_menu_section before insert or update of menu_section_id on public.products for each row execute function private.validate_menu_section();
revoke all on function private.validate_menu_section() from public,anon,authenticated,service_role;

-- Adds a section to the existing atomic editor without weakening its closed
-- details payload, stale version check, options or complete-price confirmation.
create function public.save_existing_product_section(
 p_product_id uuid,p_expected_updated_at timestamptz,p_details jsonb,
 p_sizes jsonb,p_sweetness jsonb,p_section_id uuid,
 p_confirm_prices boolean default false,p_confirmed_prices jsonb default null,
 p_confirmation_reason text default null
) returns jsonb language plpgsql security invoker set search_path='''' as $$
declare result jsonb;
begin
 perform private.lock_menu_staff();
 perform 1 from public.products where id=p_product_id for update;
 if p_section_id is not null then
  perform private.lock_menu_section(p_section_id);
 end if;
 result:=public.save_existing_product(p_product_id,p_expected_updated_at,p_details,p_sizes,p_sweetness,p_confirm_prices,p_confirmed_prices,p_confirmation_reason);
 update public.products set menu_section_id=p_section_id where id=p_product_id and menu_section_id is distinct from p_section_id;
 select result||jsonb_build_object(''menu_section_id'',p.menu_section_id,''updated_at'',p.updated_at) into result from public.products p where p.id=p_product_id;
 perform private.lock_menu_staff();return result;
end $$;
revoke all on function public.save_existing_product_section(uuid,timestamptz,jsonb,jsonb,jsonb,uuid,boolean,jsonb,text) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.save_existing_product_section(uuid,timestamptz,jsonb,jsonb,jsonb,uuid,boolean,jsonb,text) to authenticated;

create function public.manage_menu_section(p_id uuid,p_name text,p_sort_order integer,p_active boolean,p_expected_updated_at timestamptz default null) returns public.menu_sections
language plpgsql security invoker set search_path='''' as $$
declare result public.menu_sections;
begin
 perform private.lock_catalog_developer();
 if p_id is null or p_active is null or p_name is null or length(btrim(p_name))not between 1 and 80 or p_sort_order is null then raise exception ''Invalid section'' using errcode=''22023'';end if;
 select * into result from public.menu_sections where id=p_id for update;
 if found then
  if p_expected_updated_at is null or result.updated_at<>p_expected_updated_at then raise exception ''Section changed'' using errcode=''40001'';end if;
  update public.menu_sections set name=btrim(p_name),sort_order=p_sort_order,is_active=p_active where id=p_id returning * into result;
 else
  if p_expected_updated_at is not null then raise exception ''Section unavailable'' using errcode=''40001'';end if;
  insert into public.menu_sections(id,name,sort_order,is_active)values(p_id,btrim(p_name),p_sort_order,p_active)returning * into result;
 end if;
 perform private.lock_catalog_developer();return result;
end $$;
revoke all on function public.manage_menu_section(uuid,text,integer,boolean,timestamptz) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.manage_menu_section(uuid,text,integer,boolean,timestamptz) to authenticated;
commit;
']);

-- deployment/workers/migration-011-production.proposed.sql; SHA256 dcebd7a2551423dd25648e41ece6541d6b763a5a4ae1c3be47395dccf40a32bf

create table private.menu_section_removal_audit(
 id uuid primary key default gen_random_uuid(),
 section_id uuid not null unique,
 actor_id uuid not null references auth.users(id) on delete restrict,
 confirmed_name text not null,
 deleted_row jsonb not null,
 reason text not null,
 removed_at timestamptz not null default clock_timestamp()
);
alter table private.menu_section_removal_audit enable row level security;
revoke all on private.menu_section_removal_audit from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='earvins_local_order_server') then
  execute 'revoke all on private.menu_section_removal_audit from earvins_local_order_server';
 end if;
end $optional_local_role$;

-- Privileged READ helper only: expose no retained records, and fail closed on
-- references or dependencies outside the reviewed application schemas.
create function private.check_menu_section_removal(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r record; referenced boolean;
begin
 perform private.lock_catalog_developer();
 if exists(select 1 from public.products where menu_section_id=p_id) then
  raise exception 'Category contains products, including archived products. Move them explicitly or keep this category.' using errcode='55000';
 end if;
 if exists(select 1 from pg_catalog.pg_constraint c join pg_catalog.pg_class t on t.oid=c.conrelid join pg_catalog.pg_namespace n on n.oid=t.relnamespace where c.contype='f'and c.confrelid='public.menu_sections'::regclass and n.nspname not in('public','private','local_ordering')) then
  raise exception 'Category dependency inventory requires review' using errcode='55000';
 end if;
 for r in select n.nspname,t.relname from pg_catalog.pg_class t join pg_catalog.pg_namespace n on n.oid=t.relnamespace where t.relkind in('r','p')and n.nspname in('public','private','local_ordering')and t.oid<>'public.menu_sections'::regclass loop
  execute pg_catalog.format('select exists(select 1 from %I.%I x where pg_catalog.strpos(pg_catalog.to_jsonb(x)::text,$1)>0)',r.nspname,r.relname)into referenced using p_id::text;
  if referenced then raise exception 'Category is referenced by retained data. Keep this category.' using errcode='55000';end if;
 end loop;
end $$;
revoke all on function private.check_menu_section_removal(uuid) from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='earvins_local_order_server') then
  execute 'revoke all on function private.check_menu_section_removal(uuid) from earvins_local_order_server';
 end if;
end $optional_local_role$;
grant execute on function private.check_menu_section_removal(uuid)to authenticated;

create function private.guard_menu_section_removal()returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 perform private.lock_catalog_developer();
 if pg_catalog.current_setting('earvins.remove_section_id',true)is distinct from old.id::text or
    pg_catalog.current_setting('earvins.remove_section_name',true)is distinct from old.name or
    pg_catalog.current_setting('earvins.remove_section_version',true)is distinct from old.updated_at::text then
  raise exception 'Exact category confirmation required through removal RPC' using errcode='42501';
 end if;
 perform private.check_menu_section_removal(old.id);
 return old;
end $$;
revoke all on function private.guard_menu_section_removal()from public,anon,authenticated,service_role;
create trigger guarded_menu_section_removal before delete on public.menu_sections for each row execute function private.guard_menu_section_removal();

-- Audit-only privileged INSERT. This trigger cannot delete or edit application
-- data, and no browser role can forge, update or erase the audit table.
create function private.record_menu_section_removal()returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform private.lock_catalog_developer();
 insert into private.menu_section_removal_audit(section_id,actor_id,confirmed_name,deleted_row,reason)
 values(old.id,auth.uid(),old.name,to_jsonb(old),'Developer removed unused category after exact-name confirmation');
 return old;
end $$;
revoke all on function private.record_menu_section_removal()from public,anon,authenticated,service_role;
create trigger record_menu_section_removal after delete on public.menu_sections for each row execute function private.record_menu_section_removal();

create function private.prevent_removed_section_id_reuse()returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from private.menu_section_removal_audit where section_id=new.id)then raise exception 'Removed category identifier cannot be reused' using errcode='55000';end if;
 return new;
end $$;
revoke all on function private.prevent_removed_section_id_reuse()from public,anon,authenticated,service_role;
create trigger prevent_removed_section_id_reuse before insert on public.menu_sections for each row execute function private.prevent_removed_section_id_reuse();

-- Direct REST DELETE sees no eligible row; only the guarded, transaction-local
-- RPC context enables the Developer policy. BEFORE DELETE still enforces it.
grant delete on public.menu_sections to authenticated;
create policy menu_sections_guarded_delete on public.menu_sections for delete to authenticated
using((select private.is_developer())and id::text=pg_catalog.current_setting('earvins.remove_section_id',true));
create function public.remove_unused_menu_section(p_id uuid,p_expected_updated_at timestamptz,p_confirm_name text)returns jsonb
language plpgsql security invoker set search_path='' as $$
declare target public.menu_sections;
begin
 perform private.lock_catalog_developer();
 perform pg_catalog.set_config('lock_timeout','3s',true);
 select * into target from public.menu_sections where id=p_id for update;
 if not found or p_expected_updated_at is null or target.updated_at<>p_expected_updated_at then raise exception 'Category changed. Refresh and review.' using errcode='40001';end if;
 if p_confirm_name is null or p_confirm_name<>target.name then raise exception 'Type the exact category name' using errcode='22023';end if;
 perform private.check_menu_section_removal(target.id);
 perform pg_catalog.set_config('earvins.remove_section_id',target.id::text,true);
 perform pg_catalog.set_config('earvins.remove_section_name',target.name,true);
 perform pg_catalog.set_config('earvins.remove_section_version',target.updated_at::text,true);
 delete from public.menu_sections where id=target.id;
 if not found then raise exception 'Category removal denied' using errcode='42501';end if;
 perform pg_catalog.set_config('earvins.remove_section_id','',true);
 perform pg_catalog.set_config('earvins.remove_section_name','',true);
 perform pg_catalog.set_config('earvins.remove_section_version','',true);
 return jsonb_build_object('removed',true,'id',target.id);
end $$;
revoke all on function public.remove_unused_menu_section(uuid,timestamptz,text) from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='earvins_local_order_server') then
  execute 'revoke all on function public.remove_unused_menu_section(uuid,timestamptz,text) from earvins_local_order_server';
 end if;
end $optional_local_role$;
grant execute on function public.remove_unused_menu_section(uuid,timestamptz,text)to authenticated;

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261020001100','migration-011-production.proposed',array['-- Approved LOCAL application only. Hosted execution requires separate approval.
begin;
create table private.menu_section_removal_audit(
 id uuid primary key default gen_random_uuid(),
 section_id uuid not null unique,
 actor_id uuid not null references auth.users(id) on delete restrict,
 confirmed_name text not null,
 deleted_row jsonb not null,
 reason text not null,
 removed_at timestamptz not null default clock_timestamp()
);
alter table private.menu_section_removal_audit enable row level security;
revoke all on private.menu_section_removal_audit from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname=''earvins_local_order_server'') then
  execute ''revoke all on private.menu_section_removal_audit from earvins_local_order_server'';
 end if;
end $optional_local_role$;

-- Privileged READ helper only: expose no retained records, and fail closed on
-- references or dependencies outside the reviewed application schemas.
create function private.check_menu_section_removal(p_id uuid) returns void
language plpgsql security definer set search_path='''' as $$
declare r record; referenced boolean;
begin
 perform private.lock_catalog_developer();
 if exists(select 1 from public.products where menu_section_id=p_id) then
  raise exception ''Category contains products, including archived products. Move them explicitly or keep this category.'' using errcode=''55000'';
 end if;
 if exists(select 1 from pg_catalog.pg_constraint c join pg_catalog.pg_class t on t.oid=c.conrelid join pg_catalog.pg_namespace n on n.oid=t.relnamespace where c.contype=''f''and c.confrelid=''public.menu_sections''::regclass and n.nspname not in(''public'',''private'',''local_ordering'')) then
  raise exception ''Category dependency inventory requires review'' using errcode=''55000'';
 end if;
 for r in select n.nspname,t.relname from pg_catalog.pg_class t join pg_catalog.pg_namespace n on n.oid=t.relnamespace where t.relkind in(''r'',''p'')and n.nspname in(''public'',''private'',''local_ordering'')and t.oid<>''public.menu_sections''::regclass loop
  execute pg_catalog.format(''select exists(select 1 from %I.%I x where pg_catalog.strpos(pg_catalog.to_jsonb(x)::text,$1)>0)'',r.nspname,r.relname)into referenced using p_id::text;
  if referenced then raise exception ''Category is referenced by retained data. Keep this category.'' using errcode=''55000'';end if;
 end loop;
end $$;
revoke all on function private.check_menu_section_removal(uuid) from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname=''earvins_local_order_server'') then
  execute ''revoke all on function private.check_menu_section_removal(uuid) from earvins_local_order_server'';
 end if;
end $optional_local_role$;
grant execute on function private.check_menu_section_removal(uuid)to authenticated;

create function private.guard_menu_section_removal()returns trigger
language plpgsql security invoker set search_path='''' as $$
begin
 perform private.lock_catalog_developer();
 if pg_catalog.current_setting(''earvins.remove_section_id'',true)is distinct from old.id::text or
    pg_catalog.current_setting(''earvins.remove_section_name'',true)is distinct from old.name or
    pg_catalog.current_setting(''earvins.remove_section_version'',true)is distinct from old.updated_at::text then
  raise exception ''Exact category confirmation required through removal RPC'' using errcode=''42501'';
 end if;
 perform private.check_menu_section_removal(old.id);
 return old;
end $$;
revoke all on function private.guard_menu_section_removal()from public,anon,authenticated,service_role;
create trigger guarded_menu_section_removal before delete on public.menu_sections for each row execute function private.guard_menu_section_removal();

-- Audit-only privileged INSERT. This trigger cannot delete or edit application
-- data, and no browser role can forge, update or erase the audit table.
create function private.record_menu_section_removal()returns trigger
language plpgsql security definer set search_path='''' as $$
begin
 perform private.lock_catalog_developer();
 insert into private.menu_section_removal_audit(section_id,actor_id,confirmed_name,deleted_row,reason)
 values(old.id,auth.uid(),old.name,to_jsonb(old),''Developer removed unused category after exact-name confirmation'');
 return old;
end $$;
revoke all on function private.record_menu_section_removal()from public,anon,authenticated,service_role;
create trigger record_menu_section_removal after delete on public.menu_sections for each row execute function private.record_menu_section_removal();

create function private.prevent_removed_section_id_reuse()returns trigger
language plpgsql security definer set search_path='''' as $$
begin
 if exists(select 1 from private.menu_section_removal_audit where section_id=new.id)then raise exception ''Removed category identifier cannot be reused'' using errcode=''55000'';end if;
 return new;
end $$;
revoke all on function private.prevent_removed_section_id_reuse()from public,anon,authenticated,service_role;
create trigger prevent_removed_section_id_reuse before insert on public.menu_sections for each row execute function private.prevent_removed_section_id_reuse();

-- Direct REST DELETE sees no eligible row; only the guarded, transaction-local
-- RPC context enables the Developer policy. BEFORE DELETE still enforces it.
grant delete on public.menu_sections to authenticated;
create policy menu_sections_guarded_delete on public.menu_sections for delete to authenticated
using((select private.is_developer())and id::text=pg_catalog.current_setting(''earvins.remove_section_id'',true));
create function public.remove_unused_menu_section(p_id uuid,p_expected_updated_at timestamptz,p_confirm_name text)returns jsonb
language plpgsql security invoker set search_path='''' as $$
declare target public.menu_sections;
begin
 perform private.lock_catalog_developer();
 perform pg_catalog.set_config(''lock_timeout'',''3s'',true);
 select * into target from public.menu_sections where id=p_id for update;
 if not found or p_expected_updated_at is null or target.updated_at<>p_expected_updated_at then raise exception ''Category changed. Refresh and review.'' using errcode=''40001'';end if;
 if p_confirm_name is null or p_confirm_name<>target.name then raise exception ''Type the exact category name'' using errcode=''22023'';end if;
 perform private.check_menu_section_removal(target.id);
 perform pg_catalog.set_config(''earvins.remove_section_id'',target.id::text,true);
 perform pg_catalog.set_config(''earvins.remove_section_name'',target.name,true);
 perform pg_catalog.set_config(''earvins.remove_section_version'',target.updated_at::text,true);
 delete from public.menu_sections where id=target.id;
 if not found then raise exception ''Category removal denied'' using errcode=''42501'';end if;
 perform pg_catalog.set_config(''earvins.remove_section_id'','''',true);
 perform pg_catalog.set_config(''earvins.remove_section_name'','''',true);
 perform pg_catalog.set_config(''earvins.remove_section_version'','''',true);
 return jsonb_build_object(''removed'',true,''id'',target.id);
end $$;
revoke all on function public.remove_unused_menu_section(uuid,timestamptz,text) from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname=''earvins_local_order_server'') then
  execute ''revoke all on function public.remove_unused_menu_section(uuid,timestamptz,text) from earvins_local_order_server'';
 end if;
end $optional_local_role$;
grant execute on function public.remove_unused_menu_section(uuid,timestamptz,text)to authenticated;
commit;
']);

-- supabase/migrations/20261020001200_developer_product_drafts.sql; SHA256 2dee35942b6b099b325619f858b6d1fc680bd60a5bafa1bfc171eff613ecafe1

-- Existing rows retain their prior read semantics; no product UPDATE/version change.
alter table public.products add column catalog_publication_state text not null default 'published'
 check(catalog_publication_state in('draft','published'));
alter table public.products alter column catalog_publication_state set default 'draft';
create function private.force_product_draft() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.catalog_publication_state:='draft';new.is_available:=false;
 elsif new.catalog_publication_state is distinct from old.catalog_publication_state then
  raise exception 'Publication requires separately authorized workflow' using errcode='42501';
 end if;return new;
end$$;
create trigger product_draft_guard before insert or update on public.products for each row execute function private.force_product_draft();
revoke all on function private.force_product_draft() from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;

-- No self-referencing RLS recursion or anonymous EXECUTE on staff helpers.
create function private.product_draft_access(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.products p where p.id=p_id
  and (p.catalog_publication_state='published' or private.is_developer()));
$$;
revoke all on function private.product_draft_access(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.product_draft_access(uuid) to anon,authenticated;
create policy product_draft_read_guard on public.products as restrictive for select to anon,authenticated using(private.product_draft_access(id));
create policy product_draft_edit_guard on public.products as restrictive for update to authenticated using(private.product_draft_access(id)) with check(private.product_draft_access(id));
do $$declare t text;begin
 foreach t in array array['product_sizes','product_sweetness_options','product_images'] loop
  execute format('create policy draft_read_guard on public.%I as restrictive for select to anon,authenticated using(private.product_draft_access(product_id))',t);
  execute format('create policy draft_insert_guard on public.%I as restrictive for insert to authenticated with check(private.product_draft_access(product_id))',t);
  execute format('create policy draft_update_guard on public.%I as restrictive for update to authenticated using(private.product_draft_access(product_id)) with check(private.product_draft_access(product_id))',t);
 end loop;
end$$;
create or replace function private.image_readable(p_name text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.product_images i join public.products p on p.id=i.product_id
 join public.categories c on c.id=p.category_id where i.storage_path=p_name
 and private.product_draft_access(p.id) and (private.is_staff() or (not p.is_archived and c.is_active)));
$$;
create or replace function private.image_writable(p_name text) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_staff() and exists(select 1 from public.product_images i where i.storage_path=p_name and private.product_draft_access(i.product_id));
$$;
create function private.reject_draft_order_item() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.products where id=new.product_id and catalog_publication_state='published') then
  raise exception 'Unpublished product cannot be ordered' using errcode='22023';end if;return new;
end$$;
create trigger unpublished_order_item before insert on public.order_items for each row execute function private.reject_draft_order_item();
revoke all on function private.reject_draft_order_item() from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;

create table private.product_creation_requests(
 actor_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,
 product_id uuid not null unique,
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 payload_sha256 text not null,
 size_ids uuid[] not null,
 sweetness_ids uuid[] not null,
 completed boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor_id,request_id)
);
create table private.product_creation_events(
 id uuid primary key default gen_random_uuid(),actor_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,product_id uuid not null,created_at timestamptz not null default clock_timestamp(),
 unique(actor_id,request_id)
);
alter table private.product_creation_requests enable row level security;
alter table private.product_creation_events enable row level security;
revoke all on private.product_creation_requests,private.product_creation_events from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create function private.guard_creation_receipt() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' or tg_table_name='product_creation_events' or old.completed
 or (to_jsonb(new)-'completed') is distinct from (to_jsonb(old)-'completed') or new.completed is distinct from true then
  raise exception 'Immutable creation receipt' using errcode='42501';end if;return new;
end$$;
create trigger immutable_creation_request before update or delete on private.product_creation_requests for each row execute function private.guard_creation_receipt();
create trigger immutable_creation_event before update or delete on private.product_creation_events for each row execute function private.guard_creation_receipt();
revoke all on function private.guard_creation_receipt() from public,anon,authenticated,service_role;

create function private.validate_product_draft(p jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare a jsonb;x jsonb;k text;begin
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>32768
 or (select count(*)from jsonb_object_keys(p))<>8
 or exists(select 1 from jsonb_object_keys(p)root_key where root_key not in('name','description','categoryId','sectionId','basePrice','sizes','sweetness','imageAlt'))
 or jsonb_typeof(p->'name')is distinct from 'string' or length(btrim(p->>'name'))not between 1 and 160
 or jsonb_typeof(p->'description')is distinct from 'string' or length(p->>'description')>2000
 or jsonb_typeof(p->'imageAlt')is distinct from 'string' or length(p->>'imageAlt')>200
 or jsonb_typeof(p->'categoryId')is distinct from 'string' or jsonb_typeof(p->'sectionId')is distinct from 'string'
 or jsonb_typeof(p->'basePrice')is distinct from 'number' then raise exception 'Invalid draft' using errcode='22023';end if;
 perform (p->>'categoryId')::uuid;perform (p->>'sectionId')::uuid;
 if (p->>'basePrice')::numeric not between 0 and 1000000 or round((p->>'basePrice')::numeric,2)<>(p->>'basePrice')::numeric then raise exception 'Invalid price' using errcode='22023';end if;
 foreach k in array array['sizes','sweetness'] loop
  a:=p->k;if jsonb_typeof(a)is distinct from 'array' or jsonb_array_length(a)>50 then raise exception 'Invalid options' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(a)v where jsonb_typeof(v)is distinct from 'object') then raise exception 'Invalid option' using errcode='22023';end if;
  if (select count(distinct lower(btrim(v->>'label')))from jsonb_array_elements(a)v)<>jsonb_array_length(a) then raise exception 'Duplicate option' using errcode='22023';end if;
  for x in select value from jsonb_array_elements(a) loop
   if (select count(*)from jsonb_object_keys(x))<>(case when k='sizes'then 3 else 2 end)
   or exists(select 1 from jsonb_object_keys(x)f where f not in('label','active','price'))
   or (k='sweetness'and x?'price') or jsonb_typeof(x->'label')is distinct from 'string'
   or length(btrim(x->>'label'))not between 1 and 80 or jsonb_typeof(x->'active')is distinct from 'boolean' then raise exception 'Invalid option fields' using errcode='22023';end if;
   if k='sizes' then
    if jsonb_typeof(x->'price')is distinct from 'number' then raise exception 'Invalid size price' using errcode='22023';end if;
    if (x->>'price')::numeric not between 0 and 1000000 or round((x->>'price')::numeric,2)<>(x->>'price')::numeric then raise exception 'Invalid size price' using errcode='22023';end if;
   end if;
  end loop;
 end loop;
end$$;

-- Narrow receipt mutation only. Cannot touch roles, publish, register or create products.
create function private.reserve_product_draft(p_request uuid,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.product_creation_requests;begin
 perform private.lock_catalog_developer();perform private.validate_product_draft(p_payload);
 if p_request is null then raise exception 'Request required' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_request::text,1200));
 select *into r from private.product_creation_requests where actor_id=auth.uid()and request_id=p_request for update;
 if found then
  if r.payload<>p_payload then raise exception 'Idempotency conflict' using errcode='40001';end if;
 else
  insert into private.product_creation_requests(actor_id,request_id,product_id,payload,payload_sha256,size_ids,sweetness_ids)
  values(auth.uid(),p_request,gen_random_uuid(),p_payload,encode(extensions.digest(p_payload::text,'sha256'),'hex'),
   array(select gen_random_uuid()from jsonb_array_elements(p_payload->'sizes')),
   array(select gen_random_uuid()from jsonb_array_elements(p_payload->'sweetness')))returning *into r;
 end if;
 return to_jsonb(r);
end$$;
create function private.complete_product_draft(p_request uuid) returns void language plpgsql security definer set search_path='' as $$
declare r private.product_creation_requests;p public.products;begin
 perform private.lock_catalog_developer();
 select *into r from private.product_creation_requests where actor_id=auth.uid()and request_id=p_request for update;
 if not found then raise exception 'Unknown request' using errcode='42501';end if;
 select *into p from public.products where id=r.product_id for update;
 if not found or p.catalog_publication_state<>'draft' or p.is_available or p.price_is_approved or p.is_archived
 or p.name<>btrim(r.payload->>'name')or p.description<>r.payload->>'description'
 or p.category_id<>(r.payload->>'categoryId')::uuid or p.menu_section_id is distinct from (r.payload->>'sectionId')::uuid
 or p.base_price<>(r.payload->>'basePrice')::numeric
 or (select count(*)from public.product_sizes where product_id=p.id)<>cardinality(r.size_ids)
 or (select count(*)from public.product_sweetness_options where product_id=p.id)<>cardinality(r.sweetness_ids)
 or exists(select 1 from jsonb_array_elements(r.payload->'sizes')with ordinality t(v,n)
   where not exists(select 1 from public.product_sizes s where s.product_id=p.id and s.id=r.size_ids[n::int]and s.label=btrim(v->>'label')and s.price=(v->>'price')::numeric and s.is_active=(v->>'active')::boolean and s.sort_order=n-1))
 or exists(select 1 from jsonb_array_elements(r.payload->'sweetness')with ordinality t(v,n)
   where not exists(select 1 from public.product_sweetness_options s where s.product_id=p.id and s.id=r.sweetness_ids[n::int]and s.label=btrim(v->>'label')and s.is_active=(v->>'active')::boolean and s.sort_order=n-1))
 or not exists(select 1 from public.product_images i where i.product_id=p.id and i.storage_path='products/'||p.id::text||'/main.webp' and i.alt_text=r.payload->>'imageAlt')then
  raise exception 'Incomplete draft' using errcode='40001';end if;
 if not r.completed then
  update private.product_creation_requests set completed=true where actor_id=r.actor_id and request_id=r.request_id;
  insert into private.product_creation_events(actor_id,request_id,product_id)values(r.actor_id,r.request_id,r.product_id);
 end if;
end$$;
create function public.read_product_creation_request(p_request_id uuid)returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.product_creation_requests;begin
 perform private.lock_catalog_developer();
 select *into r from private.product_creation_requests where actor_id=auth.uid()and request_id=p_request_id;
 if not found or not r.completed then raise exception 'Unknown creation request' using errcode='42501';end if;
 return jsonb_build_object('requestId',r.request_id,'productId',r.product_id,'state','draft','payload',r.payload);
end$$;
create function public.create_product_draft(p_request_id uuid,p_payload jsonb)returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;p uuid;sizes jsonb;sweets jsonb;begin
 perform private.lock_catalog_developer();perform private.validate_product_draft(p_payload);
 r:=private.reserve_product_draft(p_request_id,p_payload);p:=(r->>'product_id')::uuid;
 if (r->>'completed')::boolean then
  if not exists(select 1 from public.products where id=p and catalog_publication_state='draft')then raise exception 'Draft unavailable' using errcode='40001';end if;
  return public.read_product_creation_request(p_request_id);
 end if;
 perform 1 from public.categories where id=(p_payload->>'categoryId')::uuid and is_active for share;
 if not found then raise exception 'Invalid category' using errcode='22023';end if;
 perform private.lock_menu_section((p_payload->>'sectionId')::uuid);
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(p_payload->>'name'))||(p_payload->>'categoryId')||(p_payload->>'sectionId'),1201));
 if exists(select 1 from public.products where lower(btrim(name))=lower(btrim(p_payload->>'name'))and category_id=(p_payload->>'categoryId')::uuid and menu_section_id=(p_payload->>'sectionId')::uuid)then raise exception 'Product identity already exists' using errcode='23505';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r->'size_ids'->(n::int-1),'label',v->>'label','price',v->'price','is_active',v->'active')order by n),'[]')into sizes from jsonb_array_elements(p_payload->'sizes')with ordinality t(v,n);
 select coalesce(jsonb_agg(jsonb_build_object('id',r->'sweetness_ids'->(n::int-1),'label',v->>'label','is_active',v->'active')order by n),'[]')into sweets from jsonb_array_elements(p_payload->'sweetness')with ordinality t(v,n);
 perform public.create_catalog_product(jsonb_build_object('id',p,'slug','draft-'||p::text,'name',p_payload->>'name','description',p_payload->>'description','category_id',p_payload->>'categoryId','base_price',p_payload->'basePrice'),sizes,sweets,jsonb_build_object('alt_text',p_payload->>'imageAlt'));
 update public.products set menu_section_id=(p_payload->>'sectionId')::uuid where id=p;
 perform private.complete_product_draft(p_request_id);perform private.lock_catalog_developer();
 return public.read_product_creation_request(p_request_id);
end$$;
revoke all on function private.validate_product_draft(jsonb),private.reserve_product_draft(uuid,jsonb),private.complete_product_draft(uuid),public.read_product_creation_request(uuid),public.create_product_draft(uuid,jsonb)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.validate_product_draft(jsonb),private.reserve_product_draft(uuid,jsonb),private.complete_product_draft(uuid),public.read_product_creation_request(uuid),public.create_product_draft(uuid,jsonb)to authenticated;
comment on column public.products.catalog_publication_state is 'Drafts are Developer-only. No publication operation is installed by migration 012.';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261020001200','20261020001200_developer_product_drafts',array['-- Approved LOCAL application only. No publication operation or LOCAL manifest grants.
begin;
-- Existing rows retain their prior read semantics; no product UPDATE/version change.
alter table public.products add column catalog_publication_state text not null default ''published''
 check(catalog_publication_state in(''draft'',''published''));
alter table public.products alter column catalog_publication_state set default ''draft'';
create function private.force_product_draft() returns trigger language plpgsql set search_path='''' as $$
begin
 if tg_op=''INSERT'' then new.catalog_publication_state:=''draft'';new.is_available:=false;
 elsif new.catalog_publication_state is distinct from old.catalog_publication_state then
  raise exception ''Publication requires separately authorized workflow'' using errcode=''42501'';
 end if;return new;
end$$;
create trigger product_draft_guard before insert or update on public.products for each row execute function private.force_product_draft();
revoke all on function private.force_product_draft() from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;

-- No self-referencing RLS recursion or anonymous EXECUTE on staff helpers.
create function private.product_draft_access(p_id uuid) returns boolean language sql stable security definer set search_path='''' as $$
 select exists(select 1 from public.products p where p.id=p_id
  and (p.catalog_publication_state=''published'' or private.is_developer()));
$$;
revoke all on function private.product_draft_access(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.product_draft_access(uuid) to anon,authenticated;
create policy product_draft_read_guard on public.products as restrictive for select to anon,authenticated using(private.product_draft_access(id));
create policy product_draft_edit_guard on public.products as restrictive for update to authenticated using(private.product_draft_access(id)) with check(private.product_draft_access(id));
do $$declare t text;begin
 foreach t in array array[''product_sizes'',''product_sweetness_options'',''product_images''] loop
  execute format(''create policy draft_read_guard on public.%I as restrictive for select to anon,authenticated using(private.product_draft_access(product_id))'',t);
  execute format(''create policy draft_insert_guard on public.%I as restrictive for insert to authenticated with check(private.product_draft_access(product_id))'',t);
  execute format(''create policy draft_update_guard on public.%I as restrictive for update to authenticated using(private.product_draft_access(product_id)) with check(private.product_draft_access(product_id))'',t);
 end loop;
end$$;
create or replace function private.image_readable(p_name text) returns boolean language sql stable security definer set search_path='''' as $$
 select exists(select 1 from public.product_images i join public.products p on p.id=i.product_id
 join public.categories c on c.id=p.category_id where i.storage_path=p_name
 and private.product_draft_access(p.id) and (private.is_staff() or (not p.is_archived and c.is_active)));
$$;
create or replace function private.image_writable(p_name text) returns boolean language sql stable security definer set search_path='''' as $$
 select private.is_staff() and exists(select 1 from public.product_images i where i.storage_path=p_name and private.product_draft_access(i.product_id));
$$;
create function private.reject_draft_order_item() returns trigger language plpgsql security definer set search_path='''' as $$
begin
 if not exists(select 1 from public.products where id=new.product_id and catalog_publication_state=''published'') then
  raise exception ''Unpublished product cannot be ordered'' using errcode=''22023'';end if;return new;
end$$;
create trigger unpublished_order_item before insert on public.order_items for each row execute function private.reject_draft_order_item();
revoke all on function private.reject_draft_order_item() from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;

create table private.product_creation_requests(
 actor_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,
 product_id uuid not null unique,
 payload jsonb not null check(jsonb_typeof(payload)=''object''),
 payload_sha256 text not null,
 size_ids uuid[] not null,
 sweetness_ids uuid[] not null,
 completed boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor_id,request_id)
);
create table private.product_creation_events(
 id uuid primary key default gen_random_uuid(),actor_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,product_id uuid not null,created_at timestamptz not null default clock_timestamp(),
 unique(actor_id,request_id)
);
alter table private.product_creation_requests enable row level security;
alter table private.product_creation_events enable row level security;
revoke all on private.product_creation_requests,private.product_creation_events from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create function private.guard_creation_receipt() returns trigger language plpgsql set search_path='''' as $$
begin
 if tg_op=''DELETE'' or tg_table_name=''product_creation_events'' or old.completed
 or (to_jsonb(new)-''completed'') is distinct from (to_jsonb(old)-''completed'') or new.completed is distinct from true then
  raise exception ''Immutable creation receipt'' using errcode=''42501'';end if;return new;
end$$;
create trigger immutable_creation_request before update or delete on private.product_creation_requests for each row execute function private.guard_creation_receipt();
create trigger immutable_creation_event before update or delete on private.product_creation_events for each row execute function private.guard_creation_receipt();
revoke all on function private.guard_creation_receipt() from public,anon,authenticated,service_role;

create function private.validate_product_draft(p jsonb) returns void language plpgsql security invoker set search_path='''' as $$
declare a jsonb;x jsonb;k text;begin
 if p is null or jsonb_typeof(p)<>''object'' or octet_length(p::text)>32768
 or (select count(*)from jsonb_object_keys(p))<>8
 or exists(select 1 from jsonb_object_keys(p)root_key where root_key not in(''name'',''description'',''categoryId'',''sectionId'',''basePrice'',''sizes'',''sweetness'',''imageAlt''))
 or jsonb_typeof(p->''name'')is distinct from ''string'' or length(btrim(p->>''name''))not between 1 and 160
 or jsonb_typeof(p->''description'')is distinct from ''string'' or length(p->>''description'')>2000
 or jsonb_typeof(p->''imageAlt'')is distinct from ''string'' or length(p->>''imageAlt'')>200
 or jsonb_typeof(p->''categoryId'')is distinct from ''string'' or jsonb_typeof(p->''sectionId'')is distinct from ''string''
 or jsonb_typeof(p->''basePrice'')is distinct from ''number'' then raise exception ''Invalid draft'' using errcode=''22023'';end if;
 perform (p->>''categoryId'')::uuid;perform (p->>''sectionId'')::uuid;
 if (p->>''basePrice'')::numeric not between 0 and 1000000 or round((p->>''basePrice'')::numeric,2)<>(p->>''basePrice'')::numeric then raise exception ''Invalid price'' using errcode=''22023'';end if;
 foreach k in array array[''sizes'',''sweetness''] loop
  a:=p->k;if jsonb_typeof(a)is distinct from ''array'' or jsonb_array_length(a)>50 then raise exception ''Invalid options'' using errcode=''22023'';end if;
  if exists(select 1 from jsonb_array_elements(a)v where jsonb_typeof(v)is distinct from ''object'') then raise exception ''Invalid option'' using errcode=''22023'';end if;
  if (select count(distinct lower(btrim(v->>''label'')))from jsonb_array_elements(a)v)<>jsonb_array_length(a) then raise exception ''Duplicate option'' using errcode=''22023'';end if;
  for x in select value from jsonb_array_elements(a) loop
   if (select count(*)from jsonb_object_keys(x))<>(case when k=''sizes''then 3 else 2 end)
   or exists(select 1 from jsonb_object_keys(x)f where f not in(''label'',''active'',''price''))
   or (k=''sweetness''and x?''price'') or jsonb_typeof(x->''label'')is distinct from ''string''
   or length(btrim(x->>''label''))not between 1 and 80 or jsonb_typeof(x->''active'')is distinct from ''boolean'' then raise exception ''Invalid option fields'' using errcode=''22023'';end if;
   if k=''sizes'' then
    if jsonb_typeof(x->''price'')is distinct from ''number'' then raise exception ''Invalid size price'' using errcode=''22023'';end if;
    if (x->>''price'')::numeric not between 0 and 1000000 or round((x->>''price'')::numeric,2)<>(x->>''price'')::numeric then raise exception ''Invalid size price'' using errcode=''22023'';end if;
   end if;
  end loop;
 end loop;
end$$;

-- Narrow receipt mutation only. Cannot touch roles, publish, register or create products.
create function private.reserve_product_draft(p_request uuid,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='''' as $$
declare r private.product_creation_requests;begin
 perform private.lock_catalog_developer();perform private.validate_product_draft(p_payload);
 if p_request is null then raise exception ''Request required'' using errcode=''22023'';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_request::text,1200));
 select *into r from private.product_creation_requests where actor_id=auth.uid()and request_id=p_request for update;
 if found then
  if r.payload<>p_payload then raise exception ''Idempotency conflict'' using errcode=''40001'';end if;
 else
  insert into private.product_creation_requests(actor_id,request_id,product_id,payload,payload_sha256,size_ids,sweetness_ids)
  values(auth.uid(),p_request,gen_random_uuid(),p_payload,encode(extensions.digest(p_payload::text,''sha256''),''hex''),
   array(select gen_random_uuid()from jsonb_array_elements(p_payload->''sizes'')),
   array(select gen_random_uuid()from jsonb_array_elements(p_payload->''sweetness'')))returning *into r;
 end if;
 return to_jsonb(r);
end$$;
create function private.complete_product_draft(p_request uuid) returns void language plpgsql security definer set search_path='''' as $$
declare r private.product_creation_requests;p public.products;begin
 perform private.lock_catalog_developer();
 select *into r from private.product_creation_requests where actor_id=auth.uid()and request_id=p_request for update;
 if not found then raise exception ''Unknown request'' using errcode=''42501'';end if;
 select *into p from public.products where id=r.product_id for update;
 if not found or p.catalog_publication_state<>''draft'' or p.is_available or p.price_is_approved or p.is_archived
 or p.name<>btrim(r.payload->>''name'')or p.description<>r.payload->>''description''
 or p.category_id<>(r.payload->>''categoryId'')::uuid or p.menu_section_id is distinct from (r.payload->>''sectionId'')::uuid
 or p.base_price<>(r.payload->>''basePrice'')::numeric
 or (select count(*)from public.product_sizes where product_id=p.id)<>cardinality(r.size_ids)
 or (select count(*)from public.product_sweetness_options where product_id=p.id)<>cardinality(r.sweetness_ids)
 or exists(select 1 from jsonb_array_elements(r.payload->''sizes'')with ordinality t(v,n)
   where not exists(select 1 from public.product_sizes s where s.product_id=p.id and s.id=r.size_ids[n::int]and s.label=btrim(v->>''label'')and s.price=(v->>''price'')::numeric and s.is_active=(v->>''active'')::boolean and s.sort_order=n-1))
 or exists(select 1 from jsonb_array_elements(r.payload->''sweetness'')with ordinality t(v,n)
   where not exists(select 1 from public.product_sweetness_options s where s.product_id=p.id and s.id=r.sweetness_ids[n::int]and s.label=btrim(v->>''label'')and s.is_active=(v->>''active'')::boolean and s.sort_order=n-1))
 or not exists(select 1 from public.product_images i where i.product_id=p.id and i.storage_path=''products/''||p.id::text||''/main.webp'' and i.alt_text=r.payload->>''imageAlt'')then
  raise exception ''Incomplete draft'' using errcode=''40001'';end if;
 if not r.completed then
  update private.product_creation_requests set completed=true where actor_id=r.actor_id and request_id=r.request_id;
  insert into private.product_creation_events(actor_id,request_id,product_id)values(r.actor_id,r.request_id,r.product_id);
 end if;
end$$;
create function public.read_product_creation_request(p_request_id uuid)returns jsonb language plpgsql security definer set search_path='''' as $$
declare r private.product_creation_requests;begin
 perform private.lock_catalog_developer();
 select *into r from private.product_creation_requests where actor_id=auth.uid()and request_id=p_request_id;
 if not found or not r.completed then raise exception ''Unknown creation request'' using errcode=''42501'';end if;
 return jsonb_build_object(''requestId'',r.request_id,''productId'',r.product_id,''state'',''draft'',''payload'',r.payload);
end$$;
create function public.create_product_draft(p_request_id uuid,p_payload jsonb)returns jsonb language plpgsql security invoker set search_path='''' as $$
declare r jsonb;p uuid;sizes jsonb;sweets jsonb;begin
 perform private.lock_catalog_developer();perform private.validate_product_draft(p_payload);
 r:=private.reserve_product_draft(p_request_id,p_payload);p:=(r->>''product_id'')::uuid;
 if (r->>''completed'')::boolean then
  if not exists(select 1 from public.products where id=p and catalog_publication_state=''draft'')then raise exception ''Draft unavailable'' using errcode=''40001'';end if;
  return public.read_product_creation_request(p_request_id);
 end if;
 perform 1 from public.categories where id=(p_payload->>''categoryId'')::uuid and is_active for share;
 if not found then raise exception ''Invalid category'' using errcode=''22023'';end if;
 perform private.lock_menu_section((p_payload->>''sectionId'')::uuid);
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(p_payload->>''name''))||(p_payload->>''categoryId'')||(p_payload->>''sectionId''),1201));
 if exists(select 1 from public.products where lower(btrim(name))=lower(btrim(p_payload->>''name''))and category_id=(p_payload->>''categoryId'')::uuid and menu_section_id=(p_payload->>''sectionId'')::uuid)then raise exception ''Product identity already exists'' using errcode=''23505'';end if;
 select coalesce(jsonb_agg(jsonb_build_object(''id'',r->''size_ids''->(n::int-1),''label'',v->>''label'',''price'',v->''price'',''is_active'',v->''active'')order by n),''[]'')into sizes from jsonb_array_elements(p_payload->''sizes'')with ordinality t(v,n);
 select coalesce(jsonb_agg(jsonb_build_object(''id'',r->''sweetness_ids''->(n::int-1),''label'',v->>''label'',''is_active'',v->''active'')order by n),''[]'')into sweets from jsonb_array_elements(p_payload->''sweetness'')with ordinality t(v,n);
 perform public.create_catalog_product(jsonb_build_object(''id'',p,''slug'',''draft-''||p::text,''name'',p_payload->>''name'',''description'',p_payload->>''description'',''category_id'',p_payload->>''categoryId'',''base_price'',p_payload->''basePrice''),sizes,sweets,jsonb_build_object(''alt_text'',p_payload->>''imageAlt''));
 update public.products set menu_section_id=(p_payload->>''sectionId'')::uuid where id=p;
 perform private.complete_product_draft(p_request_id);perform private.lock_catalog_developer();
 return public.read_product_creation_request(p_request_id);
end$$;
revoke all on function private.validate_product_draft(jsonb),private.reserve_product_draft(uuid,jsonb),private.complete_product_draft(uuid),public.read_product_creation_request(uuid),public.create_product_draft(uuid,jsonb)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.validate_product_draft(jsonb),private.reserve_product_draft(uuid,jsonb),private.complete_product_draft(uuid),public.read_product_creation_request(uuid),public.create_product_draft(uuid,jsonb)to authenticated;
comment on column public.products.catalog_publication_state is ''Drafts are Developer-only. No publication operation is installed by migration 012.'';
commit;
']);

-- supabase/migrations/20261020001300_customer_catalog_visibility.sql; SHA256 533c972122ca119f7f4ac646c9cad3f6908cf6f1c262d07b39dcfe4448d5fbdc

create table private.product_identity_holds(
 product_id uuid primary key references public.products(id) on delete restrict,
 reason text not null check(length(btrim(reason))between 1 and 500),
 created_at timestamptz not null default clock_timestamp()
);
alter table private.product_identity_holds enable row level security;
revoke all on private.product_identity_holds from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create function private.lock_identity_hold_product()returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE'and new.product_id is distinct from old.product_id then
 raise exception 'Hold identity is immutable'using errcode='42501';end if;
 perform 1 from public.products where id=case when tg_op='DELETE'then old.product_id else new.product_id end for update;
 if tg_op='DELETE'then return old;else return new;end if;
end$$;
revoke all on function private.lock_identity_hold_product()from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create trigger identity_hold_product_lock before insert or update or delete
 on private.product_identity_holds for each row execute function private.lock_identity_hold_product();
-- No application hold writer or release operation. Exact LOCAL identities are
-- registered separately by the operator only after approval.
create function private.customer_product_visible(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.products p join public.categories c on c.id=p.category_id
 where p.id=p_id and p.catalog_publication_state='published' and not p.is_archived and c.is_active
 and not exists(select 1 from private.product_identity_holds h where h.product_id=p.id));
$$;
revoke all on function private.customer_product_visible(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create function private.product_catalog_access(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.customer_product_visible(p_id) or
 (private.is_staff() and private.product_draft_access(p_id));
$$;
revoke all on function private.product_catalog_access(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.product_catalog_access(uuid) to anon,authenticated;
create policy customer_visibility_guard on public.products as restrictive
 for select to anon,authenticated using(private.product_catalog_access(id));
do $$declare t text;begin
 foreach t in array array['product_sizes','product_sweetness_options','product_images'] loop
 execute format('create policy customer_visibility_guard on public.%I as restrictive for select to anon,authenticated using(private.product_catalog_access(product_id))',t);
 end loop;
end$$;
create or replace function private.image_readable(p_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.product_images i where i.storage_path=p_name
 and private.product_catalog_access(i.product_id));
$$;
-- Future item insertion only. Historical snapshots are never changed.
create or replace function private.reject_draft_order_item() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not private.customer_product_visible(new.product_id) or not exists(
 select 1 from public.products where id=new.product_id and is_available)then
 raise exception 'Product cannot be ordered'using errcode='22023';end if;
 return new;
end$$;

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261020001300','20261020001300_customer_catalog_visibility',array['-- Approved Phase 5R; LOCAL application verified before use.
begin;
create table private.product_identity_holds(
 product_id uuid primary key references public.products(id) on delete restrict,
 reason text not null check(length(btrim(reason))between 1 and 500),
 created_at timestamptz not null default clock_timestamp()
);
alter table private.product_identity_holds enable row level security;
revoke all on private.product_identity_holds from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create function private.lock_identity_hold_product()returns trigger
language plpgsql security definer set search_path='''' as $$
begin
 if tg_op=''UPDATE''and new.product_id is distinct from old.product_id then
 raise exception ''Hold identity is immutable''using errcode=''42501'';end if;
 perform 1 from public.products where id=case when tg_op=''DELETE''then old.product_id else new.product_id end for update;
 if tg_op=''DELETE''then return old;else return new;end if;
end$$;
revoke all on function private.lock_identity_hold_product()from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create trigger identity_hold_product_lock before insert or update or delete
 on private.product_identity_holds for each row execute function private.lock_identity_hold_product();
-- No application hold writer or release operation. Exact LOCAL identities are
-- registered separately by the operator only after approval.
create function private.customer_product_visible(p_id uuid) returns boolean
language sql stable security definer set search_path='''' as $$
 select exists(select 1 from public.products p join public.categories c on c.id=p.category_id
 where p.id=p_id and p.catalog_publication_state=''published'' and not p.is_archived and c.is_active
 and not exists(select 1 from private.product_identity_holds h where h.product_id=p.id));
$$;
revoke all on function private.customer_product_visible(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create function private.product_catalog_access(p_id uuid) returns boolean
language sql stable security definer set search_path='''' as $$
 select private.customer_product_visible(p_id) or
 (private.is_staff() and private.product_draft_access(p_id));
$$;
revoke all on function private.product_catalog_access(uuid) from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.product_catalog_access(uuid) to anon,authenticated;
create policy customer_visibility_guard on public.products as restrictive
 for select to anon,authenticated using(private.product_catalog_access(id));
do $$declare t text;begin
 foreach t in array array[''product_sizes'',''product_sweetness_options'',''product_images''] loop
 execute format(''create policy customer_visibility_guard on public.%I as restrictive for select to anon,authenticated using(private.product_catalog_access(product_id))'',t);
 end loop;
end$$;
create or replace function private.image_readable(p_name text) returns boolean
language sql stable security definer set search_path='''' as $$
 select exists(select 1 from public.product_images i where i.storage_path=p_name
 and private.product_catalog_access(i.product_id));
$$;
-- Future item insertion only. Historical snapshots are never changed.
create or replace function private.reject_draft_order_item() returns trigger
language plpgsql security definer set search_path='''' as $$
begin
 if not private.customer_product_visible(new.product_id) or not exists(
 select 1 from public.products where id=new.product_id and is_available)then
 raise exception ''Product cannot be ordered''using errcode=''22023'';end if;
 return new;
end$$;
commit;
']);

do $verify$ begin
 if (select count(*)from supabase_migrations.schema_migrations)<>13 then raise exception 'History mismatch';end if;
 if (select count(*)from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p'))<>21 then raise exception 'Table inventory mismatch';end if;
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')and not c.relrowsecurity)then raise exception 'RLS missing';end if;
 if exists(select 1 from public.products)or exists(select 1 from public.orders)or exists(select 1 from public.cafe_tables)or exists(select 1 from public.user_roles)then raise exception 'Unexpected application data';end if;
 if pg_catalog.to_regprocedure('private.read_customer_catalog(uuid,uuid)') is not null or pg_catalog.to_regprocedure('public.publish_product(uuid,timestamp with time zone,bigint,text)') is not null then raise exception 'Approval B capability present';end if;
 if (select count(*)from storage.buckets where id='earvins-product-images'and not public and file_size_limit=1048576 and allowed_mime_types=array['image/webp'])<>1 then raise exception 'Unsafe/missing image bucket';end if;
end $verify$;
commit;
