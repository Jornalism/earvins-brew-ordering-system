-- Block FUTURE upload delegation only. Already-issued signed upload tokens
-- bypass caller RLS at redemption and retain their own expiry. See runbook.
begin;
do $$ begin
  if to_regprocedure('storage.allow_any_operation(text[])') is null then
    raise exception 'Required Storage operation helper missing; review compatibility';
  end if;
end $$;

-- Restrictive guards intersect with every permissive policy and existing path,
-- MFA, account-state and existing-object checks from 003/004. Unknown/missing
-- operations fail closed. No new table/function grants or privileged bypass.
create policy earvins_image_insert_operation_guard on storage.objects
as restrictive for insert to authenticated
with check (
  bucket_id<>'earvins-product-images'
  or storage.allow_any_operation(array['object.upload','object.upload_update'])
);
create policy earvins_image_update_operation_guard on storage.objects
as restrictive for update to authenticated
using (
  bucket_id<>'earvins-product-images'
  or storage.allow_any_operation(array['object.upload','object.upload_update'])
)
with check (
  bucket_id<>'earvins-product-images'
  or storage.allow_any_operation(array['object.upload','object.upload_update'])
);

-- Intentionally excludes sign_upload_url, upload_signed, copy/move, TUS/S3 and
-- other delegated/unknown write paths. Does not alter SELECT/DELETE, bucket
-- privacy/MIME/size, product creation policies, or historical queue counters.
commit;
