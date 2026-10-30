// Real local LOGIN tests; no administrator connection handles workflow requests.
import { randomUUID,randomBytes,createHash } from 'node:crypto';
import { LOGIN,q,assert,guardLocal,adminSql,loginSql,readConfig,audit } from './local-guest-db-tools.mjs';
import {approveFixturePricesSQL,cleanupPriceActorSQL} from './price-test-fixture-tools.mjs';
const priceActor=randomUUID();
const category=randomUUID(),product=randomUUID(),table=randomUUID(),tag=`login-test-${randomUUID()}`;
const hashes=[0,1].map(()=>createHash('sha256').update(randomBytes(32)).digest('hex'));
const ip=createHash('sha256').update(randomBytes(32)).digest('hex');
const bytea=h=>`decode(${q(h)},'hex')`;
let cfg,started=false,passed=0,failed=0;
async function actual(sql){return loginSql(sql,cfg.password);}
async function workflow(sql){return actual(`begin;set local role earvins_guest_server;${sql};commit;`);}
async function json(sql){return JSON.parse(await workflow(sql));}
async function denied(fn,code='42501'){try{await fn();}catch(e){assert(e.code===code,'unexpected-rejection');return;}throw new Error('missing-denial');}
async function test(label,fn){try{await fn();passed++;console.log(`PASS ${label}`);}catch(e){failed++;console.log(`FAIL ${label} (${e.code||e.message})`);}}
try{
  await guardLocal();cfg=await readConfig();await audit();
  await test('actual TCP identity and distinct independent backends',async()=>{
    const values=await Promise.all([0,1].map(()=>actual("select jsonb_build_object('login',session_user,'pid',pg_backend_pid(),'tcp',inet_client_addr() is not null);").then(JSON.parse)));
    assert(values.every(v=>v.login===LOGIN&&v.tcp)&&values[0].pid!==values[1].pid);
  });
  await test('NOINHERIT requires explicit scoped role before guest functions',()=>denied(()=>actual(`select private.create_guest_session(${bytea(hashes[0])},${bytea(ip)});`)));
  await test('base login cannot read protected tables',()=>denied(()=>actual('select * from public.orders;')));
  // Admin-only creation of exact disposable catalog fixtures, never app requests.
  started=true;
  await adminSql(`insert into public.categories(id,slug,name)values(${q(category)},${q(tag)},${q(tag)});
    insert into public.products(id,slug,name,category_id,base_price)values(${q(product)},${q(tag)},${q(tag)},${q(category)},125);
    insert into public.cafe_tables(id,table_number)select ${q(table)},n from generate_series(9000,9999)n where not exists(select 1 from public.cafe_tables where table_number=n)limit 1;`);
  await adminSql(approveFixturePricesSQL([product],priceActor));
  const qr=await adminSql(`select qr_identifier from public.cafe_tables where id=${q(table)};`);
  await test('actual login creates two hashed guest sessions via scoped function',async()=>{
    for(const hash of hashes){const s=await json(`select row_to_json(s)from private.create_guest_session(${bytea(hash)},${bytea(ip)})s`);assert(s.session_id&&s.expires_at);}
  });
  const key=randomUUID();let order;
  const submit=(hash,id=key)=>json(`select row_to_json(o)from private.place_order(${bytea(hash)},${q(qr)},${q(id)},${q(JSON.stringify([{product_id:product,quantity:1}]))}::jsonb,${bytea(ip)})o`);
  await test('actual login submits authoritative priced order',async()=>{order=await submit(hashes[0]);assert(Number(order.total_amount)===125&&order.status==='Pending Payment');});
  await test('independent concurrent idempotent retries return same order',async()=>{
    const list=await Promise.all([0,1].map(()=>submit(hashes[0])));assert(list.every(o=>o.id===order.id));
  });
  await test('actual login reads only the owning guest order',async()=>{
    const read=h=>json(`select private.read_guest_order(${bytea(h)},${q(order.id)})`);
    assert((await read(hashes[0])).id===order.id);await denied(()=>read(hashes[1]));
  });
  for(const statement of [
    'select * from public.orders',
    'insert into public.orders default values',
    "update public.orders set status='Preparing'",
    'update public.orders set queue_number=999',
    'delete from public.orders',
    'insert into public.products default values',
    "insert into public.user_roles(user_id,role)values(gen_random_uuid(),'developer')",
    'select * from private.guest_sessions',
    "select public.transition_order(null,'Pending Payment','Preparing')",
    'select private.expire_unpaid_orders()',
    'select * from auth.users',
    'select * from storage.objects',
    'select * from vault.decrypted_secrets',
    'select * from pg_authid',
    'create table public.unauthorized_guest_test(id int)'
  ])await test(`scoped login denies ${statement.split(' ').slice(0,4).join(' ')}`,()=>denied(()=>workflow(statement)));
  for(const role of ['postgres','supabase_admin','service_role','authenticated','anon','earvins_maintenance','pg_database_owner','pg_read_all_data']){
    await test(`privileged role assumption denied: ${role}`,()=>denied(()=>actual(`set role ${role};`)));
  }
  await test('session authorization escalation denied',()=>denied(()=>actual('set session authorization postgres;')));
  await test('guest SQL role cannot assign application developer/cafe-admin roles',async()=>{
    assert(await adminSql(`select count(*)from public.user_roles where user_id in(select id from auth.users where email like ${q(tag+'%')});`)==='0');
    await denied(()=>workflow("insert into public.user_roles(user_id,role)values(gen_random_uuid(),'cafe_admin')"));
  });
  await test('PostgreSQL catalog audit still matches exact whitelist',async()=>{await audit();});
}catch(e){failed++;console.log(`FAIL login-test setup (${e.code||e.message})`);}
finally{
  try{
    if(started){const guest=`select id from private.guest_sessions where token_hash in(${hashes.map(bytea).join(',')})`,orders=`select id from public.orders where guest_session_id in(${guest})`;
      await adminSql(`begin;set local session_replication_role=replica;
        delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id in(${orders}));
        delete from public.order_items where order_id in(${orders});delete from public.order_status_history where order_id in(${orders});delete from public.order_refunds where order_id in(${orders});delete from public.orders where guest_session_id in(${guest});
        delete from private.request_events where ip_hash=${bytea(ip)};delete from private.guest_sessions where token_hash in(${hashes.map(bytea).join(',')});
        delete from public.products where id=${q(product)};delete from public.categories where id=${q(category)};delete from public.cafe_tables where id=${q(table)};${cleanupPriceActorSQL(priceActor)}commit;`);
      assert(await adminSql(`select (select count(*)from private.request_events where ip_hash=${bytea(ip)})+(select count(*)from public.products where id=${q(product)})+(select count(*)from private.guest_sessions where token_hash in(${hashes.map(bytea).join(',')}));`)==='0');
    }
    console.log('PASS exact disposable fixture cleanup; login retained and queue counters not rewound');
  }catch(e){failed++;console.log(`FAIL login-test cleanup (${e.code||e.message})`);}
}
console.log(`SUMMARY ${passed} login checks passed; ${failed} failed`);if(failed)process.exitCode=1;
