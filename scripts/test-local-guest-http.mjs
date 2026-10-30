// Actual Next.js HTTP/TLS + local PostgreSQL tests. Never loads hosted credentials.
import { spawn } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import { randomUUID,randomBytes,createHash,createHmac } from 'node:crypto';
import { mkdtemp,rm,rmdir,readdir,readFile,lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT,guardLocal,readConfig,audit,adminSql,q,assert,run } from './local-guest-db-tools.mjs';
import {approveFixturePricesSQL,cleanupPriceActorSQL} from './price-test-fixture-tools.mjs';
const priceActor=randomUUID();
const unapprovedProduct=randomUUID();
const BASE='http://127.0.0.1:3100',ipKey=randomBytes(32).toString('base64url');
const category=randomUUID(),product=randomUUID(),size=randomUUID(),sweet=randomUUID(),table=randomUUID(),tag=`http-${randomUUID()}`;
const tokenHashes=new Set(),children=new Set();let cfg,settings,fixture=false,certDir,passed=0,failed=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function test(label,fn){try{await fn();passed++;console.log(`PASS ${label}`);}catch(e){failed++;console.log(`FAIL ${label} (${e.code||'assertion'})`);}}
async function stop(child){if(!child)return;if(child.exitCode===null){await run('taskkill.exe',['/PID',String(child.pid),'/T','/F']).catch(()=>{});await wait(300);}children.delete(child);}
function request(base,path,{method='GET',body,raw,headers={}}={}){
  return new Promise((resolve,reject)=>{
    const data=raw!==undefined?Buffer.from(raw):body!==undefined?Buffer.from(JSON.stringify(body)):null;
    const target=new URL(path,base),transport=target.protocol==='https:'?https:http;
    // Self-signed TLS is accepted ONLY for this hardcoded loopback test origin.
    assert(target.hostname==='127.0.0.1');
    const req=transport.request(target,{method,rejectUnauthorized:false,headers:{...(data?{'Content-Type':'application/json','Content-Length':String(data.length)}:{}),...headers}},res=>{
      let text='';res.on('data',b=>text+=b);res.on('end',()=>{
        for(const cookie of res.headers['set-cookie']||[]){const value=cookie.split(';')[0].split('=')[1];if(/^[A-Za-z0-9_-]{43}$/.test(value))tokenHashes.add(createHash('sha256').update(Buffer.from(value,'base64url')).digest('hex'));}
        let json;try{json=JSON.parse(text);}catch{json=null;}resolve({status:res.statusCode,headers:res.headers,json,text});
      });
    });req.setTimeout(10000,()=>req.destroy(new Error('timeout')));req.on('error',reject);if(data)req.write(data);req.end();
  });
}
function start(port,{tls=false,env={}}={}){
  const args=['node_modules/next/dist/bin/next',tls?'dev':'start','--hostname','127.0.0.1','--port',String(port)];
  if(tls)args.push('--experimental-https','--experimental-https-key',join(certDir,'key.pem'),'--experimental-https-cert',join(certDir,'cert.pem'));
  const child=spawn(process.execPath,args,{cwd:ROOT,windowsHide:true,env:{...process.env,NODE_ENV:tls?'development':'production',
    NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'local-mock-ui-unused',
    EARVINS_GUEST_TEST_DIST:process.env.EARVINS_HTTP_USE_NORMAL_BUILD==='1'?'0':'1',EARVINS_LOCAL_ORDERING:'0',EARVINS_GUEST_LOCAL_BACKEND:'1',EARVINS_GUEST_DATABASE_URL:cfg.url.toString(),
    EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP:'1',EARVINS_GUEST_ORIGIN:`${tls?'https':'http'}://127.0.0.1:${port}`,EARVINS_GUEST_IP_HMAC_KEY:ipKey,...env}});
  // Do not dump server output, environment or framework diagnostics on failure.
  child.stdout.resume();child.stderr.resume();children.add(child);return child;
}
async function ready(child,base){for(let i=0;i<120;i++){if(child.exitCode!==null)throw new Error('server-exited');try{const r=await request(base,'/api/guest/session');if([401,503].includes(r.status))return;}catch{}await wait(500);}throw new Error('not-ready');}
async function bootstrap(base=BASE){const r=await request(base,'/api/guest/session',{method:'POST',body:{},headers:{Origin:base,'X-Earvins-Checkout':'1'}});assert(r.status===201);return {cookie:r.headers['set-cookie'][0].split(';')[0],csrf:r.json.csrfToken,response:r};}
function headers(guest,base=BASE){return {Origin:base,Cookie:guest.cookie,'X-Earvins-Checkout':'1','X-CSRF-Token':guest.csrf};}
let qr;
const payload=(extra={})=>({tableQr:qr,items:[{productId:product,quantity:2,sizeOptionId:size,sweetnessOptionId:sweet,note:'HTTP fixture'}],...extra});
const place=(guest,key=randomUUID(),body=payload(),extra={})=>request(BASE,'/api/guest/orders',{method:'POST',body,headers:{...headers(guest),'Idempotency-Key':key,...extra}});
try{
  await guardLocal();await audit();cfg=await readConfig();
  settings=JSON.parse(await adminSql('select row_to_json(s)from private.security_settings s;'));fixture=true;
  await adminSql(`insert into public.categories(id,slug,name)values(${q(category)},${q(tag)},${q(tag)});
    insert into public.products(id,slug,name,category_id,base_price)values(${q(product)},${q(tag)},${q(tag)},${q(category)},125);
    insert into public.products(id,slug,name,category_id,base_price,is_available,price_is_test_placeholder)values(${q(unapprovedProduct)},${q(tag+'-unapproved')},'Unapproved local HTTP fixture',${q(category)},1,true,true);
    insert into public.product_sizes(id,product_id,label,price)values(${q(size)},${q(product)},'16oz',160);
    insert into public.product_sweetness_options(id,product_id,label)values(${q(sweet)},${q(product)},'Original');
    insert into public.cafe_tables(id,table_number)select ${q(table)},n from generate_series(9000,9999)n where not exists(select 1 from public.cafe_tables where table_number=n)limit 1;`);
  await adminSql(approveFixturePricesSQL([product],priceActor));
  qr=await adminSql(`select qr_identifier from public.cafe_tables where id=${q(table)};`);
  const main=start(3100);await ready(main,BASE);
  let a,b,order;const key=randomUUID();
  await test('missing cookie cannot retrieve CSRF or orders',async()=>{assert((await request(BASE,'/api/guest/session')).status===401);assert((await request(BASE,`/api/guest/orders/${randomUUID()}`)).status===401);});
  await test('session bootstrap rejects absent/foreign Origin and cross-site metadata',async()=>{
    for(const h of [{},{Origin:'https://evil.invalid'},{Origin:BASE,'Sec-Fetch-Site':'cross-site'}])assert((await request(BASE,'/api/guest/session',{method:'POST',body:{},headers:{'X-Earvins-Checkout':'1',...h}})).status===403);
  });
  await test('HTTP development cookie: HttpOnly, SameSite, bounded expiry, no Domain',async()=>{
    a=await bootstrap();b=await bootstrap();const c=a.response.headers['set-cookie'][0];assert(c.startsWith('earvins_guest_dev=')&&/HttpOnly/i.test(c)&&/SameSite=lax/i.test(c)&&!/;\s*Secure/i.test(c)&&!/Domain=/i.test(c));
    const age=Number(c.match(/Max-Age=(\d+)/i)[1]);assert(age>604790&&age<=604800&&Number.isFinite(Date.parse(a.response.json.expiresAt)));
    assert(!a.response.text.includes(a.cookie.split('=')[1])&&!a.response.text.includes('session_id'));
  });
  await test('refresh reuses cookie and CSRF without extending expiry',async()=>{
    const r=await request(BASE,'/api/guest/session',{headers:{Cookie:a.cookie}});assert(r.status===200&&r.json.csrfToken===a.csrf&&!r.headers['set-cookie']);
    const r2=await request(BASE,'/api/guest/session',{method:'POST',body:{},headers:headers(a)});assert(r2.status===200&&!r2.headers['set-cookie']);
  });
  await test('missing/wrong/cross-session/unicode CSRF is denied',async()=>{
    for(const csrf of ['',b.csrf,'é'.repeat(43)])assert((await place(a,randomUUID(),payload(),{'X-CSRF-Token':csrf})).status===403);
  });
  await test('foreign Origin, missing custom header and forged Host denied',async()=>{
    for(const extra of [{Origin:'http://localhost:3100'},{'X-Earvins-Checkout':''},{Host:'evil.invalid'}])assert((await place(a,randomUUID(),payload(),extra)).status===403);
  });
  await test('methods/preflight denied without CORS permissions',async()=>{
    for(const method of ['GET','PATCH','PUT','DELETE','OPTIONS']){const r=await request(BASE,'/api/guest/orders',{method,headers:headers(a)});assert(r.status===405&&!r.headers['access-control-allow-origin']);}
  });
  await test('malformed JSON, media type and oversized body rejected',async()=>{
    assert((await request(BASE,'/api/guest/orders',{method:'POST',raw:'{',headers:{...headers(a),'Idempotency-Key':randomUUID()}})).status===400);
    assert((await place(a,randomUUID(),payload(),{'Content-Type':'text/plain'})).status===415);
    assert((await request(BASE,'/api/guest/orders',{method:'POST',raw:' '.repeat(33000),headers:{...headers(a),'Idempotency-Key':randomUUID()}})).status===413);
  });
  await test('missing idempotency, malformed QR and illegal quantity rejected',async()=>{
    assert((await place(a,'')).status===400);assert((await place(a,randomUUID(),payload({tableQr:'bad'}))).status===400);
    const body=payload();body.items[0].quantity=0;assert((await place(a,randomUUID(),body)).status===400);
  });
  await test('client price/total/status/queue fields rejected',async()=>{
    for(const field of ['total','status','queueNumber'])assert((await place(a,randomUUID(),payload({[field]:0}))).status===400);
    const body=payload();body.items[0].price=1;assert((await place(a,randomUUID(),body)).status===400);
  });
  await test('unknown QR, inactive table and invalid option rejected',async()=>{
    assert((await place(a,randomUUID(),payload({tableQr:randomUUID()}))).status===422);
    await adminSql(`update public.cafe_tables set is_active=false where id=${q(table)};`);try{assert((await place(a)).status===422);}finally{await adminSql(`update public.cafe_tables set is_active=true where id=${q(table)};`);}
    const body=payload();body.items[0].sizeOptionId=randomUUID();assert((await place(a,randomUUID(),body)).status===422);
  });
  await test('HTTP cannot order an available PHP 1 placeholder without price approval',async()=>{
    const r=await place(a,randomUUID(),payload({items:[{productId:unapprovedProduct,quantity:1}]}));assert(r.status===422);
    assert(await adminSql(`select count(*) from public.orders where table_id=${q(table)};`)==='0');
  });
  await test('database prices/customizations and Pending Payment response',async()=>{
    const r=await place(a,key);assert(r.status===200);order=r.json.order;assert(Number(order.total)===320&&order.status==='Pending Payment'&&order.items[0].unit_price===160);
    for(const field of ['guest_session_id','token_hash','request_payload','payment_confirmed_by'])assert(!(field in order));
    assert(/no-store/.test(r.headers['cache-control'])&&r.headers['cross-origin-resource-policy']==='same-origin');
  });
  await test('HTTP owner retrieval succeeds; other/absent/forged guests cannot read',async()=>{
    assert((await request(BASE,`/api/guest/orders/${order.id}`,{headers:{Cookie:a.cookie}})).status===200);
    for(const cookie of [b.cookie,`earvins_guest_dev=${randomBytes(32).toString('base64url')}`])assert((await request(BASE,`/api/guest/orders/${order.id}`,{headers:{Cookie:cookie}})).status===404);
  });
  await test('same key/body retries after reconnect return same order',async()=>{
    for(let i=0;i<2;i++){const r=await place(a,key);assert(r.status===200&&r.json.order.id===order.id);}
  });
  await test('same key with changed body conflicts',async()=>{const body=payload();body.items[0].quantity=1;assert((await place(a,key,body)).status===409);});
  await test('inactive QR permits existing idempotent retry only',async()=>{
    await adminSql(`update public.cafe_tables set is_active=false where id=${q(table)};`);try{assert((await place(a,key)).status===200);assert((await place(a)).status===422);}finally{await adminSql(`update public.cafe_tables set is_active=true where id=${q(table)};`);}
  });
  await test('six simultaneous HTTP retries create exactly one order',async()=>{
    const k=randomUUID(),list=await Promise.all(Array.from({length:6},()=>place(b,k)));assert(list.every(r=>r.status===200)&&new Set(list.map(r=>r.json.order.id)).size===1);
  });
  await test('three simultaneous distinct guests get unique queue numbers',async()=>{
    const guests=await Promise.all([0,1,2].map(()=>bootstrap()));const list=await Promise.all(guests.map(g=>place(g)));assert(list.every(r=>r.status===200)&&new Set(list.map(r=>r.json.order.queue_number)).size===3);
  });
  await test('two active unpaid orders enforced through HTTP',async()=>{assert((await place(b)).status===200);const r=await place(b);assert(r.status===429&&r.headers['retry-after']);});
  for(const mode of ['minute','hour'])await test(`HTTP ${mode} new-order limit enforced`,async()=>{
    await adminSql(`update private.security_settings set guest_unpaid_limit=100,guest_per_minute=${mode==='minute'?3:1000},guest_per_hour=10,ip_challenge_per_minute=1000,table_challenge_per_minute=1000;`);
    try{const g=await bootstrap(),n=mode==='minute'?3:10;for(let i=0;i<n;i++)assert((await place(g)).status===200);assert((await place(g)).status===429);}finally{await adminSql(`update private.security_settings set guest_unpaid_limit=${settings.guest_unpaid_limit},guest_per_minute=${settings.guest_per_minute},guest_per_hour=${settings.guest_per_hour},ip_challenge_per_minute=${settings.ip_challenge_per_minute},table_challenge_per_minute=${settings.table_challenge_per_minute};`);}
  });
  for(const mode of ['expired','revoked'])await test(`${mode} guest session cannot submit; stale cookie cleared`,async()=>{
    const g=await bootstrap(),h=createHash('sha256').update(Buffer.from(g.cookie.split('=')[1],'base64url')).digest('hex');
    const change=mode==='revoked'?"revoked_at=clock_timestamp()":"created_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 day'";
    await adminSql(`update private.guest_sessions set ${change} where token_hash=decode(${q(h)},'hex');`);const r=await place(g);assert(r.status===401&&/Max-Age=0/i.test(r.headers['set-cookie'][0]));
  });
  await test('no guest HTTP route can confirm payment or change status',async()=>{assert((await request(BASE,`/api/guest/orders/${order.id}`,{method:'PATCH',body:{status:'Preparing'},headers:headers(a)})).status===405);});
  await test('active database connection loss returns 503 and the server recovers',async()=>{
    const h=createHash('sha256').update(Buffer.from(a.cookie.split('=')[1],'base64url')).digest('hex');
    const marker=`HTTP_FAILURE_${randomUUID().replaceAll('-','')}`;
    const check=(condition,code)=>{if(!condition)throw Object.assign(new Error('fault-check'),{code});};
    check(await adminSql(`select count(*)from private.guest_sessions where token_hash=decode(${q(h)},'hex');`)==='1','FAULT_GUEST_MISSING');
    const hold=adminSql(`begin;select id from private.guest_sessions where token_hash=decode(${q(h)},'hex')for update;select pg_sleep(5) /* ${marker} */;commit;`);
    try{
      let locked=false;for(let i=0;i<15;i++){if(await adminSql(`select count(*)from pg_stat_activity where query like ${q('%'+marker+'%')} and wait_event='PgSleep';`)==='1'){locked=true;break;}await wait(50);}check(locked,'FAULT_HOLDER_NOT_READY');
      const pending=request(BASE,`/api/guest/orders/${order.id}`,{headers:{Cookie:a.cookie}});
      let terminated=false;for(let i=0;i<15;i++){const r=await adminSql("select pg_terminate_backend(pid)from pg_stat_activity where application_name='earvins-local-guest-http' and usename='earvins_guest_login_local' and wait_event_type='Lock' and query like 'select private.read_guest_order%';");if(r==='t'){terminated=true;break;}await wait(50);}
      const failedRequest=await pending;check(terminated,'FAULT_WAITER_NOT_TERMINATED');
      check(failedRequest.status===503,'FAULT_STATUS_'+failedRequest.status);check(failedRequest.text==='{"error":"BACKEND_UNAVAILABLE"}','FAULT_BODY');
    }finally{await hold;}
    const recovered=await request(BASE,`/api/guest/orders/${order.id}`,{headers:{Cookie:a.cookie}});check(recovered.status===200,'FAULT_RECOVERY_'+recovered.status);
  });
  await test('request-attempt ingress limit enforced before more DB work',async()=>{
    const g=await bootstrap();let last;for(let i=0;i<61;i++)last=await request(BASE,'/api/guest/session',{headers:{Cookie:g.cookie}});assert(last.status===429);
  });
  await test('database authentication failure returns opaque 503 and no cookie',async()=>{
    const u=new URL(cfg.url);u.password=randomBytes(48).toString('base64url');const bad=start(3101,{env:{EARVINS_GUEST_DATABASE_URL:u.toString()}});
    try{await ready(bad,'http://127.0.0.1:3101');const r=await request('http://127.0.0.1:3101','/api/guest/session',{method:'POST',body:{},headers:{Origin:'http://127.0.0.1:3101','X-Earvins-Checkout':'1'}});assert(r.status===503&&!r.headers['set-cookie']&&r.text==='{"error":"BACKEND_UNAVAILABLE"}');}finally{await stop(bad);}
  });
  await test('nonlocal/missing backend configuration fails closed',async()=>{
    for(const env of [{EARVINS_GUEST_DATABASE_URL:'postgresql://invalid@not-a-local-host.invalid/postgres'},{EARVINS_GUEST_LOCAL_BACKEND:'0'}]){
      const bad=start(3101,{env});
      try{await ready(bad,'http://127.0.0.1:3101');assert((await request('http://127.0.0.1:3101','/api/guest/session')).status===503);}finally{await stop(bad);}
    }
  });
  await test('real localhost HTTPS uses Secure __Host HttpOnly SameSite cookie',async()=>{
    certDir=await mkdtemp(join(tmpdir(),'earvins-guest-https-'));
    await run('C:\\Program Files\\Git\\usr\\bin\\openssl.exe',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',join(certDir,'key.pem'),'-out',join(certDir,'cert.pem')]);
    const tls=start(3102,{tls:true});try{await ready(tls,'https://127.0.0.1:3102');const g=await bootstrap('https://127.0.0.1:3102');const c=g.response.headers['set-cookie'][0];assert(c.startsWith('__Host-earvins_guest=')&&/;\s*Secure/i.test(c)&&/HttpOnly/i.test(c)&&/SameSite=lax/i.test(c)&&/Path=\//i.test(c)&&!/Domain=/i.test(c));}finally{await stop(tls);}
  });
  await test('built output does not contain scoped password or IP HMAC secret',async()=>{
    const needles=[Buffer.from(decodeURIComponent(cfg.url.password)),Buffer.from(ipKey)];
    let emittedFiles=0;
    async function scan(dir){for(const item of await readdir(dir,{withFileTypes:true})){const path=join(dir,item.name),info=await lstat(path);if(info.isSymbolicLink())continue;if(info.isDirectory())await scan(path);else if(info.isFile()){const data=await readFile(path);assert(needles.every(x=>!data.includes(x)));emittedFiles++;}}}
    await scan(fileURLToPath(new URL('.next-guest-tests/',ROOT)));
    assert(emittedFiles>100);
  });
}catch(e){failed++;console.log(`FAIL HTTP harness setup (${e.code||'assertion'})`);}
finally{
  for(const child of [...children])await stop(child);
  if(fixture){try{
    await adminSql(`begin;set local session_replication_role=replica;delete from public.products where id=${q(unapprovedProduct)};commit;`);
    const hashes=[...tokenHashes].map(h=>`decode(${q(h)},'hex')`).join(',')||"decode('','hex')";
    const guest=`select id from private.guest_sessions where token_hash in(${hashes})`,orders=`select id from public.orders where guest_session_id in(${guest})`;
    const ip=createHmac('sha256',Buffer.from(ipKey,'base64url')).update('local-loopback-peer').digest('hex');
    await adminSql(`begin;set local session_replication_role=replica;delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id in(${orders}));delete from public.order_items where order_id in(${orders});delete from public.order_status_history where order_id in(${orders});delete from public.order_refunds where order_id in(${orders});delete from public.orders where guest_session_id in(${guest});delete from private.request_events where ip_hash=decode(${q(ip)},'hex');delete from private.guest_sessions where token_hash in(${hashes});delete from public.product_sizes where product_id=${q(product)};delete from public.product_sweetness_options where product_id=${q(product)};delete from public.products where id=${q(product)};delete from public.categories where id=${q(category)};delete from public.cafe_tables where id=${q(table)};
      ${cleanupPriceActorSQL(priceActor)}update private.security_settings set guest_unpaid_limit=${settings.guest_unpaid_limit},guest_per_minute=${settings.guest_per_minute},guest_per_hour=${settings.guest_per_hour},ip_challenge_per_minute=${settings.ip_challenge_per_minute},table_challenge_per_minute=${settings.table_challenge_per_minute};commit;`);
    assert(await adminSql(`select (select count(*)from private.guest_sessions where token_hash in(${hashes}))+(select count(*)from public.products where id=${q(product)})+(select count(*)from private.request_events where ip_hash=decode(${q(ip)},'hex'));`)==='0');console.log('PASS HTTP fixture cleanup; quotas restored; historical counters retained');
  }catch{failed++;console.log('FAIL HTTP fixture cleanup');}}
  if(certDir){await rm(join(certDir,'key.pem'),{force:true});await rm(join(certDir,'cert.pem'),{force:true});await rmdir(certDir).catch(()=>{});}
}
console.log(`SUMMARY ${passed} HTTP checks passed; ${failed} failed`);if(failed)process.exitCode=1;
