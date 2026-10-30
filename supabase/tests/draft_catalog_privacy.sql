-- Independent of normal registration restrictions: even a fixture wrongly put
-- in the LOCAL allowlist must remain hidden. All writes are rollback-only.
select set_config('earvins.privacy_actor',(select user_id::text from public.user_roles where role='developer'and is_active limit 1),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('earvins.privacy_actor'),'role','authenticated','aal','aal2')::text,true);
set local role authenticated;
select set_config('earvins.privacy_product',public.create_product_draft('bbbb0012-0000-4000-8000-000000000099',jsonb_build_object('name','LOCAL privacy-only rollback draft','description','','categoryId',(select id from public.categories where is_active limit 1),'sectionId',(select id from public.menu_sections where is_active limit 1),'basePrice',1,'sizes','[]'::jsonb,'sweetness','[]'::jsonb,'imageAlt','Fixture'))->>'productId',true);
reset role;
update public.products set catalog_review=jsonb_build_object('manifestSha256',repeat('a',64))where id=current_setting('earvins.privacy_product')::uuid;
insert into local_ordering.products(product_id,manifest_sha256)values(current_setting('earvins.privacy_product')::uuid,repeat('a',64));
set local session authorization earvins_local_order_login;
set local role earvins_local_order_server;
select 1/(case when exists(select 1 from jsonb_array_elements(private.local_catalog())p where p->>'id'=current_setting('earvins.privacy_product'))then 0 else 1 end);
reset role;reset session authorization;
do $$begin raise notice 'PASS: registered draft still excluded from restricted LOCAL catalog';end$$;
