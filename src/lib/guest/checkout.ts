import 'server-only';
import {parseOrderItem} from './order-item-input';
import { randomBytes } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { guestConfig, GuestError, type GuestConfig } from './config';
import { guestTransaction } from './database';
import { csrfToken, failure, hashToken, ipHash, jsonBody, metadata, requireCsrf, response, setGuestCookie, uuid } from './security';
import {productionRequest} from '@/lib/deployment/request-context';
import {signalResponse} from '@/lib/order-signals';
import {orderCommitted} from '@/lib/server-order-signals';

function object(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function keys(value: Record<string, unknown>, allowed: string[]) { if (Object.keys(value).some(k => !allowed.includes(k))) throw new GuestError(400, 'INVALID_REQUEST'); }
export async function session(request: NextRequest) {
  let config: GuestConfig | undefined;
  try {
    config = guestConfig(); const token = metadata(request, config, request.method === 'POST');
    if (request.method === 'POST') { const body = await jsonBody(request); if (!object(body) || Object.keys(body).length) throw new GuestError(400, 'INVALID_REQUEST'); }
    if (token) return response({ csrfToken: csrfToken(token), renewed: false });
    if (request.method === 'GET') throw new GuestError(401, 'SESSION_REQUIRED');
    const fresh = randomBytes(32).toString('base64url');
    const expires = await guestTransaction(config, async db => {
      const result = await db.query('select expires_at from private.create_guest_session($1::bytea,$2::bytea,false)', [hashToken(fresh), ipHash(config!)]);
      return new Date(result.rows[0].expires_at);
    },request.signal);
    const res = response({ csrfToken: csrfToken(fresh), expiresAt: expires.toISOString(), renewed: false }, 201);
    setGuestCookie(res, config, fresh, expires); return res;
  } catch (error) { return failure(error, config); }
}

export async function submit(request: NextRequest) {
  let config: GuestConfig | undefined;
  try {
    // Defense in depth even if called outside the Workers route classifier.
    if(guestConfig().production)throw new GuestError(403,'PRODUCTION_CHECKOUT_DISABLED');
    config = guestConfig(); const token = metadata(request, config, true); requireCsrf(request, token);
    const key = request.headers.get('idempotency-key') || ''; if (!uuid.test(key)) throw new GuestError(400, 'IDEMPOTENCY_KEY_REQUIRED');
    const body = await jsonBody(request);
    if (!object(body)) throw new GuestError(400, 'INVALID_REQUEST'); keys(body, ['tableQr', 'items']);
    if (typeof body.tableQr !== 'string' || !uuid.test(body.tableQr) || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) throw new GuestError(400, 'INVALID_REQUEST');
    let items:Record<string,unknown>[];try{items=body.items.map(parseOrderItem);}catch{throw new GuestError(400,'INVALID_REQUEST');}
    const order = await guestTransaction(config, async db => {
      // Both queries share one transaction. Never send the private raw order row.
      const fn=config!.localTest?'private.local_place_order':'private.place_order';
      const created = await db.query(`select id from ${fn}($1::bytea,$2::uuid,$3::uuid,$4::jsonb,$5::bytea,false)`, [hashToken(token), body.tableQr, key, JSON.stringify(items), ipHash(config!)]);
      const read = await db.query('select private.read_guest_order($1::bytea,$2::uuid) as value', [hashToken(token), created.rows[0].id]);
      return read.rows[0].value;
    },request.signal);
    await orderCommitted(order.id);return response({ order }, 200);
  } catch (error) { return failure(error, config); }
}

export async function retrieve(request: NextRequest, id: string) {
  let config: GuestConfig | undefined;
  try {
    config = guestConfig(); const token = metadata(request, config, false);
    if (!token) throw new GuestError(401, 'SESSION_REQUIRED');
    if (!uuid.test(id)) throw new GuestError(400, 'INVALID_REQUEST');
    const order = await guestTransaction(config, async db => {
      const result = await db.query('select private.read_guest_order($1::bytea,$2::uuid) as value', [hashToken(token), id]);
      return result.rows[0].value;
    },request.signal);
    return response({ order });
  } catch (error) {
    // Same response for nonexistent, foreign-owned and expired-session orders.
    if ((error as { code?: string }).code === '42501') return response({ error: 'ORDER_NOT_FOUND' }, 404);
    return failure(error, config);
  }
}

export async function orderEvents(request:NextRequest,id:string){
 let config:GuestConfig|undefined;
 try{config=guestConfig();const token=metadata(request,config,false);if(!token)throw new GuestError(401,'SESSION_REQUIRED');if(!uuid.test(id))throw new GuestError(400,'INVALID_REQUEST');
  await guestTransaction(config,async db=>{await db.query('select private.read_guest_order($1::bytea,$2::uuid) as value',[hashToken(token),id]);},request.signal);
  return signalResponse(productionRequest()?.orderSignals,request,'order',id);
 }catch(error){if((error as{code?:string}).code==='42501')return response({error:'ORDER_NOT_FOUND'},404);return failure(error,config);}
}
