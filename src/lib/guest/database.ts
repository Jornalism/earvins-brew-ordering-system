import 'server-only';
import { Pool, type PoolClient } from 'pg';
import { GuestError, type GuestConfig } from './config';

// Numbers only survive requests: no sockets, timers or waiting promises are shared.
// This is per isolate/process admission, NOT a distributed connection budget.
let active = 0;

export async function guestTransaction<T>(config: GuestConfig, fn: (db: PoolClient) => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted || active >= 4) throw new GuestError(503, 'BACKEND_UNAVAILABLE');
  active++;
  const requestPool = new Pool({connectionString:config.databaseUrl,max:1,idleTimeoutMillis:0,
    connectionTimeoutMillis:2000,query_timeout:6000,application_name:config.production?'earvins-guest-http':'earvins-local-guest-http',
    ...(config.production?{ssl:{rejectUnauthorized:true,servername:config.poolerHost}}:{})});
  requestPool.on('error',()=>{ /* Never log connection details. */ });
  let db: PoolClient | undefined;
  let released = false;
  let broken = false;
  const connectionError = () => { broken = true; };
  const abort = () => {broken=true;if(db&&!released){released=true;db.release(true);}};
  const deadline=setTimeout(abort,10000);
  signal?.addEventListener('abort',abort,{once:true});
  try {
    db=await requestPool.connect();
    db.on('error',connectionError);
    if(broken||signal?.aborted)throw new GuestError(503,'BACKEND_UNAVAILABLE');
    await db.query('BEGIN');
    const scoped=config.localTest?'earvins_local_order_server':'earvins_guest_server';
    const login=config.production?config.databaseLogin:config.localTest?'earvins_local_order_login':'earvins_guest_login_local';
    const audit = await db.query(`select session_user as login,
      (select rolcanlogin from pg_roles where rolname=session_user) as login_enabled,
      (select bool_or(rolsuper or rolcreatedb or rolcreaterole or rolbypassrls or rolreplication)
        from pg_roles where rolname in(session_user,$1)) as elevated,
      (select count(*)::int from pg_roles where rolname not in(session_user,$1)
        and pg_has_role(session_user,oid,'SET')) as extra_roles,
      (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname in('public','private','auth','storage','vault') and c.relkind in('r','p','v','m','S')
        and (has_table_privilege(session_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or has_table_privilege($1,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))) as table_grants,
      (select array_agg(n.nspname||'.'||p.proname order by p.proname) from pg_proc p
        join pg_namespace n on n.oid=p.pronamespace where n.nspname not in('pg_catalog','information_schema')
        and has_schema_privilege($1,n.oid,'USAGE')
        and has_function_privilege($1,p.oid,'EXECUTE')
        -- Supabase's preexisting DDL event trigger is not SQL-callable. Exempt
        -- only the retained, verified definition; provider drift fails closed.
        and not coalesce((n.nspname='public' and p.proname='rls_auto_enable' and p.pronargs=0
          and p.prokind='f' and p.prorettype='pg_catalog.event_trigger'::regtype
          and pg_get_userbyid(p.proowner)='postgres' and p.prosecdef
          and p.proconfig=array['search_path=pg_catalog']::text[]
          and encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')=
            'b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4'),false)) as functions`,[scoped]);
    const row = audit.rows[0];
    const functions=config.production?['private.create_guest_session','private.place_order','private.read_customer_catalog','private.read_guest_order','private.resolve_table_qr']:config.localTest?['private.create_guest_session','private.local_catalog','private.local_place_order','private.local_resolve_table','private.read_guest_order']:['private.create_guest_session', 'private.place_order', 'private.read_guest_order'];
    if (row.login !== login || !row.login_enabled || row.elevated || row.extra_roles || row.table_grants ||
      JSON.stringify(row.functions) !== JSON.stringify(functions)) {
      throw new GuestError(503, 'BACKEND_UNAVAILABLE');
    }
    await db.query(`SET LOCAL ROLE ${scoped}`);
    await db.query("SET LOCAL statement_timeout = '5s'");
    await db.query("SET LOCAL lock_timeout = '2s'");
    const result = await fn(db);
    if(broken||signal?.aborted)throw new GuestError(503,'BACKEND_UNAVAILABLE');
    // A disconnect during COMMIT is ambiguous: caller must retry the same
    // persisted idempotency key, never synthesize another order.
    await db.query('COMMIT');
    return result;
  } catch (error) {
    if(db&&!released)try { await db.query('ROLLBACK'); } catch { broken = true; }
    throw error;
  } finally {
    clearTimeout(deadline);signal?.removeEventListener('abort',abort);
    if(db){db.removeListener('error',connectionError);if(!released)db.release(broken);}
    try{await requestPool.end();}finally{active--;}
  }
}
