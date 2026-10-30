import {test,expect} from '@playwright/test';
test('private catalog/image validators reduce bytes without shared caching',async({request})=>{
 const first=await request.get('/api/catalog');expect(first.status()).toBe(200);
 const data=await first.json(),etag=first.headers().etag;expect(etag).toBeTruthy();
 const next=await request.get('/api/catalog',{headers:{'If-None-Match':etag}});expect(next.status()).toBe(304);expect((await next.body()).length).toBe(0);
 const image=await request.get(data.products[0].image);expect(image.status()).toBe(200);expect(image.headers()['cache-control']).toContain('private');expect(image.headers()['cdn-cache-control']).toBe('no-store');
 const cached=await request.get(data.products[0].image,{headers:{'If-None-Match':image.headers().etag}});expect(cached.status()).toBe(304);expect((await cached.body()).length).toBe(0);
 const denied=await request.get(data.products[0].image,{headers:{Origin:'https://untrusted.invalid','If-None-Match':image.headers().etag}});expect(denied.status()).toBe(404);expect(denied.headers()['cache-control']).toBe('no-store');
});
test('category and rapid focus switches reuse catalog; later validation receives 304',async({page})=>{
 let count=0;const statuses:number[]=[];page.on('response',r=>{if(r.url().endsWith('/api/catalog')){count++;statuses.push(r.status());}});
 await page.goto('/menu');await expect(page.locator('.product-row').first()).toBeVisible();const initial=count;
 for(const name of ['Non-coffee','Pastries','Coffee'])await page.getByRole('button',{name,exact:true}).click();
 for(let n=0;n<3;n++)await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.waitForTimeout(300);expect(count).toBe(initial);
 await page.clock.install();await page.clock.fastForward(11000);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>count).toBe(initial+1);expect(statuses.at(-1)).toBe(304);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('tracking uses status-specific cadence and stops completely at terminal state',async({page})=>{
 await page.clock.install();let count=0;let status='Pending Payment';
 const id='00000000-0000-4000-8000-000000000005';
 await page.route('**/api/guest/orders/'+id,async route=>{count++;await route.fulfill({json:{order:{id,queue_number:1,table_number:5,status,items:[{name:'Polling fixture',quantity:1,unit_price:1,note:'',customizations:[]}]}}});});
 await page.goto('/order/'+id+'/status');await expect(page.getByText('Pending Payment',{exact:true})).toBeVisible();expect(count).toBe(1);
 await page.clock.fastForward(10000);expect(count).toBe(1);
 status='Preparing';await page.clock.fastForward(10001);await expect(page.getByText('Preparing',{exact:true})).toBeVisible();expect(count).toBe(2);
 status='Ready for Pickup';await page.clock.fastForward(10001);await expect(page.getByText('Ready for Pickup',{exact:true})).toBeVisible();expect(count).toBe(3);
 status='Completed';await page.clock.fastForward(20001);await expect(page.getByText('Completed',{exact:true})).toBeVisible();expect(count).toBe(4);
 await page.clock.fastForward(60000);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));expect(count).toBe(4);
});
test('hidden/offline tracking pauses and resumes; Retry-After survives focus events',async({page})=>{
 await page.clock.install();let count=0,fail=false;
 const id='00000000-0000-4000-8000-000000000006';
 await page.route('**/api/guest/orders/'+id,async route=>{count++;await route.fulfill(fail?{status:429,headers:{'Retry-After':'60'},json:{error:'REQUEST_LIMIT'}}:{json:{order:{id,queue_number:1,table_number:5,status:'Preparing',items:[]}}});});
 await page.goto('/order/'+id+'/status');await expect(page.getByText('Preparing',{exact:true})).toBeVisible();
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
 await page.clock.fastForward(60000);expect(count).toBe(1);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});await expect.poll(()=>count).toBe(2);
 fail=true;await page.clock.fastForward(10001);await expect.poll(()=>count).toBe(3);
 for(let n=0;n<3;n++)await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.clock.fastForward(30000);expect(count).toBe(3);
 fail=false;await page.clock.fastForward(30001);await expect.poll(()=>count).toBe(4);
});
test('offline tracking recovers once; Cancelled remains terminal',async({page})=>{
 await page.clock.install();let count=0,status='Pending Payment';const id='00000000-0000-4000-8000-000000000007';
 await page.route('**/api/guest/orders/'+id,async route=>{count++;await route.fulfill({json:{order:{id,queue_number:1,table_number:5,status,items:[]}}});});
 await page.goto('/order/'+id+'/status');await expect(page.getByText('Pending Payment',{exact:true})).toBeVisible();
 await page.context().setOffline(true);await page.clock.fastForward(60000);expect(count).toBe(1);
 await page.context().setOffline(false);await expect.poll(()=>count).toBe(2);
 status='Cancelled';await page.clock.fastForward(20001);await expect(page.getByText('Cancelled',{exact:true})).toBeVisible();expect(count).toBe(3);
 await page.clock.fastForward(60000);expect(count).toBe(3);
});
