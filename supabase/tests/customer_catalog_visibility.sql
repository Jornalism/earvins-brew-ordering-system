-- Rollback-only LOCAL visibility security tests.
begin;
set local statement_timeout='15s';
set local lock_timeout='3s';
select set_config('earvins.qa_developer',(select user_id::text from public.user_roles where role='developer'and is_active limit 1),true);
create function pg_temp.verify(v boolean,n text)returns void language plpgsql as $$
begin if v is distinct from true then raise exception 'FAIL: %',n;end if;raise notice 'PASS: %',n;end$$;
select pg_temp.verify((select count(*)=4 from private.product_identity_holds),'four exact identity holds');
select pg_temp.verify(not has_table_privilege('authenticated','private.product_identity_holds','INSERT'),'no browser hold insertion');
select pg_temp.verify(not has_table_privilege('authenticated','private.product_identity_holds','DELETE'),'no browser hold release');
select pg_temp.verify(not has_table_privilege('anon','private.product_identity_holds','SELECT'),'hold reasons private');
select set_config('earvins.qa_holds',(select array_agg(product_id)::text from private.product_identity_holds),true);
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
select pg_temp.verify((select count(*)=0 from public.products where id in(
 'be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001',
 'f49106e3-72b7-50bd-b7a0-92d6499a8c45','e887c173-01c8-5d37-8ee8-83770c8fec24')),'anonymous holds hidden');
select pg_temp.verify(not exists(select 1 from public.products where is_archived or catalog_publication_state='draft'),'archives/drafts hidden');
select pg_temp.verify(exists(select 1 from public.products),'legitimate public catalog visible');
select pg_temp.verify(not exists(select 1 from public.product_sizes where product_id=any(current_setting('earvins.qa_holds')::uuid[])),'held sizes hidden');
select pg_temp.verify(not exists(select 1 from public.product_sweetness_options where product_id=any(current_setting('earvins.qa_holds')::uuid[])),'held sweetness hidden');
select pg_temp.verify(not exists(select 1 from public.product_images where product_id in(
 'be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001',
 'f49106e3-72b7-50bd-b7a0-92d6499a8c45','e887c173-01c8-5d37-8ee8-83770c8fec24')),'held image paths hidden');
select pg_temp.verify(not exists(select 1 from storage.objects where bucket_id='earvins-product-images'and name in(
 'products/be3e0d03-8381-5e6a-9d8b-5abe6d97bae5/main.webp','products/a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001/main.webp',
 'products/f49106e3-72b7-50bd-b7a0-92d6499a8c45/main.webp','products/e887c173-01c8-5d37-8ee8-83770c8fec24/main.webp')),'held Storage objects hidden');
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.qa_developer'),'role','authenticated','aal','aal2')::text,true);
set local role authenticated;
select pg_temp.verify((select count(*)=4 from public.products where id in(
 'be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001',
 'f49106e3-72b7-50bd-b7a0-92d6499a8c45','e887c173-01c8-5d37-8ee8-83770c8fec24')),'Developer manages holds');
reset role;
-- Temporary role fixture only; the harness MUST roll back this entire file.
update public.user_roles set role='cafe_admin'where user_id=current_setting('earvins.qa_developer')::uuid;
set local role authenticated;
select pg_temp.verify((select count(*)=4 from public.products where id=any(current_setting('earvins.qa_holds')::uuid[])),'Owner manages existing holds');
select pg_temp.verify(not exists(select 1 from public.products where catalog_publication_state='draft'),'Owner cannot read Developer drafts');
select pg_temp.verify(not has_table_privilege(current_user,'private.product_identity_holds','UPDATE'),'Owner cannot release or change holds');
update public.products set description=description||' [rollback fixture]'where id=(current_setting('earvins.qa_holds')::uuid[])[1];
select pg_temp.verify((select description like '%[rollback fixture]'from public.products where id=(current_setting('earvins.qa_holds')::uuid[])[1]),'Owner edits existing held product');
update public.products set is_archived=true where id=(current_setting('earvins.qa_holds')::uuid[])[1];
select pg_temp.verify((select is_archived from public.products where id=(current_setting('earvins.qa_holds')::uuid[])[1]),'Owner can archive existing product');
update public.products set is_archived=false where id=(current_setting('earvins.qa_holds')::uuid[])[1];
select pg_temp.verify((select not is_archived from public.products where id=(current_setting('earvins.qa_holds')::uuid[])[1]),'Owner can restore existing product');
select pg_temp.verify(private.image_readable('products/'||(current_setting('earvins.qa_holds')::uuid[])[1]::text||'/main.webp'),'Owner may manage held image');
reset role;
update auth.users set banned_until=clock_timestamp()+interval'1 hour'where id=current_setting('earvins.qa_developer')::uuid;
set local role authenticated;
select pg_temp.verify(not exists(select 1 from public.products where id=any(current_setting('earvins.qa_holds')::uuid[])),'existing JWT cannot bypass staff ban');
reset role;
update auth.users set banned_until=null,deleted_at=clock_timestamp()where id=current_setting('earvins.qa_developer')::uuid;
set local role authenticated;
select pg_temp.verify(not exists(select 1 from public.products where id=any(current_setting('earvins.qa_holds')::uuid[])),'existing JWT cannot bypass staff soft deletion');
reset role;
update auth.users set deleted_at=null where id=current_setting('earvins.qa_developer')::uuid;
update public.user_roles set is_active=false where user_id=current_setting('earvins.qa_developer')::uuid;
set local role authenticated;
select pg_temp.verify(not exists(select 1 from public.products where id=any(current_setting('earvins.qa_holds')::uuid[])),'existing JWT cannot bypass role revocation');
reset role;
-- Additional live HTTP embedding/RPC/image denial, warmed-cache revocation,
-- checkout/hold concurrency, deleted/revoked staff and ordinary editing regressions
-- must pass before committing approved 013. No new Auth account is needed.
select pg_temp.verify((select length(catalog_review->>'manifestSha256')=64 from public.products where id=(current_setting('earvins.qa_holds')::uuid[])[1]),'held fixture has original manifest provenance');
insert into local_ordering.products(product_id,manifest_sha256)
 select id,catalog_review->>'manifestSha256'from public.products where id=(current_setting('earvins.qa_holds')::uuid[])[1]
 on conflict(product_id)do nothing;
set local session authorization earvins_local_order_login;
set local role earvins_local_order_server;
select 1/(case when exists(select 1 from jsonb_array_elements(private.local_catalog())p where (p->>'id')::uuid=any(current_setting('earvins.qa_holds')::uuid[]))then 0 else 1 end);
reset role;reset session authorization;
do $$begin raise notice 'PASS: incorrectly allowlisted hold excluded by real restricted catalog login';end$$;
rollback;
