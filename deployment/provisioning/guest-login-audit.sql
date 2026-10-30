-- Read-only operator audit after separately approved provisioning.
begin transaction read only;
select rolname,rolcanlogin,rolinherit,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolreplication,rolconnlimit from pg_roles where rolname in('earvins_guest_app','earvins_guest_server');
select parent.rolname,m.admin_option,m.inherit_option,m.set_option from pg_auth_members m join pg_roles parent on parent.oid=m.roleid where m.member='earvins_guest_app'::regrole;
select n.nspname,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private','auth','storage','vault')and c.relkind in('r','p','v','m','S')and(has_table_privilege('earvins_guest_app',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')or has_table_privilege('earvins_guest_server',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'));
select rolname from pg_roles where rolname not in('earvins_guest_app','earvins_guest_server')and pg_has_role('earvins_guest_app',oid,'SET');
select nspname from pg_namespace where nspname not like 'pg_temp_%'and nspname not like 'pg_toast_temp_%'and(has_schema_privilege('earvins_guest_app',oid,'CREATE')or has_schema_privilege('earvins_guest_server',oid,'CREATE'));
select defaclrole::regrole,defaclnamespace::regnamespace,defaclobjtype,defaclacl from pg_default_acl;
select has_database_privilege('earvins_guest_app','postgres','CONNECT')as can_connect,has_database_privilege('earvins_guest_app','postgres','TEMP')as effective_temp;
-- Review inherited PUBLIC privileges. Do not globally revoke managed defaults
-- or grant extra permissions automatically to make this audit pass.
rollback;
