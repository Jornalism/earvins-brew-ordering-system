-- LOCAL overlay only. No added login or table access.
begin;
alter function private.local_catalog() rename to local_catalog_before_sections;
revoke all on function private.local_catalog_before_sections() from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;
create function private.local_catalog() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.local_order_capability() then raise exception 'Local capability required' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(item||jsonb_build_object('menuSectionId',s.id,'menuSection',s.name) order by s.sort_order,p.name,p.id),'[]')
 from jsonb_array_elements(private.local_catalog_before_sections())item
 join public.products p on p.id=(item->>'id')::uuid
 left join public.menu_sections s on s.id=p.menu_section_id and s.is_active);
end $$;
revoke all on function private.local_catalog() from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;
grant execute on function private.local_catalog() to earvins_local_order_server;
commit;
