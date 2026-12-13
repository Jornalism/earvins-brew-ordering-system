-- LOCAL-ONLY runtime addition. Not a production migration or connection tool.
-- Apply only after the reviewed local foundation and selector schema in a
-- separately admitted disposable/local environment. The loader verifies bytes.
do $$begin
 if pg_catalog.inet_server_addr()is not null then raise exception 'Local Unix-socket preparation required'using errcode='42501';end if;
 if pg_catalog.to_regclass('local_ordering.products')is null or
    pg_catalog.to_regprocedure('private.local_order_capability()')is null or
    pg_catalog.to_regrole('earvins_local_order_server')is null then
  raise exception 'Reviewed local capability foundation required'using errcode='42501';end if;
end$$;

create or replace function private.local_catalog()returns jsonb
language plpgsql stable security definer set search_path=''as $$
begin
 if not private.local_order_capability()then raise exception 'Local capability required'using errcode='42501';end if;
 return(select coalesce(jsonb_agg(x),'[]'::jsonb)
  from jsonb_array_elements(private.read_customer_catalog()->'products')x
  join local_ordering.products a on a.product_id=(x->>'id')::uuid
  join public.products p on p.id=a.product_id
  where a.manifest_sha256=p.catalog_review->>'manifestSha256');
end$$;
revoke all on function private.local_catalog()from public,anon,authenticated,service_role,earvins_guest_server,earvins_maintenance,earvins_local_order_server;
grant execute on function private.local_catalog()to earvins_local_order_server;
