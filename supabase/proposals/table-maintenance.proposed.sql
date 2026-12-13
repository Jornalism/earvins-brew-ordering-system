-- REVIEW ONLY. Never auto-loaded or applied by application startup.
-- Separate hosted approval and current owner/ACL/policy readback are mandatory.
begin;
set local lock_timeout='2s';
set local statement_timeout='8s';
do $$
declare owner_name text; function_owner text; policy_names text[];
begin
 select pg_catalog.pg_get_userbyid(c.relowner) into owner_name from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='cafe_tables' and c.relrowsecurity;
 select pg_catalog.pg_get_userbyid(p.proowner) into function_owner from pg_catalog.pg_proc p where p.oid='private.rotate_table_qr(uuid)'::regprocedure;
 if owner_name is distinct from current_user or function_owner is distinct from current_user then raise exception 'Reviewed table/function owner required' using errcode='42501';end if;
 select array_agg(policyname::text order by policyname) into policy_names from pg_catalog.pg_policies where schemaname='public' and tablename='cafe_tables';
 if policy_names is distinct from array['tables_staff_insert','tables_staff_read','tables_staff_update']::text[] then raise exception 'Table policies changed; review required';end if;
end $$;
alter policy tables_staff_insert on public.cafe_tables with check((select private.is_developer()));
alter policy tables_staff_insert on public.cafe_tables rename to tables_developer_insert;
alter policy tables_staff_update on public.cafe_tables using((select private.is_developer())) with check((select private.is_developer()));
alter policy tables_staff_update on public.cafe_tables rename to tables_developer_update;
revoke delete on public.cafe_tables from public,anon,authenticated;
-- CREATE OR REPLACE preserves the existing owner and ACLs. No broader grants.
create or replace function private.rotate_table_qr(p_table_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if not private.is_developer() then raise exception 'Developer AAL2 required' using errcode='42501';end if;
 update public.cafe_tables set qr_identifier=gen_random_uuid() where id=p_table_id returning qr_identifier into v;
 if not found then raise exception 'Unknown table' using errcode='22023';end if;
 return v;
end $$;
commit;
