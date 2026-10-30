// Uses the real restricted login. All successful order work is rolled back.
import {randomBytes,randomUUID,createHmac}from 'node:crypto';
import {Client}from 'pg';
import {readFile,writeFile}from 'node:fs/promises';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,readConfig,q}from './local-guest-db-tools.mjs';
import {localOrderConfig}from './local-customer-tools.mjs';
await guardLocal();const root=new URL('../',import.meta.url),passed=[];
const plan=JSON.parse(await readFile(new URL('docs/phase-5j-installation-plan.json',root),'utf8'));
const qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5 and is_active;');
const unavailableProduct=await adminSql("select p.id from public.products p where not p.is_available and not p.is_archived and p.catalog_publication_state='published' and not exists(select 1 from private.product_identity_holds h where h.product_id=p.id) order by p.id limit 1;");assert(unavailableProduct,'A current unavailable product is required for this read-only fixture');
const db=new Client({connectionString:await localOrderConfig(),connectionTimeoutMillis:3000});
const h=randomBytes(32),ip=randomBytes(32),key=randomUUID();
const product='ef637cc2-d7d0-5467-ab81-53d7efe72384';
const target=plan.sqlPlan.entries.find(e=>e.target.id===product).target;
const size=target.sizes.find(s=>s.label==='22oz'&&s.is_active);assert.equal(Number(size.price),120);
await db.connect();
async function denial(label,fn,code){await db.query('savepoint denied');try{await fn();throw Error('Expected denial');}catch(e){assert.equal(e.code,code,label);passed.push(label);}finally{await db.query('rollback to savepoint denied');}}
const make=(id=key,items=[{product_id:product,quantity:2,size_option_id:size.id,note:'LOCAL rollback-only installation verification'}],table=qr)=>db.query('select id,queue_number,total_amount,status from private.local_place_order($1,$2,$3,$4::jsonb,$5,false)',[h,table,id,JSON.stringify(items),ip]);
try{
 await db.query('begin');await db.query('set local role earvins_local_order_server');await db.query("set local statement_timeout='8s'");
 await db.query('select private.create_guest_session($1,$2,false)',[h,ip]);
 const order=(await make()).rows[0];assert.equal(Number(order.total_amount),240);assert.equal(order.status,'Pending Payment');passed.push('authoritative 22oz PHP120 x2 = PHP240');
 assert.equal((await make()).rows[0].id,order.id);passed.push('same-key retry returns same order and queue');
 const read=(await db.query('select private.read_guest_order($1,$2) as value',[h,order.id])).rows[0].value;
 assert.equal(Number(read.total),240);assert.equal(read.items[0].customizations[0].label,'22oz');assert.match(read.items[0].note,/rollback-only/);passed.push('owned order retrieval retains size, price and note');
 await denial('foreign guest denied',()=>db.query('select private.read_guest_order($1,$2)',[randomBytes(32),order.id]),'42501');
 await denial('missing required size denied',()=>make(randomUUID(),[{product_id:product,quantity:1}]),'22023');
 await denial('foreign size denied',()=>make(randomUUID(),[{product_id:product,quantity:1,size_option_id:randomUUID()}]),'22023');
 await denial('browser-supplied price denied',()=>make(randomUUID(),[{product_id:product,quantity:1,size_option_id:size.id,price:1}]),'22023');
 await denial('invalid table QR denied',()=>make(randomUUID(),undefined,randomUUID()),'22023');
 for(const action of ['archive','hold']){const id=plan.sqlPlan.entries.find(e=>e.action===action).target.id;await denial(action+' product denied',()=>make(randomUUID(),[{product_id:id,quantity:1}]),'22023');}
 await denial('currently unavailable product denied',()=>make(randomUUID(),[{product_id:unavailableProduct,quantity:1}]),'22023');
 await denial('direct order update denied',()=>db.query('update public.orders set status=\'Preparing\' where id=$1',[order.id]),'42501');
}finally{await db.query('rollback').catch(()=>{});await db.end();}
const production=await readConfig();
let productionDenied=false;
// Windows loopback publishing intentionally denies host.docker.internal access.
// Use the same real restricted login through the host's SCRAM-protected TCP port.
const productionDb=new Client({connectionString:production.url.toString(),connectionTimeoutMillis:3000});
try{await productionDb.connect();await productionDb.query(`begin;set local role earvins_guest_server;select private.create_guest_session(decode(${q(h.toString('hex'))},'hex'),decode(${q(ip.toString('hex'))},'hex'),false);select private.place_order(decode(${q(h.toString('hex'))},'hex'),${q(qr)},${q(randomUUID())},${q(JSON.stringify([{product_id:product,quantity:1,size_option_id:size.id}]))}::jsonb,decode(${q(ip.toString('hex'))},'hex'),false);`);}catch(e){assert.equal(e.code,'22023');productionDenied=true;}finally{await productionDb.query('rollback').catch(()=>{});await productionDb.end();}
assert(productionDenied);passed.push('actual production guest login rejects unapproved PDF price');
// HTTP negative cases use a random non-existent cookie; no guest DB row created.
const origin='http://127.0.0.1:3002',token=randomBytes(32).toString('base64url');
const csrf=createHmac('sha256',Buffer.from(token,'base64url')).update('earvins:checkout-csrf:v1').digest('base64url');
const headers={'Origin':origin,'Content-Type':'application/json','X-Earvins-Checkout':'1','Cookie':'earvins_local_guest='+token,'X-CSRF-Token':csrf,'Idempotency-Key':randomUUID()};
const body={tableQr:qr,items:[{productId:product,quantity:1,sizeOptionId:size.id,price:1}]};
let r=await fetch(origin+'/api/guest/orders',{method:'POST',headers,body:JSON.stringify(body)});assert.equal(r.status,400);passed.push('HTTP tampered price rejected 400');
r=await fetch(origin+'/api/guest/orders',{method:'POST',headers:{...headers,Origin:'http://invalid.example'},body:JSON.stringify({})});assert.equal(r.status,403);passed.push('HTTP cross-origin rejected 403');
r=await fetch(origin+'/api/guest/orders/'+randomUUID(),{headers:{Cookie:headers.Cookie}});assert.equal(r.status,404);passed.push('HTTP foreign/nonexistent order rejected 404');
assert.equal(await adminSql('select count(*)from public.orders;'),'3');passed.push('all order fixtures rolled back; three originals remain');
await writeFile(new URL('docs/phase-5j-checkout-results.json',root),JSON.stringify({passed:passed.length,checks:passed,successfulHttpOrderSubmitted:false,realRestrictedDatabaseOrderTransaction:true,rollbackOnly:true},null,2)+'\n');
console.log(JSON.stringify({passed:passed.length,checks:passed,rollbackOnly:true}));
