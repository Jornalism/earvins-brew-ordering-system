import 'server-only';
import {productionRequest} from '@/lib/deployment/request-context';

export class GuestError extends Error {
  constructor(public status: number, public code: string, public clearCookie = false) {
    super(code);
  }
}
export type GuestConfig = { databaseUrl: string; origin: string; host: string; secure: boolean; cookieName: string; ipKey: Buffer; localTest:boolean; production?:boolean;poolerHost?:string;databaseLogin?:string };

/** Runtime only. Never reads .env.local or loads credentials during next build. */
export function guestConfig(): GuestConfig {
  try {
    const preview=productionRequest();if(preview){const c=preview.config;return{databaseUrl:c.databaseUrl,origin:c.origin,host:new URL(c.origin).host,secure:true,cookieName:'__Host-earvins_guest',ipKey:Buffer.from(c.hmacKey,'base64url'),localTest:false,production:true,poolerHost:c.poolerHost,databaseLogin:c.databaseLogin};}
    // Defense in depth if a route is invoked without the production proxy.
    if ((process.env.EARVINS_RUNTIME && process.env.EARVINS_RUNTIME !== 'local') || process.env.EARVINS_RELEASE_ARTIFACT === '1') throw new Error();
    if (process.env.EARVINS_GUEST_LOCAL_BACKEND !== '1') throw new Error();
    const localTest=process.env.EARVINS_LOCAL_ORDERING==='1';
    if(localTest&&(process.env.VERCEL||process.env.CF_PAGES||process.env.CLOUDFLARE_ACCOUNT_ID))throw new Error();
    const raw = process.env.EARVINS_GUEST_DATABASE_URL;
    const db = new URL(raw || '');
    if (db.protocol !== 'postgresql:' || db.hostname !== '127.0.0.1' || db.port !== '54322' ||
      db.pathname !== '/postgres' || db.username !== (localTest?'earvins_local_order_login':'earvins_guest_login_local') || db.search ||
      !/^[A-Za-z0-9_-]{64}$/.test(decodeURIComponent(db.password))) throw new Error();
    const origin = new URL(process.env.EARVINS_GUEST_ORIGIN || '');
    if (!['localhost', '127.0.0.1'].includes(origin.hostname) || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash || !['http:', 'https:'].includes(origin.protocol)) throw new Error();
    const secure = origin.protocol === 'https:';
    if (!secure && process.env.EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP !== '1') throw new Error();
    const key = process.env.EARVINS_GUEST_IP_HMAC_KEY || '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error();
    return { databaseUrl: raw!, origin: origin.origin, host: origin.host, secure,
      cookieName: localTest?(secure?'__Host-earvins_local_guest':'earvins_local_guest'):(secure ? '__Host-earvins_guest' : 'earvins_guest_dev'), ipKey: Buffer.from(key, 'base64url'),localTest };
  } catch {
    throw new GuestError(503, 'BACKEND_UNAVAILABLE');
  }
}
