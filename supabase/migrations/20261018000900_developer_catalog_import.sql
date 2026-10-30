-- Production-compatible schema change, authorized for LOCAL application only.
-- No local-order capability, credentials, table grants or RLS changes.
begin;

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
commit;
