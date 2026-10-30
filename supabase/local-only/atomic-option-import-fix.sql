-- LOCAL-only correction. No grants, roles, policies or hosted migrations.
-- Apply through the explicit guarded installer, never application startup.
begin;
do $$begin
 if to_regclass('local_ordering.catalog_import_plans')is null or
    to_regprocedure('public.apply_local_catalog_import(text)')is null then
  raise exception 'Installed LOCAL import overlay required';end if;
end $$;
create or replace function public.apply_local_catalog_import(p_sha256 text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare bundle jsonb; plan jsonb; entry jsonb; target jsonb; p public.products;
 all_ids uuid[]; observed jsonb; kind text; options jsonb; opt jsonb; option_id uuid;
 parent_id uuid; idx integer;
begin
 perform private.lock_catalog_developer();
 perform pg_advisory_xact_lock(1899251,9);
 bundle:=private.get_local_catalog_import_plan(p_sha256);
 if (bundle->>'applied')::boolean then return jsonb_build_object('applied',false,'idempotent',true);end if;
 plan:=bundle->'plan';
 select array_agg((e->'target'->>'id')::uuid)into all_ids from jsonb_array_elements(plan->'entries')e;
 perform 1 from public.products where id=any(all_ids)order by id for update;
 -- Validate the ENTIRE batch, including every pinned option, before writes.
 for entry in select value from jsonb_array_elements(plan->'entries')loop
  target:=entry->'target';
  if entry->>'action' not in('create','update','archive','hold')or entry->>'action' is null then raise exception 'Invalid action' using errcode='22023';end if;
  if jsonb_typeof(target) is distinct from 'object' or (select count(*)from jsonb_object_keys(target))<>6 or
     exists(select 1 from jsonb_object_keys(target)k where k not in('id','slug','details','sizes','sweetness','image'))then raise exception 'Invalid target fields' using errcode='22023';end if;
  if jsonb_typeof(target->'details')is distinct from 'object' or
     (select count(*)from jsonb_object_keys(target->'details'))<>6 or
     exists(select 1 from jsonb_object_keys(target->'details')k where k not in('name','description','category_id','base_price','is_available','is_archived')) or
     jsonb_typeof(target->'details'->'name')is distinct from 'string' or length(btrim(target->'details'->>'name'))not between 1 and 160 or
     jsonb_typeof(target->'details'->'description')is distinct from 'string' or length(target->'details'->>'description')>2000 or
     jsonb_typeof(target->'details'->'base_price')is distinct from 'number' or
     jsonb_typeof(target->'details'->'is_available')is distinct from 'boolean' or
     jsonb_typeof(target->'details'->'is_archived')is distinct from 'boolean' then raise exception 'Invalid product details' using errcode='22023';end if;
  if (target->'details'->>'base_price')::numeric not between 0 and 1000000 or
     round((target->'details'->>'base_price')::numeric,2)<>(target->'details'->>'base_price')::numeric then raise exception 'Invalid product price' using errcode='22023';end if;
  if not exists(select 1 from public.categories where id=(target->'details'->>'category_id')::uuid)then raise exception 'Invalid category' using errcode='22023';end if;
  select * into p from public.products where id=(target->>'id')::uuid;
  if entry->>'action'='create' then
   if found or exists(select 1 from public.products where slug=target->>'slug')then raise exception 'Conflicting new identity' using errcode='23505';end if;
  else
   if not found or p.updated_at is distinct from (entry->>'expected_updated_at')::timestamptz or p.price_is_approved then raise exception 'Stale or approved product conflict' using errcode='40001';end if;
   observed:=jsonb_build_object('id',p.id,'slug',p.slug,'details',jsonb_build_object('name',p.name,'description',p.description,'category_id',p.category_id,'base_price',p.base_price,'is_available',p.is_available,'is_archived',p.is_archived),
    'sizes',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'price',s.price,'is_active',s.is_active)order by s.sort_order,s.id),'[]')from public.product_sizes s where s.product_id=p.id),
    'sweetness',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'is_active',s.is_active)order by s.sort_order,s.id),'[]')from public.product_sweetness_options s where s.product_id=p.id),
    'image',(select jsonb_build_object('storage_path',i.storage_path,'alt_text',i.alt_text)from public.product_images i where i.product_id=p.id));
   if entry->'before' is null or observed<>entry->'before' or p.slug is distinct from target->>'slug' then raise exception 'Preimage conflict' using errcode='40001';end if;
  end if;
  foreach kind in array array['sizes','sweetness']loop
   options:=target->kind;
   if jsonb_typeof(options)is distinct from 'array' or jsonb_array_length(options)>50 then raise exception 'Invalid options' using errcode='22023';end if;
   if exists(select 1 from jsonb_array_elements(options)o where jsonb_typeof(o)is distinct from 'object')then raise exception 'Invalid option object' using errcode='22023';end if;
   if (select count(distinct lower(btrim(o->>'label')))from jsonb_array_elements(options)o)<>jsonb_array_length(options)or
      (select count(distinct (o->>'id')::uuid)from jsonb_array_elements(options)o)<>jsonb_array_length(options)then raise exception 'Duplicate/missing option identifiers or labels' using errcode='22023';end if;
   for opt in select value from jsonb_array_elements(options)loop
    if (select count(*)from jsonb_object_keys(opt))<>(case when kind='sizes'then 4 else 3 end)or
       exists(select 1 from jsonb_object_keys(opt)k where k not in('id','label','price','is_active'))or
       (kind='sweetness'and opt?'price')or jsonb_typeof(opt->'id')is distinct from 'string' or
       jsonb_typeof(opt->'label')is distinct from 'string' or length(btrim(opt->>'label'))not between 1 and 80 or
       jsonb_typeof(opt->'is_active')is distinct from 'boolean' then raise exception 'Invalid option fields' using errcode='22023';end if;
    option_id:=(opt->>'id')::uuid;parent_id:=null;
    if kind='sizes'then
     if jsonb_typeof(opt->'price')is distinct from 'number' then raise exception 'Invalid option price' using errcode='22023';end if;
     if (opt->>'price')::numeric not between 0 and 1000000 or round((opt->>'price')::numeric,2)<>(opt->>'price')::numeric then raise exception 'Invalid option price' using errcode='22023';end if;
     select product_id into parent_id from public.product_sizes where id=option_id;
    else select product_id into parent_id from public.product_sweetness_options where id=option_id;
    end if;
    if parent_id is not null and parent_id<>(target->>'id')::uuid then raise exception 'Option belongs to another product' using errcode='40001';end if;
   end loop;
  end loop;
 end loop;
 -- Prevent a pinned option being claimed by two products in the same batch.
 foreach kind in array array['sizes','sweetness']loop
  if exists(select (o->>'id')::uuid from jsonb_array_elements(plan->'entries')e cross join lateral jsonb_array_elements(e->'target'->kind)o group by (o->>'id')::uuid having count(*)>1)then
   raise exception 'Option reused across batch' using errcode='22023';end if;
 end loop;
 for entry in select value from jsonb_array_elements(plan->'entries')order by value->'target'->>'id' loop
  target:=entry->'target';
  if entry->>'action'='create' then
   perform public.create_catalog_product(jsonb_build_object('id',target->'id','slug',target->'slug','category_id',target->'details'->'category_id','name',target->'details'->'name','description',target->'details'->'description','base_price',target->'details'->'base_price'),target->'sizes',target->'sweetness',jsonb_build_object('alt_text',target->'image'->'alt_text'));
  else
   -- Existing INSERT grants/RLS only. No upsert, no relabeling historical IDs.
   idx:=0;
   for opt in select value from jsonb_array_elements(target->'sizes')loop
    if not exists(select 1 from public.product_sizes where id=(opt->>'id')::uuid)then
     insert into public.product_sizes(id,product_id,label,price,is_active,sort_order)values((opt->>'id')::uuid,(target->>'id')::uuid,btrim(opt->>'label'),(opt->>'price')::numeric,(opt->>'is_active')::boolean,idx);
    end if;idx:=idx+1;
   end loop;
   idx:=0;
   for opt in select value from jsonb_array_elements(target->'sweetness')loop
    if not exists(select 1 from public.product_sweetness_options where id=(opt->>'id')::uuid)then
     insert into public.product_sweetness_options(id,product_id,label,is_active,sort_order)values((opt->>'id')::uuid,(target->>'id')::uuid,btrim(opt->>'label'),(opt->>'is_active')::boolean,idx);
    end if;idx:=idx+1;
   end loop;
  end if;
  -- Option triggers have updated the parent; use its NEW version in 008.
  select * into p from public.products where id=(target->>'id')::uuid;
  perform public.save_existing_product(p.id,p.updated_at,target->'details',target->'sizes',target->'sweetness',false,null,null);
  update public.product_images set alt_text=target->'image'->>'alt_text'where product_id=p.id;
 end loop;
 perform private.finalize_local_catalog_import(p_sha256);
 return jsonb_build_object('applied',true,'idempotent',false);
end $$;
commit;
