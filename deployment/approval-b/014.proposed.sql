-- PROPOSED ONLY: separate hosted approval required. NO login/data provisioning.
-- Project yzcyhxokibfyprpbkrkv; one atomic 014 + ledger transaction.
begin;
set local lock_timeout='3s';set local statement_timeout='30s';
select pg_advisory_xact_lock(hashtextextended('earvins:approval-b:014',0));
do $guard$begin
 if current_database()<>'postgres' or current_user<>'postgres' or current_setting('server_version_num')::int not between 170000 and 179999 then raise exception 'Wrong operator/database/version';end if;
 if (select count(*)from supabase_migrations.schema_migrations)<>13 then raise exception 'Unexpected migration history; no retry';end if;
 if exists(select 1 from(values ('20261015000100','7e5519830283640bdb8cbf40cfe6a40ea967ffe241032fff67f79e1423cbb14e'),
('20261015000200','41772a58c86e942bba37f6359eacd1fa4b3ca6b51aacc27955e4442c5e9f6513'),
('20261015000300','d0c3d4d549f8d5b315121e971e91420e7ed019ba091cb2b67235a0ba5383a9c6'),
('20261015000400','0f23d508b1297cf7b01337e543a8fe3044b4d3f0ead7c7a88b64f7a1a02c4217'),
('20261015000500','175f16f1c8ecdff2d7496b38bc9ce83dab783aa93460a98f8fa93dda5a853122'),
('20261016000600','228710ae52fb139c2a38911cd29cec1b17e37b7900155e01642277a99b39a2c1'),
('20261016000700','0bd21c549873c49bb35ebe46ba3036d5e6c76cec64d6628547f2a0ad6b6af6bb'),
('20261017000800','f9715871b1c8f339ef7bb8033c60bc42ad6fd7b6bcc67af55d12b4896f875fc1'),
('20261018000900','789d4aba7cf916b786579c47c944efed84ebfcccec9b39be86fe9f643dc5f568'),
('20261018001000','4bd19653919d2a0c2aae6906db5b7718aa452932dcdcdbce0fa165f364cb6d59'),
('20261020001100','dcebd7a2551423dd25648e41ece6541d6b763a5a4ae1c3be47395dccf40a32bf'),
('20261020001200','2dee35942b6b099b325619f858b6d1fc680bd60a5bafa1bfc171eff613ecafe1'),
('20261020001300','533c972122ca119f7f4ac646c9cad3f6908cf6f1c262d07b39dcfe4448d5fbdc'))e(version,sha256)left join supabase_migrations.schema_migrations h using(version)where h.version is null or cardinality(h.statements)<>1 or encode(sha256(convert_to(h.statements[1],'UTF8')),'hex')is distinct from e.sha256)then raise exception 'Baseline checksum mismatch';end if;
 if to_regclass('private.product_publication_audit')is not null or to_regprocedure('private.read_customer_catalog(uuid,uuid)')is not null or to_regprocedure('public.publish_product(uuid,timestamptz,bigint,text)')is not null then raise exception '014 capability already present';end if;
 if to_regnamespace('local_ordering')is not null or exists(select 1 from pg_roles where rolname like 'earvins_local%')then raise exception 'LOCAL overlay present';end if;
 if exists(select 1 from public.products)or exists(select 1 from public.orders)or exists(select 1 from public.cafe_tables)or exists(select 1 from public.user_roles)then raise exception 'Expected empty application baseline';end if;
end $guard$;

-- Row visibility alone must not expose internal review/approval metadata.
revoke select on public.products from anon;
grant select(id,slug,category_id,menu_section_id,name,description,base_price,is_available,is_archived,catalog_publication_state)on public.products to anon;
-- Full-column staff access is retained, but ordinary Auth users are not staff.
create policy product_authenticated_staff_read on public.products as restrictive for select to authenticated using((select private.is_staff()));
create table private.product_publication_audit(
 id uuid primary key default gen_random_uuid(),product_id uuid not null references public.products(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,price_revision bigint not null,
 reason text not null check(length(btrim(reason))between 10 and 500),published_at timestamptz not null default clock_timestamp()
);
alter table private.product_publication_audit enable row level security;
revoke all on private.product_publication_audit from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create trigger publication_audit_immutable before update or delete on private.product_publication_audit for each row execute function private.immutable_snapshot();

-- Production-only visibility hardening also protects direct REST/Storage reads.
-- Staff management access remains in product_catalog_access; no LOCAL bypass.
create or replace function private.customer_product_visible(p_id uuid)returns boolean
language sql stable security definer set search_path=''as $$
 select exists(select 1 from public.products p join public.categories c on c.id=p.category_id join public.menu_sections s on s.id=p.menu_section_id
 where p.id=p_id and p.catalog_publication_state='published'and not p.is_archived and c.is_active and s.is_active
 and p.price_is_approved and not p.price_is_test_placeholder
 and not exists(select 1 from private.product_identity_holds h where h.product_id=p.id));
$$;
create function private.read_customer_catalog(p_section_id uuid default null,p_product_id uuid default null)returns jsonb
language sql stable security definer set search_path=''as $$
 select jsonb_build_object('products',coalesce((select jsonb_agg(jsonb_build_object(
 'id',p.id,'name',p.name,'category',c.name,'sectionId',s.id,'sectionName',s.name,'description',p.description,
 'price',p.base_price,'soldOut',not p.is_available,'image','/api/catalog-image/'||p.id::text,
 'sizes',coalesce((select jsonb_agg(jsonb_build_object('id',z.id,'label',z.label,'price',z.price)order by z.sort_order,z.id)from public.product_sizes z where z.product_id=p.id and z.is_active),'[]'::jsonb),
 'sweetnessOptions',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'label',w.label)order by w.sort_order,w.id)from public.product_sweetness_options w where w.product_id=p.id and w.is_active),'[]'::jsonb)
 )order by s.sort_order,p.name,p.id)from public.products p join public.categories c on c.id=p.category_id join public.menu_sections s on s.id=p.menu_section_id
 where private.customer_product_visible(p.id)and(p_section_id is null or s.id=p_section_id)and(p_product_id is null or p.id=p_product_id)),'[]'::jsonb),
 'sections',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'sortOrder',s.sort_order)order by s.sort_order,s.id)from public.menu_sections s where s.is_active),'[]'::jsonb));
$$;
revoke all on function private.read_customer_catalog(uuid,uuid)from public,anon,authenticated,service_role,earvins_maintenance;
grant execute on function private.read_customer_catalog(uuid,uuid),private.resolve_table_qr(uuid)to earvins_guest_server;

-- No browser publication-column UPDATE grant. Context alone is insufficient:
-- require the trusted definer owner AND active Developer/MFA AND exact version.
create or replace function private.force_product_draft()returns trigger language plpgsql set search_path=''as $$
begin
 if tg_op='INSERT'then new.catalog_publication_state:='draft';new.is_available:=false;
 elsif new.catalog_publication_state is distinct from old.catalog_publication_state then
  perform private.lock_catalog_developer();
  if old.catalog_publication_state<>'draft'or new.catalog_publication_state<>'published'
   or current_user<>pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc where oid='private.publish_product(uuid,timestamptz,bigint,text)'::regprocedure))
   or pg_catalog.current_setting('earvins.publish_product',true)is distinct from old.id::text
   or pg_catalog.current_setting('earvins.publish_version',true)is distinct from old.updated_at::text
   or pg_catalog.current_setting('earvins.publish_revision',true)is distinct from old.price_revision::text then
   raise exception 'Protected publication workflow required'using errcode='42501';end if;
 end if;return new;
end$$;
create function private.publish_product(p_product_id uuid,p_expected_updated_at timestamptz,p_expected_price_revision bigint,p_reason text)returns jsonb
language plpgsql security definer set search_path=''as $$
declare p public.products;image_path text;
begin
 perform private.lock_catalog_developer();perform pg_catalog.set_config('lock_timeout','2s',true);
 if p_reason is null or length(btrim(p_reason))not between 10 and 500 then raise exception 'Publication reason required'using errcode='22023';end if;
 select * into p from public.products where id=p_product_id for update;
 if not found or p_expected_updated_at is null or p_expected_price_revision is null or p.updated_at<>p_expected_updated_at or p.price_revision<>p_expected_price_revision then raise exception 'Reload product and price review'using errcode='40001';end if;
 if p.catalog_publication_state<>'draft'or p.is_archived or not p.price_is_approved or p.price_is_test_placeholder
  or exists(select 1 from private.product_identity_holds where product_id=p.id)then raise exception 'Product not approved for publication'using errcode='22023';end if;
 perform 1 from public.categories where id=p.category_id and is_active for share;
 if not found then raise exception 'Active category required'using errcode='22023';end if;
 perform 1 from public.menu_sections where id=p.menu_section_id and is_active for share;
 if not found then raise exception 'Active section required'using errcode='22023';end if;
 select storage_path into image_path from public.product_images where product_id=p.id for share;
 if image_path is null then raise exception 'Product image required'using errcode='22023';end if;
 perform 1 from storage.objects where bucket_id='earvins-product-images'and name=image_path for share;
 if not found then raise exception 'Product image bytes required'using errcode='22023';end if;
 perform pg_catalog.set_config('earvins.publish_product',p.id::text,true);
 perform pg_catalog.set_config('earvins.publish_version',p.updated_at::text,true);
 perform pg_catalog.set_config('earvins.publish_revision',p.price_revision::text,true);
 update public.products set catalog_publication_state='published'where id=p.id;
 insert into private.product_publication_audit(product_id,actor_id,price_revision,reason)values(p.id,auth.uid(),p.price_revision,btrim(p_reason));
 perform pg_catalog.set_config('earvins.publish_product','',true);perform pg_catalog.set_config('earvins.publish_version','',true);perform pg_catalog.set_config('earvins.publish_revision','',true);
 return jsonb_build_object('id',p.id,'published',true);
end$$;
create function public.publish_product(p_product_id uuid,p_expected_updated_at timestamptz,p_expected_price_revision bigint,p_reason text)returns jsonb
language sql security invoker set search_path=''as $$select private.publish_product(p_product_id,p_expected_updated_at,p_expected_price_revision,p_reason)$$;
revoke all on function public.publish_product(uuid,timestamptz,bigint,text),private.publish_product(uuid,timestamptz,bigint,text)from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.publish_product(uuid,timestamptz,bigint,text),private.publish_product(uuid,timestamptz,bigint,text)to authenticated;

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261021001400','production_catalog_publication',array['-- Phase 6D PROPOSAL: disposable rehearsal only; NOT a persistent migration.
begin;
-- Row visibility alone must not expose internal review/approval metadata.
revoke select on public.products from anon;
grant select(id,slug,category_id,menu_section_id,name,description,base_price,is_available,is_archived,catalog_publication_state)on public.products to anon;
-- Full-column staff access is retained, but ordinary Auth users are not staff.
create policy product_authenticated_staff_read on public.products as restrictive for select to authenticated using((select private.is_staff()));
create table private.product_publication_audit(
 id uuid primary key default gen_random_uuid(),product_id uuid not null references public.products(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,price_revision bigint not null,
 reason text not null check(length(btrim(reason))between 10 and 500),published_at timestamptz not null default clock_timestamp()
);
alter table private.product_publication_audit enable row level security;
revoke all on private.product_publication_audit from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
create trigger publication_audit_immutable before update or delete on private.product_publication_audit for each row execute function private.immutable_snapshot();

-- Production-only visibility hardening also protects direct REST/Storage reads.
-- Staff management access remains in product_catalog_access; no LOCAL bypass.
create or replace function private.customer_product_visible(p_id uuid)returns boolean
language sql stable security definer set search_path=''''as $$
 select exists(select 1 from public.products p join public.categories c on c.id=p.category_id join public.menu_sections s on s.id=p.menu_section_id
 where p.id=p_id and p.catalog_publication_state=''published''and not p.is_archived and c.is_active and s.is_active
 and p.price_is_approved and not p.price_is_test_placeholder
 and not exists(select 1 from private.product_identity_holds h where h.product_id=p.id));
$$;
create function private.read_customer_catalog(p_section_id uuid default null,p_product_id uuid default null)returns jsonb
language sql stable security definer set search_path=''''as $$
 select jsonb_build_object(''products'',coalesce((select jsonb_agg(jsonb_build_object(
 ''id'',p.id,''name'',p.name,''category'',c.name,''sectionId'',s.id,''sectionName'',s.name,''description'',p.description,
 ''price'',p.base_price,''soldOut'',not p.is_available,''image'',''/api/catalog-image/''||p.id::text,
 ''sizes'',coalesce((select jsonb_agg(jsonb_build_object(''id'',z.id,''label'',z.label,''price'',z.price)order by z.sort_order,z.id)from public.product_sizes z where z.product_id=p.id and z.is_active),''[]''::jsonb),
 ''sweetnessOptions'',coalesce((select jsonb_agg(jsonb_build_object(''id'',w.id,''label'',w.label)order by w.sort_order,w.id)from public.product_sweetness_options w where w.product_id=p.id and w.is_active),''[]''::jsonb)
 )order by s.sort_order,p.name,p.id)from public.products p join public.categories c on c.id=p.category_id join public.menu_sections s on s.id=p.menu_section_id
 where private.customer_product_visible(p.id)and(p_section_id is null or s.id=p_section_id)and(p_product_id is null or p.id=p_product_id)),''[]''::jsonb),
 ''sections'',coalesce((select jsonb_agg(jsonb_build_object(''id'',s.id,''name'',s.name,''sortOrder'',s.sort_order)order by s.sort_order,s.id)from public.menu_sections s where s.is_active),''[]''::jsonb));
$$;
revoke all on function private.read_customer_catalog(uuid,uuid)from public,anon,authenticated,service_role,earvins_maintenance;
grant execute on function private.read_customer_catalog(uuid,uuid),private.resolve_table_qr(uuid)to earvins_guest_server;

-- No browser publication-column UPDATE grant. Context alone is insufficient:
-- require the trusted definer owner AND active Developer/MFA AND exact version.
create or replace function private.force_product_draft()returns trigger language plpgsql set search_path=''''as $$
begin
 if tg_op=''INSERT''then new.catalog_publication_state:=''draft'';new.is_available:=false;
 elsif new.catalog_publication_state is distinct from old.catalog_publication_state then
  perform private.lock_catalog_developer();
  if old.catalog_publication_state<>''draft''or new.catalog_publication_state<>''published''
   or current_user<>pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc where oid=''private.publish_product(uuid,timestamptz,bigint,text)''::regprocedure))
   or pg_catalog.current_setting(''earvins.publish_product'',true)is distinct from old.id::text
   or pg_catalog.current_setting(''earvins.publish_version'',true)is distinct from old.updated_at::text
   or pg_catalog.current_setting(''earvins.publish_revision'',true)is distinct from old.price_revision::text then
   raise exception ''Protected publication workflow required''using errcode=''42501'';end if;
 end if;return new;
end$$;
create function private.publish_product(p_product_id uuid,p_expected_updated_at timestamptz,p_expected_price_revision bigint,p_reason text)returns jsonb
language plpgsql security definer set search_path=''''as $$
declare p public.products;image_path text;
begin
 perform private.lock_catalog_developer();perform pg_catalog.set_config(''lock_timeout'',''2s'',true);
 if p_reason is null or length(btrim(p_reason))not between 10 and 500 then raise exception ''Publication reason required''using errcode=''22023'';end if;
 select * into p from public.products where id=p_product_id for update;
 if not found or p_expected_updated_at is null or p_expected_price_revision is null or p.updated_at<>p_expected_updated_at or p.price_revision<>p_expected_price_revision then raise exception ''Reload product and price review''using errcode=''40001'';end if;
 if p.catalog_publication_state<>''draft''or p.is_archived or not p.price_is_approved or p.price_is_test_placeholder
  or exists(select 1 from private.product_identity_holds where product_id=p.id)then raise exception ''Product not approved for publication''using errcode=''22023'';end if;
 perform 1 from public.categories where id=p.category_id and is_active for share;
 if not found then raise exception ''Active category required''using errcode=''22023'';end if;
 perform 1 from public.menu_sections where id=p.menu_section_id and is_active for share;
 if not found then raise exception ''Active section required''using errcode=''22023'';end if;
 select storage_path into image_path from public.product_images where product_id=p.id for share;
 if image_path is null then raise exception ''Product image required''using errcode=''22023'';end if;
 perform 1 from storage.objects where bucket_id=''earvins-product-images''and name=image_path for share;
 if not found then raise exception ''Product image bytes required''using errcode=''22023'';end if;
 perform pg_catalog.set_config(''earvins.publish_product'',p.id::text,true);
 perform pg_catalog.set_config(''earvins.publish_version'',p.updated_at::text,true);
 perform pg_catalog.set_config(''earvins.publish_revision'',p.price_revision::text,true);
 update public.products set catalog_publication_state=''published''where id=p.id;
 insert into private.product_publication_audit(product_id,actor_id,price_revision,reason)values(p.id,auth.uid(),p.price_revision,btrim(p_reason));
 perform pg_catalog.set_config(''earvins.publish_product'','''',true);perform pg_catalog.set_config(''earvins.publish_version'','''',true);perform pg_catalog.set_config(''earvins.publish_revision'','''',true);
 return jsonb_build_object(''id'',p.id,''published'',true);
end$$;
create function public.publish_product(p_product_id uuid,p_expected_updated_at timestamptz,p_expected_price_revision bigint,p_reason text)returns jsonb
language sql security invoker set search_path=''''as $$select private.publish_product(p_product_id,p_expected_updated_at,p_expected_price_revision,p_reason)$$;
revoke all on function public.publish_product(uuid,timestamptz,bigint,text),private.publish_product(uuid,timestamptz,bigint,text)from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function public.publish_product(uuid,timestamptz,bigint,text),private.publish_product(uuid,timestamptz,bigint,text)to authenticated;
commit;
']);
do $verify$begin
 if(select count(*)from supabase_migrations.schema_migrations)<>14 or(select count(*)from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p'))<>22 then raise exception 'Unexpected history/table count';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')and not c.relrowsecurity)then raise exception 'RLS missing';end if;
 if exists(select 1 from public.products)or exists(select 1 from public.orders)or exists(select 1 from public.cafe_tables)or exists(select 1 from public.user_roles)then raise exception 'Unexpected initialization';end if;
end $verify$;
commit;
