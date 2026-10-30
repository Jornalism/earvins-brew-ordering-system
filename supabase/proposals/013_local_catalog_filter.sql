-- PROPOSAL ONLY. LOCAL overlay after approved 013. No new grants/registration.
begin;
create or replace function private.local_catalog()returns jsonb language plpgsql
stable security definer set search_path='' as $$
begin
 if not private.local_order_capability()then raise exception 'Local capability required'using errcode='42501';end if;
 return(select coalesce(jsonb_agg(item order by n),'[]')
 from jsonb_array_elements(private.local_catalog_before_drafts())with ordinality t(item,n)
 join public.products p on p.id=(item->>'id')::uuid
 where private.customer_product_visible(p.id));
end$$;
commit;
