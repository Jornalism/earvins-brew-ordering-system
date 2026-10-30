-- LOCAL OVERLAY ONLY. Not a production migration. Installer verifies local Docker.
create role earvins_local_order_server nologin noinherit nobypassrls;
create schema local_ordering;
revoke all on schema local_ordering from public,anon,authenticated,service_role,earvins_guest_server;
create table local_ordering.products(product_id uuid primary key references public.products(id),manifest_sha256 text not null check(length(manifest_sha256)=64));
alter table local_ordering.products enable row level security;
revoke all on local_ordering.products from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;
alter table public.orders add column is_local_test boolean not null default false;
create function private.local_order_capability() returns boolean language sql stable security definer set search_path='' as $$
 select session_user='earvins_local_order_login' and pg_has_role(session_user,'earvins_local_order_server','MEMBER')
 and exists(select 1 from pg_catalog.pg_roles where rolname=session_user and rolcanlogin and not rolsuper and not rolbypassrls and not rolcreatedb and not rolcreaterole and not rolreplication);
$$;
create function private.local_order_marker() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.is_local_test is distinct from old.is_local_test then raise exception 'Immutable order channel' using errcode='42501';end if;
 if tg_op='INSERT' and new.is_local_test and not private.local_order_capability() then raise exception 'Local capability required' using errcode='42501';end if;
 return new;
end $$;
create trigger immutable_local_order_channel before insert or update on public.orders for each row execute function private.local_order_marker();
-- Protect idempotent retries in BOTH directions. Retain the original workflow
-- implementation privately; only its unchanged-name production wrapper is callable.
alter function private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean) rename to production_place_order_core;
revoke all on function private.production_place_order_core(bytea,uuid,uuid,jsonb,bytea,boolean) from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;
create function private.place_order(p_token_hash bytea,p_qr_identifier uuid,p_idempotency_key uuid,p_items jsonb,p_ip_hash bytea,p_challenge_verified boolean default false) returns public.orders
language plpgsql security definer set search_path='' as $$
declare guest uuid;
begin
 guest:=private.require_guest(p_token_hash);
 if exists(select 1 from public.orders where guest_session_id=guest and idempotency_key=p_idempotency_key and is_local_test) then raise exception 'Idempotency conflict' using errcode='22023';end if;
 return private.production_place_order_core(p_token_hash,p_qr_identifier,p_idempotency_key,p_items,p_ip_hash,p_challenge_verified);
end $$;
revoke all on function private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean) from public,anon,authenticated,service_role,earvins_local_order_server;
grant execute on function private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean) to earvins_guest_server;
-- Local extension only. Production rows retain exactly the approval predicate
-- from 006; no GUC, browser field or price amount can enable this exception.
create function private.local_order_item_price() returns trigger
language plpgsql security definer set search_path='' as $$
declare approved boolean;
begin
 select p.price_is_approved and not p.price_is_test_placeholder into approved from public.products p where p.id=new.product_id for share;
 if approved is true then return new;end if;
 if private.local_order_capability() and exists(select 1 from public.orders o where o.id=new.order_id and o.is_local_test)
   and exists(select 1 from local_ordering.products a join public.products p on p.id=a.product_id where p.id=new.product_id and p.catalog_review->>'manifestSha256'=a.manifest_sha256)
 then return new;end if;
 raise exception 'Product prices require owner approval' using errcode='22023';
end $$;
drop trigger approved_order_item_price on public.order_items;
create trigger approved_order_item_price before insert on public.order_items for each row execute function private.local_order_item_price();
create function private.local_catalog() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.local_order_capability() then raise exception 'Local capability required' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',regexp_replace(p.name,' — (photo P[0-9]+ [(]presentation review[)]|identity review|name review)$',''),'category',c.name,'description',p.description,'price',p.base_price,'image','/api/catalog-image/'||p.id::text,'soldOut',not p.is_available,
 'sizes',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'price',s.price) order by s.sort_order,s.id) from public.product_sizes s where s.product_id=p.id and s.is_active),'[]'::jsonb),
 'sweetnessOptions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label) order by s.sort_order,s.id) from public.product_sweetness_options s where s.product_id=p.id and s.is_active),'[]'::jsonb)) order by c.sort_order,p.name),'[]'::jsonb)
 from public.products p join local_ordering.products a on a.product_id=p.id join public.categories c on c.id=p.category_id
 where not p.is_archived and c.is_active and a.manifest_sha256=p.catalog_review->>'manifestSha256');
end $$;
create function private.local_resolve_table(p_qr uuid) returns integer language plpgsql stable security definer set search_path='' as $$
declare n integer;
begin
 if not private.local_order_capability() then raise exception 'Local capability required' using errcode='42501';end if;
 select table_number into n from public.cafe_tables where qr_identifier=p_qr and is_active;
 if n is null then raise exception 'Invalid or inactive table' using errcode='22023';end if;return n;
end $$;
revoke all on function private.local_order_capability(),private.local_order_marker(),private.local_order_item_price(),private.local_catalog(),private.local_resolve_table(uuid)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;
grant usage on schema private,public to earvins_local_order_server;
grant execute on function private.create_guest_session(bytea,bytea,boolean),private.read_guest_order(bytea,uuid),private.local_catalog(),private.local_resolve_table(uuid) to earvins_local_order_server;
