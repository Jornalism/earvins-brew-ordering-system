-- Approved LOCAL application only. Hosted execution requires separate approval.
begin;
create table private.menu_section_removal_audit(
 id uuid primary key default gen_random_uuid(),
 section_id uuid not null unique,
 actor_id uuid not null references auth.users(id) on delete restrict,
 confirmed_name text not null,
 deleted_row jsonb not null,
 reason text not null,
 removed_at timestamptz not null default clock_timestamp()
);
alter table private.menu_section_removal_audit enable row level security;
revoke all on private.menu_section_removal_audit from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='earvins_local_order_server') then
  execute 'revoke all on private.menu_section_removal_audit from earvins_local_order_server';
 end if;
end $optional_local_role$;

-- Privileged READ helper only: expose no retained records, and fail closed on
-- references or dependencies outside the reviewed application schemas.
create function private.check_menu_section_removal(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r record; referenced boolean;
begin
 perform private.lock_catalog_developer();
 if exists(select 1 from public.products where menu_section_id=p_id) then
  raise exception 'Category contains products, including archived products. Move them explicitly or keep this category.' using errcode='55000';
 end if;
 if exists(select 1 from pg_catalog.pg_constraint c join pg_catalog.pg_class t on t.oid=c.conrelid join pg_catalog.pg_namespace n on n.oid=t.relnamespace where c.contype='f'and c.confrelid='public.menu_sections'::regclass and n.nspname not in('public','private','local_ordering')) then
  raise exception 'Category dependency inventory requires review' using errcode='55000';
 end if;
 for r in select n.nspname,t.relname from pg_catalog.pg_class t join pg_catalog.pg_namespace n on n.oid=t.relnamespace where t.relkind in('r','p')and n.nspname in('public','private','local_ordering')and t.oid<>'public.menu_sections'::regclass loop
  execute pg_catalog.format('select exists(select 1 from %I.%I x where pg_catalog.strpos(pg_catalog.to_jsonb(x)::text,$1)>0)',r.nspname,r.relname)into referenced using p_id::text;
  if referenced then raise exception 'Category is referenced by retained data. Keep this category.' using errcode='55000';end if;
 end loop;
end $$;
revoke all on function private.check_menu_section_removal(uuid) from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='earvins_local_order_server') then
  execute 'revoke all on function private.check_menu_section_removal(uuid) from earvins_local_order_server';
 end if;
end $optional_local_role$;
grant execute on function private.check_menu_section_removal(uuid)to authenticated;

create function private.guard_menu_section_removal()returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 perform private.lock_catalog_developer();
 if pg_catalog.current_setting('earvins.remove_section_id',true)is distinct from old.id::text or
    pg_catalog.current_setting('earvins.remove_section_name',true)is distinct from old.name or
    pg_catalog.current_setting('earvins.remove_section_version',true)is distinct from old.updated_at::text then
  raise exception 'Exact category confirmation required through removal RPC' using errcode='42501';
 end if;
 perform private.check_menu_section_removal(old.id);
 return old;
end $$;
revoke all on function private.guard_menu_section_removal()from public,anon,authenticated,service_role;
create trigger guarded_menu_section_removal before delete on public.menu_sections for each row execute function private.guard_menu_section_removal();

-- Audit-only privileged INSERT. This trigger cannot delete or edit application
-- data, and no browser role can forge, update or erase the audit table.
create function private.record_menu_section_removal()returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform private.lock_catalog_developer();
 insert into private.menu_section_removal_audit(section_id,actor_id,confirmed_name,deleted_row,reason)
 values(old.id,auth.uid(),old.name,to_jsonb(old),'Developer removed unused category after exact-name confirmation');
 return old;
end $$;
revoke all on function private.record_menu_section_removal()from public,anon,authenticated,service_role;
create trigger record_menu_section_removal after delete on public.menu_sections for each row execute function private.record_menu_section_removal();

create function private.prevent_removed_section_id_reuse()returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from private.menu_section_removal_audit where section_id=new.id)then raise exception 'Removed category identifier cannot be reused' using errcode='55000';end if;
 return new;
end $$;
revoke all on function private.prevent_removed_section_id_reuse()from public,anon,authenticated,service_role;
create trigger prevent_removed_section_id_reuse before insert on public.menu_sections for each row execute function private.prevent_removed_section_id_reuse();

-- Direct REST DELETE sees no eligible row; only the guarded, transaction-local
-- RPC context enables the Developer policy. BEFORE DELETE still enforces it.
grant delete on public.menu_sections to authenticated;
create policy menu_sections_guarded_delete on public.menu_sections for delete to authenticated
using((select private.is_developer())and id::text=pg_catalog.current_setting('earvins.remove_section_id',true));
create function public.remove_unused_menu_section(p_id uuid,p_expected_updated_at timestamptz,p_confirm_name text)returns jsonb
language plpgsql security invoker set search_path='' as $$
declare target public.menu_sections;
begin
 perform private.lock_catalog_developer();
 perform pg_catalog.set_config('lock_timeout','3s',true);
 select * into target from public.menu_sections where id=p_id for update;
 if not found or p_expected_updated_at is null or target.updated_at<>p_expected_updated_at then raise exception 'Category changed. Refresh and review.' using errcode='40001';end if;
 if p_confirm_name is null or p_confirm_name<>target.name then raise exception 'Type the exact category name' using errcode='22023';end if;
 perform private.check_menu_section_removal(target.id);
 perform pg_catalog.set_config('earvins.remove_section_id',target.id::text,true);
 perform pg_catalog.set_config('earvins.remove_section_name',target.name,true);
 perform pg_catalog.set_config('earvins.remove_section_version',target.updated_at::text,true);
 delete from public.menu_sections where id=target.id;
 if not found then raise exception 'Category removal denied' using errcode='42501';end if;
 perform pg_catalog.set_config('earvins.remove_section_id','',true);
 perform pg_catalog.set_config('earvins.remove_section_name','',true);
 perform pg_catalog.set_config('earvins.remove_section_version','',true);
 return jsonb_build_object('removed',true,'id',target.id);
end $$;
revoke all on function public.remove_unused_menu_section(uuid,timestamptz,text) from public,anon,authenticated,service_role,earvins_guest_server;
do $optional_local_role$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='earvins_local_order_server') then
  execute 'revoke all on function public.remove_unused_menu_section(uuid,timestamptz,text) from earvins_local_order_server';
 end if;
end $optional_local_role$;
grant execute on function public.remove_unused_menu_section(uuid,timestamptz,text)to authenticated;
commit;
