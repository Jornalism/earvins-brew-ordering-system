// LOCAL ONLY: never loads .env, accepts no remote URL, and never prints credentials.
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID, createHash, createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const ROOT = new URL('../', import.meta.url);
const DB = 'supabase_db_Earvins-Brew-Website';
const BASE = 'http://127.0.0.1:54321';
const BUCKET = 'earvins-product-images';
const results = [];
const accounts = [];
const guestIds = [];
const guestIpHashes = [];
const category = randomUUID();
const table = randomUUID();
const extraTables = [];
const product = randomUUID();
const path = `products/${product}/main.webp`;
const cleanupPaths = new Set([path]);
const tag = `integration-${randomUUID()}`;
let service, anonKey, settings, imageCreated = false, fixturesStarted = false;
const q = value => `'${String(value).replaceAll("'", "''")}'`;
const hash = value => createHash('sha256').update(value).digest('hex');
const bytea = value => `decode(${q(value)},'hex')`;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function assert(ok) { if (!ok) throw new Error('assertion'); }
function run(command, args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(command, args, { cwd: ROOT, env: { ...process.env, DO_NOT_TRACK: '1' }, windowsHide: true });
    let stdout = '', stderr = '';
    p.stdout.on('data', x => { stdout += x; });
    p.stderr.on('data', x => { stderr += x; });
    p.on('error', () => reject(new Error('process-start')));
    p.on('close', code => code === 0 ? resolve(stdout) : reject(Object.assign(new Error('process-failure'), { code: stderr.match(/ERROR:\s+([0-9A-Z]{5})/)?.[1] || `exit-${code}` })));
    p.stdin.end(input);
  });
}
async function sql(text) {
  const out = await run('docker', ['exec', '-i', DB, 'psql', '-X', '-U', 'supabase_admin', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'], `set statement_timeout='20s';\n${text}`);
  return out.trim().split('\n').filter(Boolean);
}
async function json(text) { const lines = await sql(text); return JSON.parse(lines.at(-1)); }
async function asGuest(guest, statement) { return json(`begin; set local role earvins_guest_server; ${statement}; commit;`); }
async function test(label, fn) {
  try { await fn(); results.push({ label, result: 'PASS' }); console.log(`PASS ${label}`); }
  catch (error) { results.push({ label, result: 'FAIL', code: error.code || error.status || 'assertion' }); console.log(`FAIL ${label} (${error.code || error.status || 'assertion'})`); }
}
async function rejected(fn, code) { try { await fn(); } catch (error) { if (code) assert(error.code === code); return; } throw new Error('expected-rejection'); }
function ok(response) { if (response.error) throw Object.assign(new Error('api-error'), { code: response.error.code || response.error.statusCode, status: response.status }); return response.data; }
function denied(response) { assert(response.error); }
function client(key) { return createClient(BASE, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }); }
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const char of secret.toUpperCase().replaceAll('=', '')) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  const key = Buffer.from((bits.match(/.{8}/g) || []).map(x => parseInt(x, 2)));
  const count = Buffer.alloc(8); count.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(count).digest(); const offset = digest.at(-1) & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
}
async function apiRequest(route, token, options = {}) {
  const response = await fetch(`${BASE}${route}`, { ...options, signal: AbortSignal.timeout(20000), redirect: 'error', headers: { apikey: anonKey, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  return response;
}
async function newGuest() {
  const token = randomBytes(32); const tokenHash = hash(token); token.fill(0);
  const ipHash = hash(randomBytes(32));
  guestIpHashes.push(ipHash);
  const session = await asGuest(null, `select row_to_json(s) from private.create_guest_session(${bytea(tokenHash)},${bytea(ipHash)}) s`);
  guestIds.push(session.session_id); return { tokenHash, ipHash, id: session.session_id };
}
function orderSQL(guest, key, qr, items) {
  return `select row_to_json(o) from private.place_order(${bytea(guest.tokenHash)},${q(qr)}::uuid,${q(key)}::uuid,${q(JSON.stringify(items))}::jsonb,${bytea(guest.ipHash)}) o`;
}
async function place(guest, key, qr, items = [{ product_id: product, quantity: 1 }]) { return asGuest(guest, orderSQL(guest, key, qr, items)); }
const tinyWebp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');

try {
  assert(new URL(BASE).hostname === '127.0.0.1');
  const context = JSON.parse(await run('docker', ['context', 'inspect']));
  assert(context[0].Endpoints.docker.Host.startsWith('npipe:'));
  const inspect = JSON.parse(await run('docker', ['inspect', DB]));
  assert(inspect[0].State.Running && inspect[0].Name === `/${DB}`);
  const statusText = await run(process.execPath, ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json']);
  const status = JSON.parse(statusText.slice(statusText.indexOf('{')));
  assert(new URL(status.API_URL).hostname === '127.0.0.1');
  anonKey = status.ANON_KEY || status.PUBLISHABLE_KEY;
  const serviceKey = status.SERVICE_ROLE_KEY || status.SECRET_KEY;
  assert(anonKey && serviceKey); service = client(serviceKey);
  const anon = client(anonKey);
  settings = await json('select row_to_json(s) from private.security_settings s;');
  // Exact fixture identifiers are retained in memory; no secret-containing files.
  for (const role of ['developer', 'cafe_admin', 'unprivileged']) {
    const email = `${tag}-${role}@example.test`, password = randomBytes(24).toString('base64url');
    const user = ok(await service.auth.admin.createUser({ email, password, email_confirm: true })).user;
    const account = { id: user.id, role, client: client(anonKey) }; accounts.push(account);
    if (role !== 'unprivileged') await sql(`insert into public.user_roles(user_id,role) values(${q(user.id)},${q(role)});`);
    await test(`${role}: real password login and AAL1 JWT`, async () => {
      const session = ok(await account.client.auth.signInWithPassword({ email, password })).session;
      assert(JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url')).aal === 'aal1'); account.aal1 = session.access_token;
    });
  }
  const [dev, admin, user] = accounts;
  fixturesStarted = true;
  await sql(`insert into public.categories(id,slug,name) values(${q(category)},${q(tag)},${q(tag)}); insert into public.cafe_tables(id,table_number) select ${q(table)},n from generate_series(9000,9999) n where not exists(select 1 from public.cafe_tables where table_number=n) limit 1;`);
  const qr = await json(`select to_jsonb(qr_identifier) from public.cafe_tables where id=${q(table)};`);
  for (const a of accounts) {
    await test(`${a.role}: product creation denied without MFA`, async () => denied(await a.client.from('products').insert({ id: product, slug: tag, name: tag, category_id: category, base_price: 125 })));
    await test(`${a.role}: real TOTP enroll/challenge/verify and AAL2 JWT`, async () => {
      const enrollment = ok(await a.client.auth.mfa.enroll({ factorType: 'totp', friendlyName: tag }));
      const challenge = ok(await a.client.auth.mfa.challenge({ factorId: enrollment.id }));
      const verified = ok(await a.client.auth.mfa.verify({ factorId: enrollment.id, challengeId: challenge.id, code: totp(enrollment.totp.secret) }));
      assert(JSON.parse(Buffer.from(verified.access_token.split('.')[1], 'base64url')).aal === 'aal2'); a.token = verified.access_token;
    });
  }
  await test('developer AAL2 creates product through Data API', async () => ok(await dev.client.from('products').insert({ id: product, slug: tag, name: tag, category_id: category, base_price: 125 })));
  await test('cafe admin and unprivileged AAL2 cannot create products', async () => {
    for (const a of [admin, user]) denied(await a.client.from('products').insert({ slug: `${tag}-${a.role}`, name: tag, category_id: category, base_price: 1 }));
  });
  await test('admin can edit existing price; unauthorized updates have no effect', async () => {
    ok(await admin.client.from('products').update({ base_price: 126 }).eq('id', product));
    const response = await user.client.from('products').update({ base_price: 1 }).eq('id', product).select();
    assert(response.error || response.data.length === 0);
    assert(await json(`select to_jsonb(base_price) from public.products where id=${q(product)};`) === 126);
    const current=await json(`select jsonb_build_object('revision',price_revision,'approved',price_is_approved) from public.products where id=${q(product)};`);
    assert(!current.approved);
    ok(await admin.client.rpc('approve_product_prices',{p_product_id:product,p_expected_revision:current.revision,p_expected_base_price:126,p_confirm_owner_prices:true,p_reason:'Synthetic local integration fixture owner-price review'}));
  });
  await test('admin product deletion and self-promotion denied', async () => {
    denied(await admin.client.from('products').delete().eq('id', product));
    denied(await user.client.from('user_roles').insert({ user_id: user.id, role: 'developer' }));
  });
  await test('forged JWT and private-schema API access rejected', async () => {
    const forged = dev.token.split('.'); forged[2] = 'invalid';
    assert((await apiRequest('/rest/v1/orders?select=id', forged.join('.'))).status === 401);
    assert((await apiRequest('/rest/v1/orders?select=id', dev.token, { headers: { 'Accept-Profile': 'private' } })).status === 406);
  });
  await test('price approval RPC rejects anonymous, unprivileged and real staff AAL1 JWT',async()=>{
    const revision=await json(`select to_jsonb(price_revision) from public.products where id=${q(product)};`);
    const args={p_product_id:product,p_expected_revision:revision,p_expected_base_price:126,p_confirm_owner_prices:true,p_reason:'Unauthorized price approval test request'};
    denied(await anon.rpc('approve_product_prices',args));denied(await user.client.rpc('approve_product_prices',args));
    const r=await apiRequest('/rest/v1/rpc/approve_product_prices',admin.aal1,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)});assert(r.status===403);
  });
  await test('direct REST cannot set approval/revision/placeholder fields',async()=>{
    for(const fields of [{price_is_approved:true},{price_is_test_placeholder:false},{price_revision:0}])denied(await admin.client.from('products').update(fields).eq('id',product));
  });
  await test('revoked or banned staff cannot invoke approval RPC using existing MFA JWT',async()=>{
    const revision=await json(`select to_jsonb(price_revision) from public.products where id=${q(product)};`),args={p_product_id:product,p_expected_revision:revision,p_expected_base_price:126,p_confirm_owner_prices:true,p_reason:'Revoked staff approval must be rejected'};
    try{await sql(`update public.user_roles set is_active=false where user_id=${q(admin.id)};`);denied(await admin.client.rpc('approve_product_prices',args));}
    finally{await sql(`update public.user_roles set is_active=true where user_id=${q(admin.id)};`);}
    try{await sql(`update auth.users set banned_until=clock_timestamp()+interval '1 day' where id=${q(admin.id)};`);denied(await admin.client.rpc('approve_product_prices',args));}
    finally{await sql(`update auth.users set banned_until=null where id=${q(admin.id)};`);}
  });
  console.log('INFO Guest tests below use protected database functions; Next.js HTTP coverage is a separate suite.');
  const guestA = await newGuest(), guestB = await newGuest();
  let first;
  await test('guest order needs no Auth account; database computes price', async () => { first = await place(guestA, randomUUID(), qr); assert(Number(first.total_amount) === 126); });
  await test('guest ownership isolation and curated response', async () => {
    const response = await asGuest(guestA, `select private.read_guest_order(${bytea(guestA.tokenHash)},${q(first.id)})`);
    assert(response.id === first.id && !JSON.stringify(response).includes(guestA.tokenHash) && !('guest_session_id' in response));
    await rejected(() => asGuest(guestB, `select private.read_guest_order(${bytea(guestB.tokenHash)},${q(first.id)})`), '42501');
  });
  await test('invalid QR and browser price/total fields rejected', async () => {
    await rejected(() => place(guestB, randomUUID(), randomUUID()), '22023');
    for (const field of ['price', 'total']) await rejected(() => place(guestB, randomUUID(), qr, [{ product_id: product, quantity: 1, [field]: 0 }]), '22023');
  });
  await test('anonymous API cannot create orders or change status/queue', async () => {
    denied(await anon.rpc('place_order', {}));
    denied(await anon.from('orders').update({ status: 'Preparing', queue_number: 999 }).eq('id', first.id));
    const r = await user.client.from('orders').select('id'); assert(!r.error && r.data.length === 0);
    denied(await user.client.rpc('transition_order', { p_order_id: first.id, p_expected_status: 'Pending Payment', p_next_status: 'Preparing' }));
  });
  await test('same-key independent concurrent retries produce one order', async () => {
    const key = randomUUID(); const responses = await Promise.all(Array.from({ length: 8 }, () => place(guestB, key, qr)));
    assert(new Set(responses.map(r => r.id)).size === 1);
    assert(await json(`select to_jsonb(count(*)) from private.request_events where guest_session_id=${q(guestB.id)} and kind='order';`) === 1);
  });
  await test('active-unpaid guest limit enforced without consuming retry allowance', async () => {
    const key = randomUUID(); const a = await place(guestA, key, qr); const b = await place(guestA, key, qr); assert(a.id === b.id);
    await rejected(() => place(guestA, randomUUID(), qr), 'P0001');
  });
  await test('eight independent guests receive unique queue numbers concurrently', async () => {
    const guests = await Promise.all(Array.from({ length: 8 }, () => newGuest()));
    const orders = await Promise.all(guests.map(g => place(g, randomUUID(), qr)));
    assert(new Set(orders.map(o => `${o.business_date}:${o.queue_number}`)).size === 8);
  });
  await test('six independent PostgreSQL backends and distinct tables allocate unique queues', async () => {
    const inputs = [];
    for (let i=0;i<6;i++) {
      const id = randomUUID(); extraTables.push(id);
      await sql(`insert into public.cafe_tables(id,table_number) select ${q(id)},n from generate_series(9000,9999) n where not exists(select 1 from public.cafe_tables where table_number=n) limit 1;`);
      inputs.push({ guest: await newGuest(), qr: await json(`select to_jsonb(qr_identifier) from public.cafe_tables where id=${q(id)};`) });
    }
    const responses = await Promise.all(inputs.map(({guest,qr:tableQr}) => asGuest(guest,
      orderSQL(guest,randomUUID(),tableQr,[{product_id:product,quantity:1}]).replace('select row_to_json(o)',"select jsonb_build_object('pid',pg_backend_pid(),'order',to_jsonb(o))"))));
    assert(new Set(responses.map(r=>r.pid)).size===6);
    assert(new Set(responses.map(r=>`${r.order.business_date}:${r.order.queue_number}`)).size===6);
  });
  for (const mode of ['minute', 'hour']) {
    await test(`guest ${mode} new-order allowance enforced (rollback-only)`, async () => {
      const guest = await newGuest();
      const allowed = mode === 'minute' ? 3 : 10;
      const config = (mode === 'minute' ? 'guest_unpaid_limit=100' : 'guest_unpaid_limit=100,guest_per_minute=1000') + ',ip_challenge_per_minute=1000,table_challenge_per_minute=1000';
      const make = key => `perform private.place_order(${bytea(guest.tokenHash)},${q(qr)}::uuid,${key},${q(JSON.stringify([{product_id:product,quantity:1}]))}::jsonb,${bytea(guest.ipHash)});`;
      const response = await json(`begin; update private.security_settings set ${config}; set local role earvins_guest_server;
        do $$ declare blocked boolean:=false; begin for i in 1..${allowed} loop ${make('gen_random_uuid()')} end loop;
        begin ${make('gen_random_uuid()')} exception when sqlstate 'P0001' then blocked:=true; end;
        if not blocked then raise exception 'Expected guest limit'; end if; end $$;
        select to_jsonb(true); rollback;`);
      assert(response);
    });
  }
  await test('expired guest session cannot access existing order (rollback-only)', async () => {
    await rejected(() => json(`begin; update private.guest_sessions set created_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 day' where id=${q(guestA.id)}; set local role earvins_guest_server; select private.read_guest_order(${bytea(guestA.tokenHash)},${q(first.id)}); rollback;`), '42501');
  });
  await test('concurrent product update preserves coherent order snapshots', async () => {
    const g = await newGuest();
    const update = sql(`begin; update public.products set base_price=127 where id=${q(product)}; select pg_sleep(0.6); commit;`);
    await delay(100);let order;
    try{order=await place(g,randomUUID(),qr);}catch(e){assert(e.code==='22023');}await update;
    if(order){const items=await json(`select jsonb_agg(to_jsonb(i)) from public.order_items i where order_id=${q(order.id)};`);assert(Number(order.total_amount)===126&&Number(items[0].unit_price)===126);}
    const revision=await json(`select to_jsonb(price_revision) from public.products where id=${q(product)};`);
    assert(await json(`select to_jsonb(price_is_approved) from public.products where id=${q(product)};`)===false);
    ok(await dev.client.rpc('approve_product_prices',{p_product_id:product,p_expected_revision:revision,p_expected_base_price:127,p_confirm_owner_prices:true,p_reason:'Synthetic local revised fixture owner-price review'}));
  });
  await test('Manila midnight resets to 001 and retains both dates (rollback-only clock)', async () => {
    const result = await json(`begin; create or replace function private.queue_clock() returns timestamptz language sql volatile set search_path='' as $$select current_setting('earvins_test.clock')::timestamptz$$; set local earvins_test.clock='2098-01-01 15:59:59+00'; select * from private.allocate_queue(); set local earvins_test.clock='2098-01-01 16:00:00+00'; select * from private.allocate_queue(); select jsonb_build_object('days',(select count(*) from public.daily_queue_counters where business_date in ('2098-01-01','2098-01-02')),'ones',(select bool_and(last_number=1) from public.daily_queue_counters where business_date in ('2098-01-01','2098-01-02'))); rollback;`);
    assert(result.days === 2 && result.ones);
  });
  await test('payment versus expiry uses independent connections without double transition', async () => {
    const g = await newGuest(); const order = await place(g, randomUUID(), qr);
    await sql(`begin; set local session_replication_role=replica; update public.orders set unpaid_expires_at=clock_timestamp()-interval '1 minute' where id=${q(order.id)}; commit; update private.security_settings set unpaid_expiry_enabled=true;`);
    const marker=`payment-race-${randomUUID()}`;
    const holder = sql(`begin; select id from public.orders where id=${q(order.id)} for update; select pg_sleep(3) /* ${marker} */; commit;`);
    let locked=false;
    for(let i=0;i<20;i++){
      if(await json(`select to_jsonb(count(*))from pg_stat_activity where query like ${q('%'+marker+'%')} and wait_event='PgSleep';`)===1){locked=true;break;}
      await delay(50);
    }
    assert(locked);
    const payment = admin.client.rpc('transition_order', { p_order_id: order.id, p_expected_status: 'Pending Payment', p_next_status: 'Preparing' });
    const expiry = json('begin; set local role earvins_maintenance; select to_jsonb(private.expire_unpaid_orders()); commit;');
    const [pay] = await Promise.all([payment, expiry, holder]); ok(pay);
    assert(await json(`select to_jsonb(status) from public.orders where id=${q(order.id)};`) === 'Preparing');
    await sql(`update private.security_settings set unpaid_expiry_enabled=${settings.unpaid_expiry_enabled};`);
  });
  await test('expiry wins first: concurrent payment cannot prepare cancelled order', async () => {
    const g = await newGuest(); const order = await place(g, randomUUID(), qr);
    await sql(`begin; set local session_replication_role=replica; update public.orders set unpaid_expires_at=clock_timestamp()-interval '1 minute' where id=${q(order.id)}; commit; update private.security_settings set unpaid_expiry_enabled=true;`);
    const marker=`expiry-race-${randomUUID()}`;
    const expiry = sql(`begin; set local role earvins_maintenance; select private.expire_unpaid_orders(); select pg_sleep(3) /* ${marker} */; commit;`);
    let locked=false;
    for(let i=0;i<20;i++){
      if(await json(`select to_jsonb(count(*))from pg_stat_activity where query like ${q('%'+marker+'%')} and wait_event='PgSleep';`)===1){locked=true;break;}
      await delay(50);
    }
    assert(locked);
    const payment = admin.client.rpc('transition_order', { p_order_id: order.id, p_expected_status: 'Pending Payment', p_next_status: 'Preparing' });
    const [response] = await Promise.all([payment, expiry]);
    assert(response.error?.code === '40001');
    const state = await json(`select jsonb_build_object('status',status,'paid',payment_confirmed_at is not null) from public.orders where id=${q(order.id)};`);
    assert(state.status === 'Cancelled' && !state.paid);
    await sql(`update private.security_settings set unpaid_expiry_enabled=${settings.unpaid_expiry_enabled};`);
  });
  await test('developer creates image metadata and uploads actual WebP', async () => {
    ok(await dev.client.from('product_images').insert({ product_id: product, storage_path: path }));
    ok(await dev.client.storage.from(BUCKET).upload(path, tinyWebp, { contentType: 'image/webp' })); imageCreated = true;
  });
  await test('published private image read via anonymous policy; public URL denied', async () => {
    const downloaded = ok(await anon.storage.from(BUCKET).download(path)); assert(downloaded.size === tinyWebp.length);
    assert((await fetch(`${BASE}/storage/v1/object/public/${BUCKET}/${path}`, { redirect: 'error' })).status >= 400);
  });
  await test('developer replaces an existing image through actual Storage API', async () => {
    ok(await dev.client.storage.from(BUCKET).update(path, tinyWebp, { contentType: 'image/webp' }));
  });
  await test('admin replaces an existing image through actual Storage API', async () => {
    ok(await admin.client.storage.from(BUCKET).update(path, tinyWebp, { contentType: 'image/webp' }));
  });
  await test('admin replacement via upsert succeeds only at existing object slot', async () => {
    ok(await admin.client.storage.from(BUCKET).upload(path,tinyWebp,{contentType:'image/webp',upsert:true}));
  });
  await test('admin cannot initially upload to developer-created empty image slot', async () => {
    const id=randomUUID(), missingPath=`products/${id}/main.webp`; cleanupPaths.add(missingPath);
    ok(await dev.client.from('products').insert({id,slug:`${tag}-empty`,name:tag,category_id:category,base_price:1}));
    ok(await dev.client.from('product_images').insert({product_id:id,storage_path:missingPath}));
    for(const upsert of [false,true]) denied(await admin.client.storage.from(BUCKET).upload(missingPath,tinyWebp,{contentType:'image/webp',upsert}));
    denied(await admin.client.storage.from(BUCKET).update(missingPath,tinyWebp,{contentType:'image/webp'}));
  });
  await test('admin arbitrary-path upsert, copy and move are denied', async () => {
    const destination=`products/${randomUUID()}/main.webp`; cleanupPaths.add(destination);
    denied(await admin.client.storage.from(BUCKET).upload(destination,tinyWebp,{contentType:'image/webp',upsert:true}));
    denied(await admin.client.storage.from(BUCKET).copy(path,destination));
    denied(await admin.client.storage.from(BUCKET).move(path,destination));
    assert(ok(await dev.client.storage.from(BUCKET).download(path)).size===tinyWebp.length);
  });
  await test('image replacement rejected with AAL1 JWT despite staff role', async () => {
    const response=await apiRequest(`/storage/v1/object/${BUCKET}/${path}`,admin.aal1,{method:'PUT',headers:{'Content-Type':'image/webp'},body:tinyWebp});
    assert(response.status>=400);
  });
  await test('disabled cafe-admin role cannot replace with existing AAL2 JWT', async () => {
    try {
      await sql(`update public.user_roles set is_active=false where user_id=${q(admin.id)};`);
      denied(await admin.client.storage.from(BUCKET).update(path,tinyWebp,{contentType:'image/webp'}));
      denied(await admin.client.storage.from(BUCKET).upload(path,tinyWebp,{contentType:'image/webp',upsert:true}));
    } finally { await sql(`update public.user_roles set is_active=true where user_id=${q(admin.id)};`); }
  });
  await test('revoked cafe-admin role cannot replace with existing AAL2 JWT', async () => {
    try {
      await sql(`delete from public.user_roles where user_id=${q(admin.id)};`);
      denied(await admin.client.storage.from(BUCKET).update(path,tinyWebp,{contentType:'image/webp'}));
    } finally { await sql(`insert into public.user_roles(user_id,role) values(${q(admin.id)},'cafe_admin');`); }
  });
  await test('banned Auth account cannot replace with existing AAL2 JWT', async () => {
    try {
      ok(await service.auth.admin.updateUserById(admin.id,{ban_duration:'1h'}));
      denied(await admin.client.storage.from(BUCKET).update(path,tinyWebp,{contentType:'image/webp'}));
    } finally { ok(await service.auth.admin.updateUserById(admin.id,{ban_duration:'none'})); }
    ok(await admin.client.storage.from(BUCKET).update(path,tinyWebp,{contentType:'image/webp'}));
  });
  await test('new signed-upload issuance denied for developer/admin/unprivileged/anonymous', async () => {
    for(const c of [dev.client,admin.client,user.client,anon]) {
      for(const upsert of [false,true]) denied(await c.storage.from(BUCKET).createSignedUploadUrl(path,{upsert}));
    }
    // This checks future issuance, NOT revocation of a token minted before 005.
  });
  await test('new helper ACL/search path and independent restrictive guard checks', async () => {
    const checks=await json(`select jsonb_build_object('anon_denied',not has_function_privilege('anon','private.image_write_staff(text)','EXECUTE'),'authenticated',has_function_privilege('authenticated','private.image_write_staff(text)','EXECUTE'),'safe_path',(select proconfig @> array['search_path=""'] from pg_proc where oid='private.image_write_staff(text)'::regprocedure),'private_bucket',(select not public and file_size_limit=1048576 and allowed_mime_types=array['image/webp'] from storage.buckets where id=${q(BUCKET)}));`);
    assert(Object.values(checks).every(Boolean));
    const claims=JSON.parse(Buffer.from(admin.token.split('.')[1],'base64url'));
    await sql(`begin; create policy integration_broad_insert on storage.objects for insert to authenticated with check(true);
      select set_config('request.jwt.claims',${q(JSON.stringify(claims))},true); set local role authenticated;
      do $$ declare blocked boolean:=false; begin begin
        insert into storage.objects(bucket_id,name) values(${q(BUCKET)},'arbitrary.webp');
        exception when sqlstate '42501' then blocked:=true; end;
        if not blocked then raise exception 'Restrictive guard failed'; end if; end $$; rollback;`);
  });
  await test('admin cannot create new image objects or metadata slots', async () => {
    denied(await admin.client.storage.from(BUCKET).upload(`products/${randomUUID()}/main.webp`, tinyWebp, { contentType: 'image/webp' }));
    denied(await admin.client.from('product_images').insert({ product_id: randomUUID(), storage_path: `products/${randomUUID()}/main.webp` }));
  });
  await test('invalid MIME and oversized image replacements rejected', async () => {
    denied(await dev.client.storage.from(BUCKET).update(path, Buffer.from('invalid'), { contentType: 'text/plain' }));
    denied(await dev.client.storage.from(BUCKET).update(path, Buffer.alloc(1048577), { contentType: 'image/webp' }));
  });
  await test('unauthorized uploads/replacement and admin deletion denied', async () => {
    denied(await anon.storage.from(BUCKET).upload(path, tinyWebp, { contentType: 'image/webp' }));
    denied(await user.client.storage.from(BUCKET).update(path, tinyWebp, { contentType: 'image/webp' }));
    const removal = await admin.client.storage.from(BUCKET).remove([path]);
    assert(removal.error || removal.data.length === 0);
    assert(ok(await dev.client.storage.from(BUCKET).download(path)).size === tinyWebp.length);
  });
  for (const account of [admin,dev]) for (const state of ['banned','deleted','revoked']) {
    await test(`${account.role} existing AAL2 JWT: ${state} account denied edits, creation, orders, refunds and Storage`,async()=>{
      // Fixed PRE-existing token: do not log in again or refresh after revocation.
      try {
        if(state==='revoked')await sql(`update public.user_roles set is_active=false where user_id=${q(account.id)};`);
        else await sql(`update auth.users set ${state==='banned'?"banned_until=clock_timestamp()+interval '1 day'":"deleted_at=clock_timestamp()"} where id=${q(account.id)};`);
        const edit=await apiRequest(`/rest/v1/products?id=eq.${product}`,account.token,{method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({name:'UNAUTHORIZED CHANGE'})});
        assert(!edit.ok||(await edit.json()).length===0);
        const create=await apiRequest('/rest/v1/products',account.token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:`blocked-${randomUUID()}`,name:'Blocked',category_id:category,base_price:1})});assert(!create.ok);
        for(const [rpc,args] of [['transition_order',{p_order_id:first.id,p_expected_status:'Pending Payment',p_next_status:'Preparing'}],['record_manual_refund',{p_order_id:first.id,p_amount:126,p_reason:'Blocked account refund check',p_waive:false}],['hold_counter_payment',{p_order_id:first.id,p_minutes:10}]]){
          const r=await apiRequest(`/rest/v1/rpc/${rpc}`,account.token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)});assert(r.status===403);
        }
        const read=await apiRequest(`/rest/v1/orders?id=eq.${first.id}&select=id`,account.token);assert(!read.ok||(await read.json()).length===0);
        for(const method of ['PUT','POST']){const r=await apiRequest(`/storage/v1/object/${BUCKET}/${path}`,account.token,{method,headers:{'Content-Type':'image/webp','x-upsert':'true'},body:tinyWebp});assert(!r.ok);}
      } finally {
        await sql(`update auth.users set banned_until=null,deleted_at=null where id=${q(account.id)};update public.user_roles set is_active=true where user_id=${q(account.id)};`);
      }
    });
  }
  await test('active MFA admin access restored after account-state tests',async()=>{ok(await admin.client.from('products').update({description:'Restored active staff access'}).eq('id',product));ok(await admin.client.storage.from(BUCKET).update(path,tinyWebp,{contentType:'image/webp'}));});
  await test('archived product image no longer readable by guest', async () => {
    ok(await admin.client.from('products').update({ is_archived: true }).eq('id', product));
    denied(await anon.storage.from(BUCKET).download(path));
    ok(await admin.client.from('products').update({ is_archived: false }).eq('id', product));
  });
} catch (error) {
  results.push({ label: 'test harness setup/execution', result: 'FAIL', code: error.code || error.status || 'assertion' });
  console.log(`FAIL test harness setup/execution (${error.code || error.status || 'assertion'})`);
} finally {
  try {
    if (service) {
      // Service role is obtained from this LOCAL stack only; it never enters app code.
      const removal = await service.storage.from(BUCKET).remove([...cleanupPaths]);
      if (removal.error && imageCreated) throw new Error('storage-cleanup');
    }
    if (fixturesStarted || guestIds.length) {
      const ids = guestIds.length ? guestIds.map(q).join(',') : "'00000000-0000-0000-0000-000000000000'";
      const users = accounts.length ? accounts.map(a => q(a.id)).join(',') : "'00000000-0000-0000-0000-000000000000'";
      const ips = guestIpHashes.length ? guestIpHashes.map(bytea).join(',') : "decode('','hex')";
      const tables = [table,...extraTables].map(q).join(',');
      // Exact-ID cleanup only. Session-local replica mode bypasses immutable-history
      // triggers for disposable fixture deletion; it is never persisted.
      await sql(`begin; set local session_replication_role=replica;
        delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id in(select id from public.orders where guest_session_id in(${ids})));
        delete from public.order_items where order_id in(select id from public.orders where guest_session_id in(${ids}));
        delete from public.order_status_history where order_id in(select id from public.orders where guest_session_id in(${ids}));
        delete from public.order_refunds where order_id in(select id from public.orders where guest_session_id in(${ids}));
        delete from public.orders where guest_session_id in(${ids});
        delete from private.request_events where guest_session_id in(${ids}) or table_id=${q(table)} or ip_hash in(${ips});
        delete from private.guest_sessions where id in(${ids});
        delete from public.product_images where product_id in(select id from public.products where category_id=${q(category)});
        delete from public.product_sizes where product_id in(select id from public.products where category_id=${q(category)});
        delete from public.product_sweetness_options where product_id in(select id from public.products where category_id=${q(category)});
        delete from public.products where category_id=${q(category)};
        delete from public.categories where id=${q(category)}; delete from public.cafe_tables where id in(${tables});
        delete from public.user_roles where user_id in(${users});
        update private.security_settings set unpaid_expiry_enabled=${settings.unpaid_expiry_enabled}; commit;`);
      // Preserve allocated counters: cleanup must never cause queue-number reuse.
    } else if (accounts.length) {
      await sql(`delete from public.user_roles where user_id in(${accounts.map(a => q(a.id)).join(',')});`);
    }
    for (const account of accounts) ok(await service.auth.admin.deleteUser(account.id));
    const clean = await json(`select jsonb_build_object('products',(select count(*) from public.products where category_id=${q(category)}),'objects',(select count(*) from storage.objects where bucket_id=${q(BUCKET)} and name=${q(path)}),'users',(select count(*) from auth.users where id in(${accounts.length ? accounts.map(a => q(a.id)).join(',') : "'00000000-0000-0000-0000-000000000000'"})),'guests',(select count(*) from private.guest_sessions where id in(${guestIds.length ? guestIds.map(q).join(',') : "'00000000-0000-0000-0000-000000000000'"})));`);
    assert(Object.values(clean).every(n => n === 0));
    assert(await json(`select to_jsonb(count(*)) from storage.objects where bucket_id=${q(BUCKET)} and name in(${[...cleanupPaths].map(q).join(',')});`)===0);
    if (guestIpHashes.length) assert(await json(`select to_jsonb(count(*)) from private.request_events where ip_hash in(${guestIpHashes.map(bytea).join(',')});`) === 0);
    console.log('PASS exact-ID cleanup: test accounts, product metadata, image objects and guest fixtures removed; counters retained to avoid number reuse');
  } catch (error) { results.push({ label: 'cleanup', result: 'FAIL', code: error.code || 'cleanup' }); console.log(`FAIL cleanup (${error.code || 'cleanup'})`); }
}
console.log(`SUMMARY ${results.filter(r => r.result === 'PASS').length} passed; ${results.filter(r => r.result === 'FAIL').length} failed`);
if (results.some(r => r.result === 'FAIL')) process.exitCode = 1;
