-- Apply to disposable LOCAL Supabase only until separately approved for hosted use.
begin;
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
commit;
