-- LOCAL-only read restriction. No publication, registration, new login or table grant.
begin;
alter function private.local_catalog() rename to local_catalog_before_drafts;
revoke all on function private.local_catalog_before_drafts() from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;
create function private.local_catalog()returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.local_order_capability()then raise exception 'Local capability required'using errcode='42501';end if;
 return(select coalesce(jsonb_agg(item order by n),'[]')from jsonb_array_elements(private.local_catalog_before_drafts())with ordinality t(item,n)
 join public.products p on p.id=(item->>'id')::uuid where p.catalog_publication_state='published');
end$$;
revoke all on function private.local_catalog()from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;
grant execute on function private.local_catalog()to earvins_local_order_server;
commit;
