-- PROPOSAL ONLY. Separate LOCAL approval required. Outside migrations/.
begin;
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
commit;
