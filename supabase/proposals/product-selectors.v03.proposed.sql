-- ISOLATED REVIEW/TEST ONLY. Never applied to hosted systems.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
-- Admission assumes the same trusted definer owner as the reviewed baseline.
-- Never silently create new definers under another applying role.
do $$declare expected name;begin
 select pg_get_userbyid(proowner)into expected from pg_proc where oid='private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean)'::regprocedure;
 if expected is distinct from current_user then raise exception 'Migration must run as reviewed function owner'using errcode='42501';end if;
 if not exists(select 1 from pg_roles where rolname=current_user and(rolsuper or rolbypassrls))then raise exception 'Trusted definer owner required'using errcode='42501';end if;
 if not exists(select 1 from pg_proc where oid='private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean)'::regprocedure and prosecdef)then raise exception 'Baseline definer drift';end if;
 if exists(select 1 from pg_proc where oid='private.read_customer_catalog(uuid,uuid)'::regprocedure and pg_get_userbyid(proowner)<>current_user)then raise exception 'Catalog definer ownership drift'using errcode='42501';end if;
end$$;
alter table public.product_sizes add constraint product_sizes_id_product_unique unique(id,product_id);
create table public.product_flavor_options(id uuid primary key,product_id uuid not null references public.products(id) on delete restrict,label text not null check(length(btrim(label))between 1 and 80),is_active boolean not null default true,sort_order integer not null default 0,unique(id,product_id),unique(product_id,label));
create table public.product_temperature_options(like public.product_flavor_options including all);
alter table public.product_temperature_options add foreign key(product_id)references public.products(id)on delete restrict;
create table public.product_selection_rules(product_id uuid primary key references public.products(id)on delete restrict,flavor_required boolean not null default false,temperature_required boolean not null default false,default_flavor_option_id uuid,default_temperature_option_id uuid,
 foreign key(default_flavor_option_id,product_id)references public.product_flavor_options(id,product_id)on delete restrict,foreign key(default_temperature_option_id,product_id)references public.product_temperature_options(id,product_id)on delete restrict);
create table public.product_size_selector_choices(product_id uuid not null references public.products(id)on delete restrict,size_option_id uuid not null,kind text not null check(kind in('flavor','temperature')),flavor_option_id uuid,temperature_option_id uuid,is_active boolean not null default true,
 foreign key(size_option_id,product_id)references public.product_sizes(id,product_id)on delete restrict,foreign key(flavor_option_id,product_id)references public.product_flavor_options(id,product_id)on delete restrict,foreign key(temperature_option_id,product_id)references public.product_temperature_options(id,product_id)on delete restrict,
 check((kind='flavor'and flavor_option_id is not null and temperature_option_id is null)or(kind='temperature'and temperature_option_id is not null and flavor_option_id is null)));
create unique index selector_size_flavor_unique on public.product_size_selector_choices(size_option_id,flavor_option_id)where kind='flavor';
create unique index selector_size_temperature_unique on public.product_size_selector_choices(size_option_id,temperature_option_id)where kind='temperature';
alter table public.order_item_customizations drop constraint order_item_customizations_kind_check,drop constraint order_item_customizations_check;
alter table public.order_item_customizations add column flavor_option_id uuid references public.product_flavor_options(id)on delete restrict,add column temperature_option_id uuid references public.product_temperature_options(id)on delete restrict;
alter table public.order_item_customizations add constraint customization_kind_v2 check(kind in('size','sweetness','flavor','temperature')),add constraint customization_fk_v2 check(
 (kind='size'and size_option_id is not null and sweetness_option_id is null and flavor_option_id is null and temperature_option_id is null)or
 (kind='sweetness'and sweetness_option_id is not null and size_option_id is null and flavor_option_id is null and temperature_option_id is null)or
 (kind='flavor'and flavor_option_id is not null and size_option_id is null and sweetness_option_id is null and temperature_option_id is null and price_snapshot=0)or
 (kind='temperature'and temperature_option_id is not null and size_option_id is null and sweetness_option_id is null and flavor_option_id is null and price_snapshot=0));
create index customization_flavor_idx on public.order_item_customizations(flavor_option_id);
create index customization_temperature_idx on public.order_item_customizations(temperature_option_id);

create function private.selector_touch()returns trigger language plpgsql security definer set search_path=''as $$begin
 perform private.lock_catalog_developer();
 if tg_op='UPDATE'and new.product_id<>old.product_id then raise exception 'Product binding immutable'using errcode='22023';end if;
 update public.products set updated_at=clock_timestamp()where id=new.product_id;
 return new;end$$;
revoke all on function private.selector_touch()from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
do $$declare t text;begin foreach t in array array['product_flavor_options','product_temperature_options','product_selection_rules','product_size_selector_choices']loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role,earvins_guest_server',t);
 execute format('grant select,insert,update on public.%I to authenticated',t);
 execute format('create policy selector_staff_read on public.%I for select to authenticated using((select private.is_staff()))',t);
 execute format('create policy selector_developer_insert on public.%I for insert to authenticated with check((select private.is_developer()))',t);
 execute format('create policy selector_developer_update on public.%I for update to authenticated using((select private.is_developer()))with check((select private.is_developer()))',t);
 execute format('create trigger selector_parent_version before insert or update on public.%I for each row execute function private.selector_touch()',t);
 end loop;end$$;

create function private.validate_product_selector(p_product uuid,p_size uuid,p_flavor uuid,p_temperature uuid,p_revision timestamptz)returns void language plpgsql security definer set search_path=''as $$
declare r public.product_selection_rules;p public.products;k text;choice uuid;begin
 select * into p from public.products where id=p_product for share;
 select * into r from public.product_selection_rules where product_id=p_product;
 if not found then
  if p_flavor is not null or p_temperature is not null or p_product in('1ef7a313-d2b1-57f4-8d35-00a699b29dbb','c962cfc9-5638-5473-8105-ce7662cf998c')then raise exception 'Selector rules unavailable'using errcode='22023';end if;return;
 end if;
 if p_revision is null or p_revision<>p.updated_at then raise exception 'Catalog changed; review cart'using errcode='22023';end if;
 foreach k in array array['flavor','temperature']loop
 choice:=case when k='flavor'then p_flavor else p_temperature end;
 if (case when k='flavor'then r.flavor_required else r.temperature_required end) then
  if choice is null or not exists(select 1 from public.product_size_selector_choices c join public.product_sizes s on s.id=c.size_option_id and s.product_id=c.product_id
    where c.product_id=p_product and s.id=p_size and s.is_active and c.is_active and c.kind=k and case when k='flavor'then c.flavor_option_id else c.temperature_option_id end=choice)
    or(k='flavor'and not exists(select 1 from public.product_flavor_options f where f.id=choice and f.product_id=p_product and f.is_active))
    or(k='temperature'and not exists(select 1 from public.product_temperature_options f where f.id=choice and f.product_id=p_product and f.is_active))then raise exception 'Required selector invalid'using errcode='22023';end if;
 elsif choice is not null then raise exception 'Unexpected selector'using errcode='22023';end if;
 end loop;
end$$;
revoke all on function private.validate_product_selector(uuid,uuid,uuid,uuid,timestamptz)from public,anon,authenticated,service_role,earvins_guest_server;

create function private.selector_product_json(p_id uuid)returns jsonb language sql stable security definer set search_path=''as $$
select jsonb_build_object('flavorOptions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label,'isActive',is_active)order by sort_order,id)from public.product_flavor_options where product_id=p_id and is_active),'[]'::jsonb),
 'temperatureOptions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label,'isActive',is_active)order by sort_order,id)from public.product_temperature_options where product_id=p_id and is_active),'[]'::jsonb),
 'selectionRules',(select jsonb_build_object('flavorRequired',flavor_required,'temperatureRequired',temperature_required,'defaultFlavorOptionId',default_flavor_option_id,'defaultTemperatureOptionId',default_temperature_option_id)from public.product_selection_rules where product_id=p_id),
 'selectorPairs',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('sizeOptionId',size_option_id,'flavorOptionId',flavor_option_id,'temperatureOptionId',temperature_option_id)))from public.product_size_selector_choices where product_id=p_id and is_active),'[]'::jsonb),
 'optionRevision',to_char((select updated_at from public.products where id=p_id)at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))$$;
revoke all on function private.selector_product_json(uuid)from public,anon,authenticated,service_role,earvins_guest_server;
create or replace function private.place_order(p_token_hash bytea,p_qr_identifier uuid,p_idempotency_key uuid,p_items jsonb,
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
    if jsonb_typeof(item)<>'object' or exists(select 1 from jsonb_object_keys(item) k where k not in('product_id','quantity','size_option_id','sweetness_option_id','flavor_option_id','temperature_option_id','option_revision','note')) then
      raise exception 'Unsupported item fields' using errcode='22023'; end if;
    if jsonb_typeof(item->'quantity') is distinct from 'number' or (item->>'quantity')!~'^[0-9]{1,2}$' then
      raise exception 'Quantity must be 1-99' using errcode='22023'; end if;
    qty:=(item->>'quantity')::integer;
    if qty<1 or (item ? 'note' and jsonb_typeof(item->'note')<>'string') or length(coalesce(item->>'note',''))>500 then
      raise exception 'Invalid quantity or note' using errcode='22023'; end if;
    select p.* into prod from public.products p join public.categories c on c.id=p.category_id
      where p.id=(item->>'product_id')::uuid and p.is_available and not p.is_archived and c.is_active for share of p,c;
    if not found then raise exception 'Unavailable product' using errcode='22023'; end if;
    if not private.customer_product_visible(prod.id)then raise exception 'Product unavailable'using errcode='22023';end if;
    perform private.validate_product_selector(prod.id,(item->>'size_option_id')::uuid,(item->>'flavor_option_id')::uuid,(item->>'temperature_option_id')::uuid,(item->>'option_revision')::timestamptz);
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
    if item->>'flavor_option_id'is not null then
      insert into public.order_item_customizations(order_item_id,kind,flavor_option_id,label_snapshot,price_snapshot)select item_id,'flavor',id,label,0 from public.product_flavor_options where id=(item->>'flavor_option_id')::uuid and product_id=prod.id;end if;
    if item->>'temperature_option_id'is not null then
      insert into public.order_item_customizations(order_item_id,kind,temperature_option_id,label_snapshot,price_snapshot)select item_id,'temperature',id,label,0 from public.product_temperature_options where id=(item->>'temperature_option_id')::uuid and product_id=prod.id;end if;
  end loop;
  insert into private.request_events(guest_session_id,ip_hash,table_id,kind) values(guest,p_ip_hash,tab.id,'order');
  return result;
end $$;
create or replace function private.read_customer_catalog(p_section_id uuid default null,p_product_id uuid default null)returns jsonb
language sql stable security definer set search_path=''as $$
 select jsonb_build_object('products',coalesce((select jsonb_agg(jsonb_build_object(
 'id',p.id,'name',p.name,'category',c.name,'sectionId',s.id,'sectionName',s.name,'description',p.description,
 'price',p.base_price,'soldOut',not p.is_available,'image','/api/catalog-image/'||p.id::text,
 'sizes',coalesce((select jsonb_agg(jsonb_build_object('id',z.id,'label',z.label,'price',z.price)order by z.sort_order,z.id)from public.product_sizes z where z.product_id=p.id and z.is_active),'[]'::jsonb),
 'sweetnessOptions',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'label',w.label)order by w.sort_order,w.id)from public.product_sweetness_options w where w.product_id=p.id and w.is_active),'[]'::jsonb)
 )||private.selector_product_json(p.id) order by s.sort_order,p.name,p.id)from public.products p join public.categories c on c.id=p.category_id join public.menu_sections s on s.id=p.menu_section_id
 where private.customer_product_visible(p.id)and(p_section_id is null or s.id=p_section_id)and(p_product_id is null or p.id=p_product_id)),'[]'::jsonb),
 'sections',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'sortOrder',s.sort_order)order by s.sort_order,s.id)from public.menu_sections s where s.is_active),'[]'::jsonb));
$$;
revoke all on function private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean)from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.place_order(bytea,uuid,uuid,jsonb,bytea,boolean)to earvins_guest_server;
create function private.check_selector_availability()returns trigger language plpgsql security definer set search_path=''as $$
declare p public.products;r public.product_selection_rules;k text;bad boolean;begin
 select * into p from public.products where id=case when tg_table_name='products'then (to_jsonb(new)->>'id')::uuid else (to_jsonb(new)->>'product_id')::uuid end;
 if not p.is_available then return new;end if;
 select * into r from public.product_selection_rules where product_id=p.id;
 if not found then if p.id in('1ef7a313-d2b1-57f4-8d35-00a699b29dbb','c962cfc9-5638-5473-8105-ce7662cf998c')then raise exception 'Required selector configuration missing'using errcode='22023';end if;return new;end if;
 if not p.price_is_approved or p.price_is_test_placeholder then raise exception 'Current price approval required'using errcode='22023';end if;
 foreach k in array array['flavor','temperature']loop
 if (case when k='flavor'then r.flavor_required else r.temperature_required end) then
  select exists(select 1 from public.product_sizes s where s.product_id=p.id and s.is_active and not exists(select 1 from public.product_size_selector_choices c where c.product_id=p.id and c.size_option_id=s.id and c.is_active and c.kind=k and
   case when k='flavor'then exists(select 1 from public.product_flavor_options o where o.id=c.flavor_option_id and o.is_active)else exists(select 1 from public.product_temperature_options o where o.id=c.temperature_option_id and o.is_active)end)) into bad;
  if bad or not exists(select 1 from public.product_sizes where product_id=p.id and is_active)then raise exception 'Each active size requires valid selector pairs'using errcode='22023';end if;
 end if;end loop;
 if r.default_flavor_option_id is not null and not exists(select 1 from public.product_flavor_options where id=r.default_flavor_option_id and product_id=p.id and is_active)then raise exception 'Default flavor inactive'using errcode='22023';end if;
 if r.default_temperature_option_id is not null and not exists(select 1 from public.product_temperature_options where id=r.default_temperature_option_id and product_id=p.id and is_active)then raise exception 'Default temperature inactive'using errcode='22023';end if;
 return new;end$$;
revoke all on function private.check_selector_availability()from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
do $$declare t text;begin foreach t in array array['products','product_sizes','product_flavor_options','product_temperature_options','product_selection_rules','product_size_selector_choices']loop
execute format('create constraint trigger selector_available_check after insert or update on public.%I deferrable initially deferred for each row execute function private.check_selector_availability()',t);end loop;end$$;
create function public.save_existing_product_selector_section(p_product_id uuid,p_expected_updated_at timestamptz,p_details jsonb,p_sizes jsonb,p_sweetness jsonb,p_section_id uuid,p_selector_pairs jsonb,p_confirm_prices boolean default false,p_confirmed_prices jsonb default null,p_confirmation_reason text default null)returns jsonb language plpgsql security invoker set search_path=''as $$
declare result jsonb;v jsonb;pair_seen text[]:='{}';pair_key text;begin
 perform private.lock_catalog_developer();
 if jsonb_typeof(p_selector_pairs)is distinct from 'array'or jsonb_array_length(p_selector_pairs)>200 then raise exception 'Invalid selector pairs'using errcode='22023';end if;
 -- Existing RPC retains its exact stale-version, details, full sizes/sweetness,
 -- confirmed-price and permission checks. All work is one atomic transaction.
 result:=public.save_existing_product_section(p_product_id,p_expected_updated_at,p_details,p_sizes,p_sweetness,p_section_id,p_confirm_prices,p_confirmed_prices,p_confirmation_reason);
 update public.product_size_selector_choices set is_active=false where product_id=p_product_id;
 for v in select value from jsonb_array_elements(p_selector_pairs)loop
  if jsonb_typeof(v)is distinct from 'object'or exists(select 1 from jsonb_object_keys(v)k where k not in('size_option_id','kind','flavor_option_id','temperature_option_id','is_active'))or jsonb_typeof(v->'is_active')is distinct from 'boolean'or v->>'kind'not in('flavor','temperature')then raise exception 'Invalid selector fields'using errcode='22023';end if;
  pair_key:=concat_ws(':',v->>'size_option_id',v->>'kind',v->>'flavor_option_id',v->>'temperature_option_id');
  if pair_key=any(pair_seen)then raise exception 'Duplicate selector pair'using errcode='22023';end if;pair_seen:=array_append(pair_seen,pair_key);
  update public.product_size_selector_choices set is_active=(v->>'is_active')::boolean where product_id=p_product_id and size_option_id=(v->>'size_option_id')::uuid and kind=v->>'kind'and flavor_option_id is not distinct from (v->>'flavor_option_id')::uuid and temperature_option_id is not distinct from (v->>'temperature_option_id')::uuid;
  if not found then insert into public.product_size_selector_choices(product_id,size_option_id,kind,flavor_option_id,temperature_option_id,is_active)values(p_product_id,(v->>'size_option_id')::uuid,v->>'kind',(v->>'flavor_option_id')::uuid,(v->>'temperature_option_id')::uuid,(v->>'is_active')::boolean);end if;
 end loop;
 return result||jsonb_build_object('updated_at',(select updated_at from public.products where id=p_product_id),'product_flavor_options',(select coalesce(jsonb_agg(to_jsonb(x)),'[]')from public.product_flavor_options x where product_id=p_product_id),'product_temperature_options',(select coalesce(jsonb_agg(to_jsonb(x)),'[]')from public.product_temperature_options x where product_id=p_product_id),'product_size_selector_choices',(select coalesce(jsonb_agg(to_jsonb(x)),'[]')from public.product_size_selector_choices x where product_id=p_product_id));
end$$;
revoke all on function public.save_existing_product_selector_section(uuid,timestamptz,jsonb,jsonb,jsonb,uuid,jsonb,boolean,jsonb,text)from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.save_existing_product_selector_section(uuid,timestamptz,jsonb,jsonb,jsonb,uuid,jsonb,boolean,jsonb,text)to authenticated;
-- Unexpected provider/applying-role default ACLs must not expose new definers.
do $$declare fn record;grant_row record;begin
 for fn in select p.* from pg_proc p where
 (p.pronamespace='private'::regnamespace and p.proname in('selector_touch','validate_product_selector','selector_product_json','check_selector_availability'))or
 (p.pronamespace='public'::regnamespace and p.proname='save_existing_product_selector_section')loop
 if pg_get_userbyid(fn.proowner)<>current_user then raise exception 'New function owner drift'using errcode='42501';end if;
 for grant_row in select * from aclexplode(coalesce(fn.proacl,acldefault('f',fn.proowner)))loop
 if grant_row.grantee<>fn.proowner and not(fn.pronamespace='public'::regnamespace and grant_row.grantee='authenticated'::regrole and grant_row.privilege_type='EXECUTE')then
 raise exception 'Unexpected function privilege'using errcode='42501';end if;end loop;
 end loop;
end$$;
commit;
