-- Approved LOCAL application only. No publication operation or LOCAL manifest grants.
begin;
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
commit;
