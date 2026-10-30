-- Explicitly approved for LOCAL validation only. Hosted execution requires approval.
begin;
-- CREATE OR REPLACE preserves the existing owner, ACL, signature and callers.
-- Read current Auth state, never a browser-editable claim or cached account flag.
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(auth.jwt()->>'aal','aal1')='aal2' and exists (
    select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=auth.uid() and r.is_active
      and r.role in ('cafe_admin','developer')
      and not coalesce(u.is_anonymous,false)
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
  );
$$;
-- is_developer/can_cancel_paid/can_record_refund and all staff RLS/RPC/Storage
-- predicates delegate to this function. No new grants, policies or bypasses.
commit;
