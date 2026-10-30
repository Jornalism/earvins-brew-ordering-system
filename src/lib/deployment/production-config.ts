import 'server-only';
import type {PoolConfig} from 'pg';
import type {RuntimeEnv} from './policy';

const localFlags = ['EARVINS_LOCAL_ORDERING', 'EARVINS_GUEST_LOCAL_BACKEND',
  'EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP', 'EARVINS_LOCAL_ANON_KEY', 'EARVINS_GUEST_TEST_DIST'];
const required = (env: RuntimeEnv, name: string) => {
  const value = env[name];
  if (!value || value !== value.trim() || /[\s\\]/.test(value) || /YOUR_|REPLACE_|<|>/i.test(value)) throw Error();
  return value;
};

/** Preparation contract only. Not connected to guest/admin routes until their
 * hosted catalog permissions and private access gates are separately approved.
 * Reads at request time, never at module initialization or build time. */
export function productionConfig(env: RuntimeEnv = process.env) {
  try {
    if (!['production-private','production-public'].includes(env.EARVINS_RUNTIME||'') || env.EARVINS_PUBLIC_CHECKOUT !== 'disabled') throw Error();
    if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || env.PGSSLMODE === 'disable') throw Error();
    if (localFlags.some(name => env[name] !== undefined)) throw Error();
    if (Object.keys(env).some(name => name.startsWith('NEXT_PUBLIC_') && /DATABASE|PASSWORD|SECRET|SERVICE_ROLE|HMAC/.test(name))) throw Error();
    const project = required(env, 'EARVINS_SUPABASE_PROJECT_REF');
    if (!/^[a-z0-9]{20}$/.test(project)) throw Error();
    const origin = new URL(required(env, 'EARVINS_CANONICAL_ORIGIN'));
    if (origin.protocol !== 'https:' || origin.username || origin.password || origin.port || origin.pathname !== '/' || origin.search || origin.hash || !origin.hostname.endsWith('.workers.dev')) throw Error();
    const api = new URL(required(env, 'EARVINS_SUPABASE_URL'));
    if (api.origin !== `https://${project}.supabase.co` || api.pathname !== '/' || api.search || api.hash || api.username || api.password) throw Error();
    const publishableKey = required(env, 'EARVINS_SUPABASE_PUBLISHABLE_KEY');
    if (!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(publishableKey)) throw Error();
    const poolerHost = required(env, 'EARVINS_SUPABASE_POOLER_HOST');
    if (!/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(poolerHost)) throw Error();
    const raw = required(env, 'EARVINS_GUEST_DATABASE_URL'), db = new URL(raw);
    // Fixed intended login, exact configured pooler host, transaction port.
    // No sslmode/connection query parameters may override the TLS contract.
    if (db.protocol !== 'postgresql:' || db.hostname !== poolerHost || db.port !== '6543' || db.pathname !== '/postgres' || db.search || db.hash || decodeURIComponent(db.username) !== `earvins_guest_app.${project}` || decodeURIComponent(db.password).length < 32) throw Error();
    const hmacKey = required(env, 'EARVINS_GUEST_IP_HMAC_KEY');
    if (!/^[A-Za-z0-9_-]{43}$/.test(hmacKey)) throw Error();
    const developerId=required(env,'EARVINS_DEVELOPER_SUPABASE_ID');
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(developerId))throw Error();
    return {origin: origin.origin, apiUrl: api.origin, publishableKey, databaseUrl: raw,
      poolerHost, databaseLogin: 'earvins_guest_app', databaseRole: 'earvins_guest_server',
      hmacKey,developerId,runtime:env.EARVINS_RUNTIME as 'production-private'|'production-public', secureCookies: true as const, checkoutEnabled: false as const};
  } catch { throw new Error('PRODUCTION_CONFIGURATION_NOT_READY'); }
}

/** No connection is opened here. Native Workers trust/hostname checks must also
 * pass real hosted positive/negative TLS tests before this can be activated. */
export function productionDatabaseOptions(config: ReturnType<typeof productionConfig>): PoolConfig {
  return {connectionString: config.databaseUrl, ssl: {rejectUnauthorized: true, servername: config.poolerHost},
    max: 1, idleTimeoutMillis: 0, connectionTimeoutMillis: 2000, query_timeout: 6000,
    application_name: 'earvins-guest-http'};
}
