import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { GuestError, type GuestConfig } from './config';
import {productionRequest} from '@/lib/deployment/request-context';

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const hashToken = (token: string) => createHash('sha256').update(Buffer.from(token, 'base64url')).digest();
export const csrfToken = (token: string) => createHmac('sha256', Buffer.from(token, 'base64url')).update('earvins:checkout-csrf:v1').digest('base64url');
export function tokenFrom(request: NextRequest, config: GuestConfig): string | null {
  const values = (request.headers.get('cookie') || '').split(';').map(x => x.trim()).filter(x => x.startsWith(config.cookieName + '='));
  if (values.length > 1) throw new GuestError(400, 'INVALID_COOKIE');
  if (!values.length) return null;
  const value = values[0].slice(config.cookieName.length + 1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(value) || Buffer.from(value, 'base64url').toString('base64url') !== value) {
    throw new GuestError(401, 'SESSION_REQUIRED', true);
  }
  return value;
}

// Local-only single-process ingress protection. DB guest quotas remain authoritative.
// Production ingress/peer admission is performed by the Worker before dispatch.
const state = globalThis as typeof globalThis & { earvinsIngress?: Map<string, { count: number; until: number }> };
function limit(key: string, max: number) {
  const buckets = state.earvinsIngress ||= new Map();
  const now = Date.now();
  for (const [k, value] of buckets) if (value.until <= now) buckets.delete(k);
  const entry = buckets.get(key) || { count: 0, until: now + 60000 };
  if (!buckets.has(key) && buckets.size >= 2048) throw new GuestError(503, 'BACKEND_BUSY');
  if (++entry.count > max) throw new GuestError(429, 'REQUEST_LIMIT');
  buckets.set(key, entry);
}
export function ipHash(config: GuestConfig) {
  if(config.production){
    const preview=productionRequest();if(!preview)throw new GuestError(503,'BACKEND_UNAVAILABLE');
    if(preview.config.runtime==='production-public'){
      if(!/^[A-Za-z0-9_-]{43}$/.test(preview.customerIpHash||''))throw new GuestError(503,'BACKEND_UNAVAILABLE');
      return Buffer.from(preview.customerIpHash!,'base64url');
    }
    if(!preview.identity)throw new GuestError(503,'BACKEND_UNAVAILABLE');
    return createHmac('sha256',config.ipKey).update('private-preview:'+preview.identity.subject).digest();
  }
  // The supported launcher binds loopback. Never trust client X-Forwarded-For.
  return createHmac('sha256', config.ipKey).update('local-loopback-peer').digest();
}
export function metadata(request: NextRequest, config: GuestConfig, mutation: boolean) {
  if(!config.production)limit('local-loopback', 180);
  if (request.headers.get('host') !== config.host || request.nextUrl.search) throw new GuestError(403, 'REQUEST_REJECTED');
  const origin = request.headers.get('origin');
  if ((mutation && origin !== config.origin) || (origin !== null && origin !== config.origin)) throw new GuestError(403, 'REQUEST_REJECTED');
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') throw new GuestError(403, 'REQUEST_REJECTED');
  if (mutation && request.headers.get('x-earvins-checkout') !== '1') throw new GuestError(403, 'REQUEST_REJECTED');
  const token = tokenFrom(request, config);
  if (token) limit(hashToken(token).toString('hex'), 60);
  return token;
}
export function requireCsrf(request: NextRequest, token: string | null): asserts token is string {
  if (!token) throw new GuestError(401, 'SESSION_REQUIRED');
  const expected = csrfToken(token), actual = request.headers.get('x-csrf-token') || '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(actual) || !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) throw new GuestError(403, 'REQUEST_REJECTED');
}
export async function jsonBody(request: NextRequest, maxBytes=32768): Promise<unknown> {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') || '') ||
    !['', 'identity'].includes(request.headers.get('content-encoding') || '')) throw new GuestError(415, 'JSON_REQUIRED');
  const length = request.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) throw new GuestError(413, 'REQUEST_TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) throw new GuestError(400, 'INVALID_REQUEST');
  const chunks: Uint8Array[] = []; let size = 0; let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = async () => {
      for (;;) {
        const next = await reader.read(); if (next.done) break;
        size += next.value.length; if (size > maxBytes) throw new GuestError(413, 'REQUEST_TOO_LARGE');
        chunks.push(next.value);
      }
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    };
    return await Promise.race([read(), new Promise((_, reject) => { timer = setTimeout(() => reject(new GuestError(408, 'REQUEST_TIMEOUT')), 5000); })]);
  } catch (error) {
    void reader.cancel().catch(() => {});
    if (error instanceof GuestError) throw error;
    throw new GuestError(400, 'INVALID_REQUEST');
  } finally { clearTimeout(timer); }
}
export function response(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: {
    'Cache-Control': 'private, no-store, max-age=0', Pragma: 'no-cache', Expires: '0', Vary: 'Cookie, Origin',
    'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer',
  } });
}
export function setGuestCookie(res: NextResponse, config: GuestConfig, token: string, expires: Date) {
  res.cookies.set(config.cookieName, token, { httpOnly: true, secure: config.secure, sameSite: 'lax', path: '/',
    expires, maxAge: Math.max(0, Math.floor((expires.getTime() - Date.now()) / 1000)) });
}
export function failure(error: unknown, config?: GuestConfig) {
  let e = error instanceof GuestError ? error : new GuestError(503, 'BACKEND_UNAVAILABLE');
  const db = error as { code?: string; message?: string };
  if (!(error instanceof GuestError)) {
    if (db.code === 'P0001') e = new GuestError(429, 'ORDER_LIMIT_OR_COUNTER_ASSISTANCE');
    if (db.code === '22023') e = new GuestError(db.message === 'Idempotency conflict' ? 409 : 422, db.message === 'Idempotency conflict' ? 'IDEMPOTENCY_CONFLICT' : 'ORDER_REJECTED');
    if (['22P02', '23514'].includes(db.code || '')) e = new GuestError(422, 'ORDER_REJECTED');
    if (db.code === '42501') e = new GuestError(401, 'SESSION_REQUIRED', true);
  }
  const res = response({ error: e.code }, e.status);
  if ([429, 503].includes(e.status)) res.headers.set('Retry-After', e.status === 429 ? '60' : '3');
  if (e.clearCookie && config) setGuestCookie(res, config, '', new Date(0));
  return res;
}
export const methodNotAllowed = () => response({ error: 'METHOD_NOT_ALLOWED' }, 405);
