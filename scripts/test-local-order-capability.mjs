import {randomBytes,randomUUID} from 'node:crypto';
import {guardLocal,adminSql,assert,q,audit,readConfig,loginSql} from './local-guest-db-tools.mjs';
import {localOrderSql} from './local-customer-tools.mjs';
await guardLocal();await audit();
const h=randomBytes(32),ip=randomBytes(32),orders=new Set();let guest,passed=0;
const check=async(label,fn)=>{await fn();passed++;console.log('PASS '+label);};
const rejected=async(fn,code)=>{try{await fn();}catch(e){assert(e.code===code,'Unexpected denial');return;}throw Error('Expected denial');};
const qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5 and is_active;');
const products=(await localOrderSql('select private.local_catalog() as value'))[0].value;
const product=products[0].id;
async function place(key=randomUUID(),items=[{product_id:product,quantity:2}],table=qr){const r=(await localOrderSql('select id from private.local_place_order($1,$2,$3,$4,$5,false)',[h,table,key,JSON.stringify(items),ip]))[0];orders.add(r.id);return r.id;}
try{
 await check('restricted actual login reads 108 curated products without approval metadata',async()=>{assert(products.length===108);assert(products.every(p=>p.price===1&&!p.name.includes('review')&&!('catalog_review'in p)));});
 guest=(await localOrderSql('select session_id from private.create_guest_session($1,$2,false)',[h,ip]))[0].session_id;
 await check('no direct product/order access or production-function execution',async()=>{for(const sql of ['select * from public.orders','select * from public.products',"select private.place_order(null,null,null,null,null,false)","select public.approve_product_prices(null,0,1,true,'Invalid local approval')"] )await rejected(()=>localOrderSql(sql),'42501');});
 await check('local login cannot assume developer or production role',async()=>{for(const role of ['postgres','authenticated','earvins_guest_server'])await rejected(()=>localOrderSql(`set role ${role}`),'42501');});
 await check('production login cannot call local order/catalog entry points',async()=>{const cfg=await readConfig();await rejected(()=>loginSql('begin;set local role earvins_guest_server;select private.local_catalog();commit;',cfg.password),'42501');});
 await check('invalid QR and non-allowlisted product rejected',async()=>{await rejected(()=>place(randomUUID(),undefined,randomUUID()),'22023');await rejected(()=>place(randomUUID(),[{product_id:randomUUID(),quantity:1}]),'22023');});
 const key=randomUUID();let first;
 await check('actual local order has authoritative PHP 2 total and immutable internal test marker',async()=>{first=await place(key);const row=JSON.parse(await adminSql(`select jsonb_build_object('local',is_local_test,'total',total_amount,'status',status)from public.orders where id=${q(first)};`));assert(row.local&&row.total===2&&row.status==='Pending Payment');});
 await check('order channel cannot be changed even through an ordinary operator UPDATE',()=>rejected(()=>adminSql(`update public.orders set is_local_test=false where id=${q(first)};`),'42501'));
 await check('production entry point cannot replay a local test order as production',async()=>{const cfg=await readConfig();await rejected(()=>loginSql(`begin;set local role earvins_guest_server;select private.place_order(decode(${q(h.toString('hex'))},'hex'),${q(qr)},${q(key)},${q(JSON.stringify([{product_id:product,quantity:2}]))},decode(${q(ip.toString('hex'))},'hex'),false);commit;`,cfg.password),'22023');});
 await check('six independent duplicate retries return one real order',async()=>{const list=await Promise.all(Array.from({length:6},()=>place(key)));assert(new Set(list).size===1&&list[0]===first);});
 await check('curated retrieval and foreign guest denial',async()=>{const response=(await localOrderSql('select private.read_guest_order($1,$2) as value',[h,first]))[0].value;assert(response.total===2&&!('is_local_test'in response));await rejected(()=>localOrderSql('select private.read_guest_order($1,$2)',[randomBytes(32),first]),'42501');});
 await check('same-key body conflict rejected',()=>rejected(()=>place(key,[{product_id:product,quantity:1}]),'22023'));
 await check('unpaid-order limit remains enforced',async()=>{await place();await rejected(()=>place(),'P0001');});
 await check('local orders did not approve placeholder prices',async()=>{assert(await adminSql("select count(*)from public.products p join local_ordering.products a on a.product_id=p.id where p.price_is_approved or not p.price_is_test_placeholder;")==='0');});
 await check('revoked capability cannot execute workflow; membership restored afterward',async()=>{try{await adminSql('revoke earvins_local_order_server from earvins_local_order_login;');await rejected(()=>localOrderSql('select private.local_catalog()'),'42501');}finally{await adminSql('grant earvins_local_order_server to earvins_local_order_login with inherit false,set true,admin false;');}});
}finally{
 if(guest)await adminSql(`begin;set local session_replication_role=replica;delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id in(select id from public.orders where guest_session_id=${q(guest)}));delete from public.order_items where order_id in(select id from public.orders where guest_session_id=${q(guest)});delete from public.order_status_history where order_id in(select id from public.orders where guest_session_id=${q(guest)});delete from public.orders where guest_session_id=${q(guest)};delete from private.request_events where guest_session_id=${q(guest)} or ip_hash=decode(${q(ip.toString('hex'))},'hex');delete from private.guest_sessions where id=${q(guest)};commit;`);
 console.log('PASS disposable local-order fixtures cleaned; catalogue and queue counters preserved');
}
console.log(`SUMMARY ${passed} local capability checks passed`);
