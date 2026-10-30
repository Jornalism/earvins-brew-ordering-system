-- LOCAL OVERLAY ONLY. Apply solely through the guarded local installer.
-- Never include in hosted migrations or automatic application startup.
begin;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='earvins_local_order_login') or
    to_regclass('local_ordering.products') is null then
  raise exception 'Explicit LOCAL ordering overlay required';end if;
end $$;
create table local_ordering.catalog_import_plans(
 sha256 text primary key check(sha256=encode(extensions.digest(plan::text,'sha256'),'hex')),
 plan jsonb not null check(jsonb_typeof(plan)='object'),
 created_at timestamptz not null default clock_timestamp()
);
create table local_ordering.catalog_import_runs(
 sha256 text primary key references local_ordering.catalog_import_plans(sha256),
 actor_id uuid not null references auth.users(id),
 completed_at timestamptz not null default clock_timestamp(),
 registered_ids uuid[] not null,
 retained_ids uuid[] not null,
 final_state jsonb not null
);
alter table local_ordering.catalog_import_plans enable row level security;
alter table local_ordering.catalog_import_runs enable row level security;
revoke all on local_ordering.catalog_import_plans,local_ordering.catalog_import_runs
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance,earvins_local_order_server;
-- A staged plan cannot be rewritten after a developer has reviewed its hash.
create function private.reject_local_import_mutation() returns trigger
language plpgsql set search_path='' as $$
begin raise exception 'Immutable import record' using errcode='42501';end $$;
create trigger immutable_import_plan before update or delete on local_ordering.catalog_import_plans
for each row execute function private.reject_local_import_mutation();
create trigger immutable_import_receipt before update or delete on local_ordering.catalog_import_runs
for each row execute function private.reject_local_import_mutation();

-- Internal canonical snapshot. Never granted to API users or application logins.
create function private.local_import_state(p_ids uuid[],p_audit boolean default false) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,
  'details',jsonb_build_object('name',p.name,'description',p.description,'category_id',p.category_id,
   'base_price',p.base_price,'is_available',p.is_available,'is_archived',p.is_archived),
  'sizes',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'price',s.price,'is_active',s.is_active)order by s.sort_order,s.id)from public.product_sizes s where s.product_id=p.id),'[]'),
  'sweetness',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'is_active',s.is_active)order by s.sort_order,s.id)from public.product_sweetness_options s where s.product_id=p.id),'[]'),
  'image',(select jsonb_build_object('storage_path',i.storage_path,'alt_text',i.alt_text)from public.product_images i where i.product_id=p.id))
  ||case when p_audit then jsonb_build_object('audit',to_jsonb(p),'imageAudit',(select to_jsonb(i)from public.product_images i where i.product_id=p.id))else '{}'::jsonb end order by p.id),'[]')
 from public.products p where p.id=any(p_ids);
$$;

create function private.get_local_catalog_import_plan(p_sha256 text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v jsonb; receipt local_ordering.catalog_import_runs; ids uuid[];
begin
 perform private.lock_catalog_developer();
 if p_sha256 is null or p_sha256!~'^[a-f0-9]{64}$' then raise exception 'Invalid plan' using errcode='22023';end if;
 select plan into v from local_ordering.catalog_import_plans where sha256=p_sha256 for share;
 if not found then raise exception 'Reviewed plan unavailable' using errcode='42501';end if;
 if v->>'version' is distinct from '1' or jsonb_typeof(v->'entries') is distinct from 'array' or
    jsonb_array_length(v->'entries') not between 1 and 200 or
    (select count(*)from jsonb_object_keys(v))<>2 then raise exception 'Invalid plan format' using errcode='22023';end if;
 select array_agg((x->'target'->>'id')::uuid order by x->'target'->>'id') into ids from jsonb_array_elements(v->'entries')x;
 if (select count(distinct u)from unnest(ids)u)<>cardinality(ids) or array_position(ids,null) is not null then
  raise exception 'Duplicate target identifiers' using errcode='22023';end if;
 select * into receipt from local_ordering.catalog_import_runs where sha256=p_sha256;
 if found then
  if receipt.final_state<>private.local_import_state(ids,true) then raise exception 'Applied import changed; review again' using errcode='40001';end if;
  return jsonb_build_object('plan',v,'applied',true);
 end if;
 return jsonb_build_object('plan',v,'applied',false);
end $$;

-- Restricted privileged boundary: independently verifies the entire final state
-- before touching provenance/allowlists. Passing a hash alone is not sufficient.
create function private.finalize_local_catalog_import(p_sha256 text) returns void
language plpgsql security definer set search_path='' as $$
declare bundle jsonb; plan jsonb; expected jsonb; ids uuid[]; register_ids uuid[]; held uuid[]; item jsonb;
begin
 perform private.lock_catalog_developer();
 perform pg_advisory_xact_lock(1899251,9);
 bundle:=private.get_local_catalog_import_plan(p_sha256);
 if (bundle->>'applied')::boolean then return;end if;
 plan:=bundle->'plan';
 select array_agg((e->'target'->>'id')::uuid order by e->'target'->>'id'),
  jsonb_agg(e->'target' order by (e->'target'->>'id')::uuid),
  coalesce(array_agg((e->'target'->>'id')::uuid)filter(where e->>'action' in('create','update')),'{}'),
  coalesce(array_agg((e->'target'->>'id')::uuid)filter(where e->>'action'='hold'),'{}')
 into ids,expected,register_ids,held from jsonb_array_elements(plan->'entries')e;
 perform 1 from public.products where id=any(ids)order by id for update;
 if private.local_import_state(ids,false)<>expected or exists(select 1 from public.products where id=any(ids)and price_is_approved)then
  raise exception 'Complete unapproved final state required' using errcode='40001';end if;
 -- Independently validate archive/hold restrictions and each protected target.
 for item in select value from jsonb_array_elements(plan->'entries')loop
  if item->>'action' not in('create','update','archive','hold') or item->>'action' is null then raise exception 'Invalid operation' using errcode='22023';end if;
  if item->>'action' in('archive','hold') then
   if (item->'target'->'details'->>'is_available')::boolean is distinct from false or
      (item->'target'->'details'->>'is_archived')::boolean is distinct from (item->>'action'='archive') or
      (item->'target')- 'details'<>(item->'before')-'details' or
      (item->'target'->'details')-array['is_available','is_archived']<>(item->'before'->'details')-array['is_available','is_archived']then
    raise exception 'Hold/archive may not change identity or options' using errcode='22023';end if;
  end if;
 end loop;
 update public.products set catalog_review=catalog_review||jsonb_build_object('manifestSha256',p_sha256,'importKind','reviewed-local-catalog')where id=any(register_ids);
 insert into local_ordering.products(product_id,manifest_sha256)select unnest(register_ids),p_sha256
 on conflict(product_id)do update set manifest_sha256=excluded.manifest_sha256;
 -- Publication registration only; all retained products/history remain intact.
 delete from local_ordering.products where product_id=any(held);
 insert into local_ordering.catalog_import_runs(sha256,actor_id,registered_ids,retained_ids,final_state)
 values(p_sha256,auth.uid(),register_ids,held,private.local_import_state(ids,true));
 perform private.lock_catalog_developer();
end $$;

create function public.apply_local_catalog_import(p_sha256 text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare bundle jsonb; plan jsonb; entry jsonb; target jsonb; p public.products; all_ids uuid[]; observed jsonb;
begin
 perform private.lock_catalog_developer();
 perform pg_advisory_xact_lock(1899251,9);
 bundle:=private.get_local_catalog_import_plan(p_sha256);
 if (bundle->>'applied')::boolean then return jsonb_build_object('applied',false,'idempotent',true);end if;
 plan:=bundle->'plan';
 select array_agg((e->'target'->>'id')::uuid)into all_ids from jsonb_array_elements(plan->'entries')e;
 perform 1 from public.products where id=any(all_ids)order by id for update;
 -- Preflight EVERY entry before the first write.
 for entry in select value from jsonb_array_elements(plan->'entries')loop
  target:=entry->'target';
  if entry->>'action' not in('create','update','archive','hold')or entry->>'action' is null then raise exception 'Invalid action' using errcode='22023';end if;
  select * into p from public.products where id=(target->>'id')::uuid;
  if entry->>'action'='create' then
   if found or exists(select 1 from public.products where slug=target->>'slug')then raise exception 'Conflicting new identity' using errcode='23505';end if;
  else
   if not found or p.updated_at is distinct from (entry->>'expected_updated_at')::timestamptz or p.price_is_approved then
    raise exception 'Stale or approved product conflict' using errcode='40001';end if;
   -- Build the same canonical preimage without exposing the private snapshot RPC.
   observed:=jsonb_build_object('id',p.id,'slug',p.slug,'details',jsonb_build_object('name',p.name,'description',p.description,'category_id',p.category_id,'base_price',p.base_price,'is_available',p.is_available,'is_archived',p.is_archived),
    'sizes',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'price',s.price,'is_active',s.is_active)order by s.sort_order,s.id),'[]')from public.product_sizes s where s.product_id=p.id),
    'sweetness',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'is_active',s.is_active)order by s.sort_order,s.id),'[]')from public.product_sweetness_options s where s.product_id=p.id),
    'image',(select jsonb_build_object('storage_path',i.storage_path,'alt_text',i.alt_text)from public.product_images i where i.product_id=p.id));
   if entry->'before' is null or observed<>entry->'before' or p.slug is distinct from target->>'slug' then raise exception 'Preimage conflict' using errcode='40001';end if;
  end if;
 end loop;
 for entry in select value from jsonb_array_elements(plan->'entries')order by value->'target'->>'id' loop
  target:=entry->'target';
  if entry->>'action'='create' then
   perform public.create_catalog_product(jsonb_build_object('id',target->'id','slug',target->'slug','category_id',target->'details'->'category_id','name',target->'details'->'name','description',target->'details'->'description','base_price',target->'details'->'base_price'),target->'sizes',target->'sweetness',jsonb_build_object('alt_text',target->'image'->'alt_text'));
  end if;
  select * into p from public.products where id=(target->>'id')::uuid;
  perform public.save_existing_product(p.id,p.updated_at,target->'details',target->'sizes',target->'sweetness',false,null,null);
  update public.product_images set alt_text=target->'image'->>'alt_text'where product_id=p.id;
 end loop;
 perform private.finalize_local_catalog_import(p_sha256);
 return jsonb_build_object('applied',true,'idempotent',false);
end $$;

revoke all on function private.reject_local_import_mutation(),private.local_import_state(uuid[],boolean),
 private.get_local_catalog_import_plan(text),private.finalize_local_catalog_import(text),public.apply_local_catalog_import(text)
 from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance,earvins_local_order_server;
grant execute on function private.get_local_catalog_import_plan(text),private.finalize_local_catalog_import(text),public.apply_local_catalog_import(text)to authenticated;
commit;
