-- PROPOSAL ONLY. Separate hosted account/role approval required.
-- Create/confirm the intended hosted Auth identity privately in Dashboard first.
-- Supply only its verified UUID as psql variable developer_user_id; no password.
begin;
select set_config('earvins.provision_user', :'developer_user_id', true);
do $$declare target uuid:=current_setting('earvins.provision_user')::uuid;begin
 if current_user<>'postgres'or current_database()<>'postgres'then raise exception 'Wrong operator';end if;
 if not exists(select 1 from supabase_migrations.schema_migrations where version='20261021001400')then raise exception '014 verification required';end if;
 if not exists(select 1 from auth.users where id=target and not coalesce(is_anonymous,false)and deleted_at is null and(banned_until is null or banned_until<=clock_timestamp())and email_confirmed_at is not null)then raise exception 'Verified active hosted identity required';end if;
 if exists(select 1 from public.user_roles where user_id=target)then raise exception 'Existing assignment: review; do not overwrite';end if;
 insert into public.user_roles(user_id,role,is_active)values(target,'developer',true);
end$$;
commit;
-- Does not enroll, reset or bypass MFA. Privileged operations still require AAL2.
