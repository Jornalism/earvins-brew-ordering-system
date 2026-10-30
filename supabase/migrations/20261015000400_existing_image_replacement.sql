-- Additive correction for Storage API INSERT/upsert authorization on replacement.
-- Does not grant product creation, image-slot creation, arbitrary paths or DELETE.
begin;

-- Roles/MFA are checked live by image_writable -> is_staff. Also reject disabled
-- Auth users even when they still hold an otherwise unexpired signed JWT.
create function private.image_write_staff(p_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.image_writable(p_name) and exists (
    select 1 from auth.users u where u.id=auth.uid()
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
  );
$$;
revoke all on function private.image_write_staff(text)
  from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance;
grant execute on function private.image_write_staff(text) to authenticated;

-- Both permissive and restrictive policies must admit the narrowly scoped
-- replacement. A staff INSERT/upsert is eligible only if that exact bucket/name
-- ALREADY exists. Metadata must map it to an existing product's fixed main.webp
-- slot. Developers retain initial-upload access to valid, pre-created slots.
alter policy earvins_image_insert on storage.objects
with check (
  bucket_id='earvins-product-images'
  and private.image_write_staff(name)
  and (private.is_developer() or private.image_object_exists(name))
);
alter policy earvins_image_insert_guard on storage.objects
with check (
  bucket_id<>'earvins-product-images'
  or (private.image_write_staff(name)
    and (private.is_developer() or private.image_object_exists(name)))
);

-- Keep existing-object-only UPDATE checks, adding the same live account check.
alter policy earvins_image_update on storage.objects
using(bucket_id='earvins-product-images' and private.image_write_staff(name))
with check(bucket_id='earvins-product-images' and private.image_write_staff(name)
  and private.image_object_exists(name));
alter policy earvins_image_update_guard on storage.objects
using(bucket_id<>'earvins-product-images' or private.image_write_staff(name))
with check(bucket_id<>'earvins-product-images' or
  (private.image_write_staff(name) and private.image_object_exists(name)));

-- No bucket settings, SELECT/DELETE policies, catalog policies, table grants or
-- historical migrations are changed. No service-role bypass is introduced.
commit;
