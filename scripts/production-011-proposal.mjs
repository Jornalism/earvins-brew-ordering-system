// Pure SQL generation only: no connection, execution, role creation or grants.
export function production011Proposal(source) {
  const targets = [
    'private.menu_section_removal_audit',
    'function private.check_menu_section_removal(uuid)',
    'function public.remove_unused_menu_section(uuid,timestamptz,text)',
  ];
  let sql = source;
  for (const target of targets) {
    const clause = `revoke all on ${target} from public,anon,authenticated,service_role,earvins_guest_server,earvins_local_order_server;`;
    const compact = clause.replace(') from ', ')from ');
    const matched = sql.includes(clause) ? clause : compact;
    if (sql.split(matched).length !== 2) throw Error('Migration 011 source changed: review required');
    const normal = clause.replace(',earvins_local_order_server', '');
    const optional = `do $optional_local_role$ begin\n if exists(select 1 from pg_catalog.pg_roles where rolname='earvins_local_order_server') then\n  execute 'revoke all on ${target} from earvins_local_order_server';\n end if;\nend $optional_local_role$;`;
    sql = sql.replace(matched, normal + '\n' + optional);
  }
  return sql;
}
