import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {guardLocal,adminSql,q} from '../scripts/local-guest-db-tools.mjs';
const BASE='http://127.0.0.1:3105';
import {vietnameseReference} from '../src/lib/drink-options';
import {instructionExamples} from '../src/lib/special-instructions';
let qr:string,actor:string;const created=new Set<string>();
test.beforeAll(async()=>{await guardLocal();qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5;');actor=randomUUID();await adminSql(`insert into auth.users(id,is_anonymous)values(${q(actor)},false);insert into public.user_roles(user_id,role)values(${q(actor)},'cafe_admin');`);});
test.beforeEach(async({page})=>{if(process.env.EARVINS_PACED_BROWSER_TESTS==='1')await page.waitForTimeout(15000);page.on('response',async r=>{if(r.url().endsWith('/api/guest/orders')&&r.request().method()==='POST'&&r.ok()){try{const data=await r.json();if(data.order?.id)created.add(data.order.id);}catch{}}});});
test.afterEach(async()=>{if(!created.size)return;const ids=[...created].map(q).join(',');const guests=`select guest_session_id from public.orders where id in(${ids})`;
 // Cleanup only exact browser fixture orders and their now-unused guest records.
 const guestIds=await adminSql(`select coalesce(jsonb_agg(distinct guest_session_id),'[]') from public.orders where id in(${ids});`);
 await adminSql(`begin;set local session_replication_role=replica;delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id in(${ids}));delete from public.order_items where order_id in(${ids});delete from public.order_status_history where order_id in(${ids});delete from public.order_refunds where order_id in(${ids});delete from public.orders where id in(${ids});delete from private.request_events where guest_session_id in(select (jsonb_array_elements_text(${q(guestIds)}::jsonb))::uuid) and not exists(select 1 from public.orders where guest_session_id in(${guests}));delete from private.guest_sessions g where g.id in(select (jsonb_array_elements_text(${q(guestIds)}::jsonb))::uuid) and not exists(select 1 from public.orders o where o.guest_session_id=g.id);commit;`);created.clear();});
test.afterAll(async()=>{await adminSql(`delete from public.user_roles where user_id=${q(actor)};delete from auth.users where id=${q(actor)};`);});

test('category-specific special instructions remain one optional image-free input',async({page})=>{
 const catalog=await(await page.request.get('/api/catalog')).json();
 for(const category of ['Coffee','Non-coffee','Pastries','Sandwiches','Pasta','Meals','Add-ons']as const){
  const p=catalog.products.find((p:{category:string})=>p.category===category);if(!p)continue;
  await page.goto(`/product/${p.id}`);const input=page.getByLabel('Special instructions (optional)',{exact:true});await expect(input).toHaveAttribute('placeholder',instructionExamples[category]);await expect(input).not.toHaveAttribute('required');await expect(page.locator('textarea')).toHaveCount(1);await expect(page.locator('main img')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 expect(instructionExamples['Add-ons']).toBe('E.g. Any special requests?');
});

test('every catalog drink renders exactly the developer-approved LOCAL choices',async({page},info)=>{
 test.skip(info.project.name!=='desktop','Exhaustive catalog rendering once; representative flows cover each viewport');test.setTimeout(180000);
 const catalog=await(await page.request.get('/api/catalog')).json();const drinks=catalog.products.filter((p:{category:string})=>['Coffee','Non-coffee'].includes(p.category));
 const db=JSON.parse(await adminSql("select jsonb_agg(id order by id)from public.products where category_id in(select id from public.categories where name in('Coffee','Non-coffee')) and not is_archived;"));
 expect(drinks.map((p:{id:string})=>p.id).sort()).toEqual(db);expect(drinks).toHaveLength(61);
 for(const p of drinks){
  expect(p.sizes.map((s:{label:string})=>s.label)).toEqual(['16oz','22oz']);expect(p.sizes.map((s:{price:number})=>Number(s.price))).toEqual([1,1]);expect(p.sweetnessOptions.map((s:{label:string})=>s.label)).toEqual(['Original','Less Sweet','Sweeter']);
  await page.goto(`/product/${p.id}`);await expect(page.getByRole('radio')).toHaveCount(5);await expect(page.getByRole('radio',{name:/^16oz /})).toBeVisible();await expect(page.getByRole('radio',{name:/^22oz /})).toBeVisible();
  for(const name of ['Original','Less Sweet','Sweeter'])await expect(page.getByRole('radio',{name,exact:true})).toBeVisible();await expect(page.locator('main img')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});

test('Non-coffee selections persist and missing or foreign options are rejected over HTTP',async({page},info)=>{
 await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');const catalog=await(await page.request.get('/api/catalog')).json();const product=catalog.products.find((p:{category:string;soldOut:boolean})=>p.category==='Non-coffee'&&!p.soldOut),other=catalog.products.find((p:{category:string})=>p.category==='Coffee');
 const headers={Origin:BASE,'X-Earvins-Checkout':'1'};const session=await page.request.post('/api/guest/session',{headers,data:{}});expect([200,201]).toContain(session.status());const csrf=(await session.json()).csrfToken;
 const submit=(item:unknown)=>page.request.post('/api/guest/orders',{headers:{...headers,'X-CSRF-Token':csrf,'Idempotency-Key':randomUUID()},data:{tableQr:qr,items:[item]}});
 const valid={productId:product.id,quantity:2,sizeOptionId:product.sizes[1].id,sweetnessOptionId:product.sweetnessOptions[2].id};
 expect((await submit({productId:product.id,quantity:1})).status()).toBe(422);
 expect((await submit({...valid,sizeOptionId:undefined})).status()).toBe(422);expect((await submit({...valid,sweetnessOptionId:undefined})).status()).toBe(422);
 expect((await submit({...valid,sizeOptionId:other.sizes[0].id})).status()).toBe(422);expect((await submit({...valid,sweetnessOptionId:other.sweetnessOptions[0].id})).status()).toBe(422);
 expect((await submit({...valid,price:0,total:0})).status()).toBe(400);
 await page.goto(`/product/${product.id}`);await page.getByRole('radio',{name:/^22oz /}).check();await page.getByRole('radio',{name:'Sweeter',exact:true}).check();await page.getByRole('button',{name:'Increase quantity'}).click();await expect(page.locator('.total')).toContainText('₱2.00');await page.screenshot({path:`test-results/${info.project.name}-non-coffee-options.png`,fullPage:true});
 await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page).toHaveURL(/\/cart$/);await page.reload();await expect(page.locator('.summary-row')).toContainText('22oz');await expect(page.locator('.summary-row')).toContainText('Sweeter');
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(/\/order\/[\da-f-]+$/);const id=page.url().split('/').at(-1)!;created.add(id);
 const saved=JSON.parse(await adminSql(`select jsonb_build_object('price',i.unit_price,'quantity',i.quantity,'labels',(select jsonb_agg(label_snapshot order by kind)from public.order_item_customizations where order_item_id=i.id),'sweetnessCharge',(select price_snapshot from public.order_item_customizations where order_item_id=i.id and kind='sweetness'))from public.order_items i where order_id=${q(id)};`));expect(saved).toEqual({price:1,quantity:2,labels:['22oz','Sweeter'],sweetnessCharge:0});await page.reload();await expect(page.locator('main')).toContainText('Sweeter');
});

test('Vietnamese reference options persist through cart, refresh and authoritative checkout',async({page},info)=>{
 await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');
 await page.goto(`/product/${vietnameseReference.productId}`);
 await expect(page.locator('main img')).toHaveCount(0);
 for(const size of vietnameseReference.sizes)await expect(page.getByRole('radio',{name:new RegExp(`^${size.label} `)})).toBeVisible();
 for(const label of vietnameseReference.sweetness)await expect(page.getByRole('radio',{name:label,exact:true})).toBeVisible();
 await page.getByRole('radio',{name:/^22oz /}).check();await page.getByRole('radio',{name:'Less Sweet',exact:true}).check();
 await expect(page.locator('.total')).toContainText('₱1.00');await page.getByRole('button',{name:'Increase quantity'}).click();await expect(page.locator('.total')).toContainText('₱2.00');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/${info.project.name}-drink-options.png`});
 await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page.locator('.summary-row')).toContainText('22oz');await expect(page.locator('.summary-row')).toContainText('Less Sweet');
 await page.reload();await expect(page.locator('.summary-row')).toContainText('Less Sweet');
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(/\/order\/[\da-f-]+$/);const id=page.url().split('/').at(-1)!;created.add(id);
 const saved=JSON.parse(await adminSql(`select jsonb_build_object('price',i.unit_price,'quantity',i.quantity,'labels',(select jsonb_agg(label_snapshot order by kind)from public.order_item_customizations where order_item_id=i.id))from public.order_items i where i.order_id=${q(id)};`));
 expect(saved).toEqual({price:1,quantity:2,labels:['22oz','Less Sweet']});await expect(page.locator('.order-panel .total')).toContainText('₱2.00');await page.reload();await expect(page.locator('main')).toContainText('22oz');await expect(page.locator('main')).toContainText('Less Sweet');
});

test('synthetic size-price display recalculates without editing actual menu prices',async({page})=>{
 // Browser-only fixture: no actual product price or approval flags are changed.
 await page.route('**/api/catalog',async route=>{const response=await route.fetch();const data=await response.json();const p=data.products.find((x:{id:string})=>x.id===vietnameseReference.productId);p.sizes.find((s:{label:string})=>s.label==='22oz').price=2;await route.fulfill({response,json:data});});
 await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');await page.goto(`/product/${vietnameseReference.productId}`);
 await expect(page.locator('.total')).toContainText('₱1.00');await page.getByRole('radio',{name:/^22oz /}).check();await expect(page.locator('.total')).toContainText('₱2.00');await page.getByRole('button',{name:'Increase quantity'}).click();await expect(page.locator('.total')).toContainText('₱4.00');
 await page.getByRole('radio',{name:/^16oz /}).check();await expect(page.locator('.total')).toContainText('₱2.00');
});
test('real catalog, QR, customization, durable cart, checkout, queue and status refresh',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');await expect(page.locator('.product-row')).toHaveCount(39);
 await expect(page.locator('main')).not.toContainText(/LOCAL TEST MENU|Temporary local test price|Owner review pending|Ordering disabled|Proposed identity|Demo menu/);
 await expect(page.locator('.product-photo').first()).toBeVisible();await expect.poll(()=>page.locator('.product-photo').first().evaluate((e:HTMLImageElement)=>e.complete&&e.naturalWidth>0)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/${info.project.name}-real-menu.png`});
 await page.getByRole('link',{name:/^Add /}).first().click();await expect(page.locator('main img')).toHaveCount(0);await expect(page.locator('fieldset')).toHaveCount(2);
 await page.getByLabel('Special instructions (optional)').fill('Local browser workflow '+randomUUID());await page.getByRole('button',{name:'Increase quantity'}).click();await page.getByRole('button',{name:'Add to cart',exact:true}).click();
 await expect(page).toHaveURL(/\/cart$/);await expect(page.locator('.total')).toContainText('₱2.00');await page.reload();await expect(page.locator('.summary-row')).toHaveCount(1);await expect(page.locator('main img')).toHaveCount(0);
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(/\/order\/[\da-f-]+$/);
 const id=page.url().split('/').at(-1)!;created.add(id);await expect(page.getByText('Pending Payment',{exact:true})).toBeVisible();await expect(page.locator('.order-panel .total')).toContainText('₱2.00');
 const db=JSON.parse(await adminSql(`select jsonb_build_object('queue',queue_number,'total',total_amount,'local',is_local_test)from public.orders where id=${q(id)};`));expect(db.local).toBe(true);expect(db.total).toBe(2);await expect(page.locator('.order-panel>h2 span')).toHaveText(String(db.queue).padStart(3,'0'));
 await page.reload();await expect(page.getByText('Pending Payment',{exact:true})).toBeVisible();await expect(page.locator('main img')).toHaveCount(0);
 const cookies=await page.context().cookies();expect(cookies.find(c=>c.name==='earvins_local_guest')).toMatchObject({httpOnly:true,sameSite:'Lax',secure:false});
 const foreign=await page.context().browser()!.newContext();try{const r=await foreign.request.get(`${BASE}/api/guest/orders/${id}`);expect(r.status()).toBe(401);}finally{await foreign.close();}
 await page.getByRole('link',{name:'View order status'}).click();
 // Authorized DB workflow simulation only: admin UI integration is NOT implemented.
 for(const [from,to] of [['Pending Payment','Preparing'],['Preparing','Ready for Pickup'],['Ready for Pickup','Completed']]){
  await adminSql(`begin;select set_config('request.jwt.claim.sub',${q(actor)},true);select set_config('request.jwt.claims','{"aal":"aal2"}',true);set local role authenticated;select public.transition_order(${q(id)},${q(from)},${q(to)});commit;`);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));await expect(page.getByText(to,{exact:true})).toBeVisible();
 }
 await page.screenshot({path:`test-results/${info.project.name}-real-order.png`});expect(errors).toEqual([]);
});
test('lost committed response survives reload and retries the same idempotency key',async({page})=>{
 await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');await page.getByRole('link',{name:/^Add /}).first().click();await page.getByRole('button',{name:'Add to cart',exact:true}).click();let key='';
 await page.route('**/api/guest/orders',async route=>{key=route.request().headers()['idempotency-key'];const response=await route.fetch();const data=await response.json();if(data.order?.id)created.add(data.order.id);await route.abort('connectionfailed');},{times:1});
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page.locator('main').getByRole('alert')).toContainText('Reconnect');expect(created.size).toBe(1);const id=[...created][0];
 await page.reload();await expect(page.locator('.summary-row')).toHaveCount(1);expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('earvins-live-cart-v1')!).pending.key)).toBe(key);
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(new RegExp(`/order/${id}$`));expect(await adminSql(`select count(*) from public.orders where id=${q(id)};`)).toBe('1');
});
test('offline cart, QR validation and cross-origin mutation rejection',async({page,request})=>{
 await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');await page.getByRole('link',{name:/^Add /}).first().click();await page.getByRole('button',{name:'Add to cart',exact:true}).click();
 await expect(page).toHaveURL(/\/cart$/);await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeEnabled();await page.context().setOffline(true);await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeDisabled();await expect(page.locator('main').getByRole('alert')).toBeVisible();await page.context().setOffline(false);await page.reload();await expect(page.locator('.summary-row')).toHaveCount(1);await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeEnabled();
 const r=await request.post('/api/table',{headers:{Origin:BASE,'X-Earvins-Checkout':'1'},data:{tableQr:randomUUID()}});expect(r.status()).toBe(422);
 expect((await request.post('/api/guest/session',{headers:{Origin:'https://evil.invalid','X-Earvins-Checkout':'1'},data:{}})).status()).toBe(403);
 const rows=JSON.parse(await adminSql('select jsonb_agg(jsonb_build_object(\'number\',table_number,\'qr\',qr_identifier))from public.cafe_tables where table_number between 1 and 8;'));
 for(const t of rows){const result=await request.post('/api/table',{headers:{Origin:BASE,'X-Earvins-Checkout':'1'},data:{tableQr:t.qr}});expect(result.status()).toBe(200);expect((await result.json()).number).toBe(t.number);}
});
test('two tabs share one checkout reservation and create only one order',async({page})=>{
 await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');await page.getByRole('link',{name:/^Add /}).first().click();await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page).toHaveURL(/\/cart$/);
 const second=await page.context().newPage();second.on('response',async r=>{if(r.url().endsWith('/api/guest/orders')&&r.ok()){try{created.add((await r.json()).order.id);}catch{}}});
 try{
  await second.goto(`/menu?qr=${qr}`);await expect(second.locator('.table-indicator')).toHaveText('Table 5');await second.goto('/cart');await expect(second.getByRole('button',{name:'Place order',exact:true})).toBeEnabled();
  const click=()=>{const el=Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Place order');el?.click();};
  await Promise.all([page.evaluate(click),second.evaluate(click)]);await expect.poll(()=>created.size).toBe(1);await expect.poll(()=>page.url().includes('/order/')||second.url().includes('/order/')).toBe(true);
  expect(await adminSql(`select count(*)from public.orders where id in(${[...created].map(q).join(',')});`)).toBe('1');
 }finally{await second.close();}
});
