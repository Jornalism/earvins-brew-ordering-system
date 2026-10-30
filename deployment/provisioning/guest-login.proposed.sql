-- PROPOSAL ONLY. Separate permission/provisioning approval required.
-- Project yzcyhxokibfyprpbkrkv ONLY. No password, account data or LOCAL helpers.
begin;
set local lock_timeout='3s';set local statement_timeout='10s';
do $$begin
 if current_user<>'postgres'or current_database()<>'postgres'then raise exception 'Wrong operator';end if;
 if not exists(select 1 from supabase_migrations.schema_migrations where version='20261021001400')then raise exception '014 verification required';end if;
 if exists(select 1 from pg_roles where rolname='earvins_guest_app')then raise exception 'Login already exists; no overwrite';end if;
 if not exists(select 1 from pg_roles where rolname='earvins_guest_server'and not rolcanlogin and not rolsuper and not rolcreaterole and not rolcreatedb and not rolbypassrls and not rolreplication)then raise exception 'Unsafe scoped role';end if;
end$$;
create role earvins_guest_app login noinherit nosuperuser nocreatedb nocreaterole nobypassrls noreplication connection limit 8 password null;
grant connect on database postgres to earvins_guest_app;
grant earvins_guest_server to earvins_guest_app with admin false,inherit false,set true;
commit;
-- No table grants, schema CREATE, developer membership or service-role access.
-- STOP: cannot password-authenticate until a separately approved private
-- psql \password earvins_guest_app step. Never put a password in SQL.
