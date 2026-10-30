-- Authorized for LOCAL testing only. Apply hosted only after separate approval.
begin;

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
commit;
