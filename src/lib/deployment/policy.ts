// Pure policy: safe to test without secrets, network or database access.
export type RuntimeEnv = Readonly<Record<string, string | undefined>>;

export function productionEnvelopeRequired(env: RuntimeEnv): boolean {
  // NODE_ENV=production also runs the supported LOCAL Next.js build. It must
  // not, by itself, switch the café's local database or authentication mode.
  return (env.EARVINS_RUNTIME !== undefined && env.EARVINS_RUNTIME !== 'local') ||
    !!env.CLOUDFLARE_ACCOUNT_ID || env.EARVINS_RELEASE_ARTIFACT === '1';
}

export function preparationResponse(): Response {
  // Deliberately no activation flag in Phase 6B. Neither a forged header nor
  // setting PUBLIC_CHECKOUT_ENABLED can authorize production orders.
  return Response.json({error: 'PRIVATE_DEPLOYMENT_NOT_READY'}, {status: 503, headers: {
    'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow', 'Retry-After': '300',
  }});
}

/** Drain only a tiny bounded body before rejecting. This avoids an unread-body
 * connection reset in the LOCAL proxy transport; never buffers upload payloads
 * or lets a slow sender hold the closed preparation entry indefinitely. */
export async function rejectPreparationRequest(request: Request): Promise<Response> {
  const reader = request.body?.getReader();
  if (!reader) return preparationResponse();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const drain = (async () => {
    let size = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) return;
      size += value.length;
      if (size > 8192) return;
    }
  })();
  try { await Promise.race([drain, new Promise<void>(resolve => { timer = setTimeout(resolve, 250); })]); }
  catch { /* Rejection is unchanged; never log body contents or transport errors. */ }
  finally { if (timer) clearTimeout(timer); void reader.cancel().catch(() => {}); }
  return preparationResponse();
}
