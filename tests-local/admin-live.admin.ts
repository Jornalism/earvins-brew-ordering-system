import {test,expect} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {guardLocal,adminSql,run,q} from '../scripts/local-guest-db-tools.mjs';
const base='http://127.0.0.1:3106';
function totp(secret:string){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';for(const c of secret)bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');const key=Buffer.from((bits.match(/.{8}/g)||[]).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const d=createHmac('sha1',key).update(counter).digest(),offset=d[d.length-1]&15;return ((d.readUInt32BE(offset)&0x7fffffff)%1000000).toString().padStart(6,'0');}

test('phase 5B read-only MFA admin order visibility canary',async({page})=>{
 await guardLocal();const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),s=JSON.parse(raw.slice(raw.indexOf('{')));expect(s.API_URL).toBe('http://127.0.0.1:54321');
 const service=createClient(s.API_URL,s.SERVICE_ROLE_KEY,{auth:{persistSession:false}}),client=createClient(s.API_URL,s.ANON_KEY,{auth:{persistSession:false}});
 const email=`load-canary-${randomUUID()}@example.test`,password=randomBytes(30).toString('base64url');let user='';
 try{
  const account=await service.auth.admin.createUser({email,password,email_confirm:true});if(account.error)throw Error('LOCAL canary fixture failed');user=account.data.user!.id;
  await adminSql(`insert into public.user_roles(user_id,role)values(${q(user)},'cafe_admin');`);
  if((await client.auth.signInWithPassword({email,password})).error)throw Error('LOCAL canary login failed');
  const enrollment=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable load canary'});if(enrollment.error)throw Error('LOCAL canary MFA failed');
  const secret=enrollment.data.totp.secret;if((await client.auth.mfa.challengeAndVerify({factorId:enrollment.data.id,code:totp(secret)})).error)throw Error('LOCAL canary MFA verification failed');
  await page.waitForTimeout(30500-Date.now()%30000);
  expect((await page.request.get(base+'/api/admin/orders')).status()).toBe(401);
  await page.goto(base+'/admin/orders');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByLabel('Authenticator code').fill(totp(secret));await page.getByRole('button',{name:'Verify MFA'}).click();
  const expected=JSON.parse(await adminSql("begin read only;select coalesce(jsonb_agg(jsonb_build_object('queue',queue_number,'status',status)),'[]')from public.orders where status not in('Completed','Cancelled');rollback;"));
  for(const order of expected){const card=page.getByRole('article',{name:`Queue ${String(order.queue).padStart(3,'0')}`,exact:true});await expect(card).toBeVisible();await expect(card).toContainText(order.status);}
  expect((await page.request.get(base+'/api/admin/orders')).status()).toBe(200);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.reload();for(const order of expected)await expect(page.getByRole('article',{name:`Queue ${String(order.queue).padStart(3,'0')}`,exact:true})).toBeVisible();
  // No order transitions, product edits, screenshots, or secret-bearing traces.
 }finally{
  await client.auth.signOut();if(user){await adminSql(`delete from public.user_roles where user_id=${q(user)};`);if((await service.auth.admin.deleteUser(user)).error)throw Error('LOCAL canary account cleanup failed');}
 }
});

test('MFA cafe-admin can configure size prices and sweetness in the existing editor',async({page,browser})=>{
 await guardLocal();const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),s=JSON.parse(raw.slice(raw.indexOf('{')));expect(s.API_URL).toBe('http://127.0.0.1:54321');
 const service=createClient(s.API_URL,s.SERVICE_ROLE_KEY,{auth:{persistSession:false}}),client=createClient(s.API_URL,s.ANON_KEY,{auth:{persistSession:false}}),product=randomUUID(),name=`Option fixture ${product}`,email=`option-ui-${randomUUID()}@example.test`,password=randomBytes(30).toString('base64url');let user='',order='',guest='';const customer=await browser.newContext();
 try{
  const account=await service.auth.admin.createUser({email,password,email_confirm:true});if(account.error)throw Error('Local fixture account failed');user=account.data.user!.id;
  await adminSql(`insert into public.user_roles(user_id,role)values(${q(user)},'cafe_admin');insert into public.products(id,slug,name,category_id,base_price,is_available,price_is_test_placeholder)select ${q(product)},${q(product)},${q(name)},id,1,false,true from public.categories limit 1;`);
  expect((await client.auth.signInWithPassword({email,password})).error).toBeNull();const enrollment=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable options test'});if(enrollment.error)throw Error('Fixture MFA failed');const secret=enrollment.data.totp.secret;
  expect((await client.auth.mfa.challengeAndVerify({factorId:enrollment.data.id,code:totp(secret)})).error).toBeNull();await page.waitForTimeout(30500-Date.now()%30000);
  await page.goto(base+'/admin/products');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByLabel('Authenticator code').fill(totp(secret));await page.getByRole('button',{name:'Verify MFA'}).click();await expect(page.getByRole('heading',{name:'Product Management'})).toBeVisible();
  await page.getByRole('searchbox').fill(name);await page.getByRole('article',{name,exact:true}).getByRole('button',{name:'Edit',exact:true}).click();
  const sizes=page.getByRole('group',{name:'Size options',exact:true}),sweetness=page.getByRole('group',{name:'Sweetness preferences',exact:true});
  await sizes.getByRole('button',{name:'Add size option'}).click();await sizes.getByLabel('Label',{exact:true}).fill('Fixture 22oz');await sizes.getByLabel('Size price (₱)',{exact:true}).fill('1');await page.getByRole('form',{name:'Edit product'}).getByRole('button',{name:'Save product',exact:true}).click();
  await expect.poll(()=>adminSql(`select count(*)from public.product_sizes where product_id=${q(product)} and label='Fixture 22oz' and price=1;`)).toBe('1');
  await sweetness.getByRole('button',{name:'Add sweetness option'}).click();await sweetness.getByLabel('Label',{exact:true}).fill('Fixture Original');await page.getByRole('form',{name:'Edit product'}).getByRole('button',{name:'Save product',exact:true}).click();
  await expect.poll(()=>adminSql(`select count(*)from public.product_sweetness_options where product_id=${q(product)} and label='Fixture Original';`)).toBe('1');
  await sizes.getByLabel('Label',{exact:true}).fill('Fixture edited');await sizes.getByLabel('Active',{exact:true}).uncheck();await page.getByRole('form',{name:'Edit product'}).getByRole('button',{name:'Save product',exact:true}).click();
  await expect.poll(()=>adminSql(`select count(*)from public.product_sizes where product_id=${q(product)} and label='Fixture edited' and not is_active;`)).toBe('1');
  const cp=await customer.newPage(),qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5;');await cp.goto(base+`/menu?qr=${qr}`);await expect(cp.locator('.table-indicator')).toHaveText('Table 5');
  const catalog=await(await cp.request.get(base+'/api/catalog')).json();
  for(const [category,size,sweet]of[['Coffee','22oz','Sweeter'],['Non-coffee','16oz','Less Sweet']]){
   const drink=catalog.products.find((p:{category:string;soldOut:boolean})=>p.category===category&&!p.soldOut);await cp.goto(base+`/product/${drink.id}`);await cp.getByRole('radio',{name:new RegExp(`^${size} `)}).check();await cp.getByRole('radio',{name:sweet,exact:true}).check();await cp.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(cp).toHaveURL(/\/cart$/);
  }
  await expect(cp.locator('.summary-row')).toHaveCount(2);await cp.reload();await expect(cp.locator('.total')).toContainText('₱2.00');await cp.getByRole('button',{name:'Place order',exact:true}).click();await expect(cp).toHaveURL(/\/order\/[a-f\d-]+$/);order=cp.url().split('/').at(-1)!;guest=await adminSql(`select guest_session_id from public.orders where id=${q(order)};`);
  await page.goto(base+'/admin/orders');const queue=await adminSql(`select queue_number from public.orders where id=${q(order)};`),card=page.getByRole('article',{name:`Queue ${String(queue).padStart(3,'0')}`,exact:true});
  for(const label of['22oz','16oz','Sweeter','Less Sweet'])await expect(card).toContainText(label);await expect(card).toContainText('₱2.00');
 }finally{
  await customer.close();if(order)await adminSql(`begin;set local session_replication_role=replica;delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id=${q(order)});delete from public.order_items where order_id=${q(order)};delete from public.order_status_history where order_id=${q(order)};delete from public.order_refunds where order_id=${q(order)};delete from private.request_events where guest_session_id=${q(guest)};delete from public.orders where id=${q(order)};delete from private.guest_sessions where id=${q(guest)};commit;`);
  await adminSql(`begin;set local session_replication_role=replica;delete from public.product_sizes where product_id=${q(product)};delete from public.product_sweetness_options where product_id=${q(product)};delete from public.products where id=${q(product)};commit;`);
  if(user){await adminSql(`delete from public.user_roles where user_id=${q(user)};`);await service.auth.admin.deleteUser(user);}
 }
});
test('real login MFA product approval and customer-to-staff counter workflow',async({page,browser},info)=>{
 await guardLocal();const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),s=JSON.parse(raw.slice(raw.indexOf('{')));expect(s.API_URL).toBe('http://127.0.0.1:54321');
 const service=createClient(s.API_URL,s.SERVICE_ROLE_KEY,{auth:{persistSession:false}}),client=createClient(s.API_URL,s.ANON_KEY,{auth:{persistSession:false}});
 const email=`admin-ui-${randomUUID()}@example.test`,password=randomBytes(30).toString('base64url');let user='',product='',oldPrice=1,placeholder=true,order='',guest='';const customer=await browser.newContext();
 const post=(path:string,data:unknown)=>page.request.post(base+'/api/admin/'+path,{headers:{Origin:base,'x-earvins-admin':'1'},data});
 try{
  const created=await service.auth.admin.createUser({email,password,email_confirm:true});if(created.error)throw Error('Fixture setup failed');user=created.data.user!.id;await adminSql(`insert into public.user_roles(user_id,role)values(${q(user)},'cafe_admin');`);
  expect((await client.auth.signInWithPassword({email,password})).error).toBeNull();const e=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable test'});expect(e.error).toBeNull();const secret=e.data!.totp.secret;expect((await client.auth.mfa.challengeAndVerify({factorId:e.data!.id,code:totp(secret)})).error).toBeNull();await page.waitForTimeout(30500-Date.now()%30000);
  expect((await page.request.get(base+'/api/admin/catalog')).status()).toBe(401);expect((await page.request.post(base+'/api/admin/login',{headers:{Origin:'https://evil.invalid','x-earvins-admin':'1'},data:{email,password}})).status()).toBe(403);
  await page.goto(base+'/admin/products');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('heading',{name:'Verify authenticator'})).toBeVisible();expect((await page.request.get(base+'/api/admin/catalog')).status()).toBe(403);
  await page.getByLabel('Authenticator code').fill(totp(secret));await page.getByRole('button',{name:'Verify MFA'}).click();await expect(page.getByRole('heading',{name:'Product Management'})).toBeVisible();expect((await page.context().cookies()).filter(c=>c.name.startsWith('earvins_staff_local')).every(c=>c.httpOnly&&c.sameSite==='Strict')).toBe(true);
  const catalog=await (await page.request.get(base+'/api/admin/catalog')).json();const p=catalog.products.find((p:{is_archived:boolean;is_available:boolean;product_sizes:unknown[]})=>!p.is_archived&&p.is_available&&!p.product_sizes.length);product=p.id;oldPrice=Number(p.base_price);placeholder=p.price_is_test_placeholder;
  await page.getByRole('searchbox').fill(p.name);const card=page.getByRole('article',{name:p.name,exact:true});await card.getByRole('button',{name:'Edit',exact:true}).click();await page.getByLabel('Price (₱)',{exact:true}).fill('2');await page.getByRole('button',{name:'Save product',exact:true}).click();await expect(card).toContainText('₱2.00');
  const updated=await (await page.request.get(base+'/api/admin/catalog')).json(),reviewed=updated.products.find((x:{id:string})=>x.id===product);expect((await post('approve',{id:product,revision:reviewed.price_revision,price:2,confirm:true,reason:'Synthetic local browser owner-price approval'})).status()).toBe(200);
  const qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5;'),cp=await customer.newPage();await cp.goto(base+`/menu?qr=${qr}`);await expect(cp.locator('.table-indicator')).toHaveText('Table 5');const menu=await (await cp.request.get(base+'/api/catalog')).json();expect(Number(menu.products.find((x:{id:string})=>x.id===product).price)).toBe(2);
  await cp.goto(base+`/product/${product}`);await cp.getByRole('button',{name:'Add to cart',exact:true}).click();await cp.getByRole('button',{name:'Place order',exact:true}).click();await expect(cp).toHaveURL(/\/order\/[a-f\d-]+$/);order=cp.url().split('/').at(-1)!;guest=await adminSql(`select guest_session_id from public.orders where id=${q(order)};`);
  await page.goto(base+'/admin/orders');const queue=await adminSql(`select queue_number from public.orders where id=${q(order)};`),oc=page.getByRole('article',{name:`Queue ${String(queue).padStart(3,'0')}`,exact:true});await expect(oc).toBeVisible();
  for(const [button,status] of [['Confirm Payment','Preparing'],['Mark Ready','Ready for Pickup'],['Complete Order','Completed']]){await oc.getByRole('button',{name:button,exact:true}).click();await expect.poll(()=>adminSql(`select status from public.orders where id=${q(order)};`)).toBe(status);await cp.reload();await expect(cp.getByText(status,{exact:true})).toBeVisible();}
  await page.goto(base+'/admin/history');await expect(page.getByRole('article',{name:`Queue ${String(queue).padStart(3,'0')}`,exact:true}).getByText('Completed',{exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/${info.project.name}-functional-admin-history.png`});
  expect((await post('product',{id:product,fields:{base_price:3}})).status()).toBe(200);expect(await adminSql(`select price_is_approved from public.products where id=${q(product)};`)).toBe('f');expect(await adminSql(`select total_amount from public.orders where id=${q(order)};`)).toBe('2.00');
  const image=await page.request.get(base+`/api/admin/image?id=${product}`);expect(image.status()).toBe(200);expect((await post('image',{id:product,bytes:(await image.body()).toString('base64')})).status()).toBe(200);
  for(const available of [false,true]){expect((await post('product',{id:product,fields:{is_available:available}})).status()).toBe(200);const m=await (await cp.request.get(base+'/api/catalog')).json();expect(m.products.find((x:{id:string})=>x.id===product).soldOut).toBe(!available);}
  const publishedImage=await cp.request.get(base+`/api/catalog-image/${product}`);expect(publishedImage.status()).toBe(200);const publishedEtag=publishedImage.headers().etag;
  for(const archived of [true,false]){expect((await post('product',{id:product,fields:{is_archived:archived}})).status()).toBe(200);const m=await (await cp.request.get(base+'/api/catalog')).json();expect(m.products.some((x:{id:string})=>x.id===product)).toBe(!archived);const cached=await cp.request.get(base+`/api/catalog-image/${product}`,{headers:{'If-None-Match':publishedEtag}});expect(archived?[404]:[200,304]).toContain(cached.status());}
  await page.goto(base+'/admin/products');await page.reload();await expect(page.getByRole('heading',{name:'Product Management'})).toBeVisible();await page.context().setOffline(true);await page.context().setOffline(false);await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  for(const state of ['banned','deleted','revoked']){try{await adminSql(state==='revoked'?`update public.user_roles set is_active=false where user_id=${q(user)};`:`update auth.users set ${state==='banned'?"banned_until=clock_timestamp()+interval '1 day'":"deleted_at=clock_timestamp()"} where id=${q(user)};`);expect([401,403]).toContain((await post('product',{id:product,fields:{base_price:99}})).status());}finally{await adminSql(`update auth.users set banned_until=null,deleted_at=null where id=${q(user)};update public.user_roles set is_active=true where user_id=${q(user)};`);}}
  expect((await post('logout',{})).status()).toBe(200);expect((await page.request.get(base+'/api/admin/orders')).status()).toBe(401);
 }finally{
  await customer.close();if(order)await adminSql(`begin;set local session_replication_role=replica;delete from public.order_item_customizations where order_item_id in(select id from public.order_items where order_id=${q(order)});delete from public.order_items where order_id=${q(order)};delete from public.order_status_history where order_id=${q(order)};delete from public.order_refunds where order_id=${q(order)};delete from private.request_events where guest_session_id=${q(guest)};delete from public.orders where id=${q(order)};delete from private.guest_sessions where id=${q(guest)};commit;`);
  if(product)await adminSql(`update public.products set base_price=${oldPrice},price_is_test_placeholder=${placeholder} where id=${q(product)};`);if(user){await adminSql(`delete from public.user_roles where user_id=${q(user)};`);await service.auth.admin.deleteUser(user);}
 }
});
