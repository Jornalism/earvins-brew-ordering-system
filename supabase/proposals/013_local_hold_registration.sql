-- PROPOSAL ONLY, LOCAL DATA ONLY. Apply only with separately approved 013.
-- Never copy these local identities into hosted provisioning.
begin;
-- Deterministic locking also serializes with checkout's product FOR SHARE locks.
select id from public.products where id in(
 'be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001',
 'f49106e3-72b7-50bd-b7a0-92d6499a8c45','e887c173-01c8-5d37-8ee8-83770c8fec24')order by id for update;
do $$begin
 if current_database()<>'postgres' or not exists(select 1 from pg_roles where rolname='earvins_local_order_login')then
 raise exception 'LOCAL operator prerequisites missing';end if;
 if (select count(*)from public.products where id in(
 'be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001',
 'f49106e3-72b7-50bd-b7a0-92d6499a8c45','e887c173-01c8-5d37-8ee8-83770c8fec24')
 and not is_available and not is_archived and catalog_publication_state='published')<>4 then
 raise exception 'Identity/status conflict: review instead of overwriting';end if;
end$$;
insert into private.product_identity_holds(product_id,reason)values
 ('be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','Owner confirmation required: retained identity hold'),
 ('a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001','Owner confirmation required: retained identity hold'),
 ('f49106e3-72b7-50bd-b7a0-92d6499a8c45','Owner confirmation required: retained identity hold'),
 ('e887c173-01c8-5d37-8ee8-83770c8fec24','Owner confirmation required: retained identity hold')
on conflict(product_id)do nothing;
-- No product IDs, prices, versions, names, photos, options or history changed.
commit;
