-- Authorized LOCAL application only; hosted execution needs separate approval.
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
commit;
