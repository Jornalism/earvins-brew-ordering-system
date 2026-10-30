import {test,expect,type Page} from '@playwright/test';
import{resolve}from'node:path';
const one='11111111-1111-4111-8111-111111111111',two='22222222-2222-4222-8222-222222222222';
const category='33333333-3333-4333-8333-333333333333',section='44444444-4444-4444-8444-444444444444';
async function fixture(page:Page){
 let sessionStatus=200,mutationStatus=200,mutations=0,images=0;
 const products=[one,two].map((id,i)=>({id,name:'Reliability fixture '+(i+1),description:'Browser-only fixture, not a database record.',category_id:category,menu_section_id:section,base_price:1,updated_at:'2026-10-21T00:00:00Z',is_available:true,is_archived:false,price_is_approved:false,price_is_test_placeholder:true,price_revision:1,product_sizes:[],product_sweetness_options:[]}));
 const orders=[{id:one,queue_number:1,table_number_snapshot:5,status:'Pending Payment',total_amount:1,created_at:'2026-10-21T00:00:00Z',payment_confirmed_at:null,order_items:[],order_refunds:[],order_status_history:[]}];
 await page.route('**/api/admin/**',async route=>{
  const action=new URL(route.request().url()).pathname.split('/').pop();
  if(action==='image'){images++;await route.fulfill({status:404,body:''});return;}
  if(action==='session'){await route.fulfill({status:sessionStatus,json:sessionStatus===200?{user:{email:'fixture@example.invalid',role:'developer',verified:true,canCancelPaid:true,canRefund:true},factors:[]}:{error:sessionStatus===401?'LOGIN_REQUIRED':'UNAVAILABLE'}});return;}
  if(action==='catalog'){await route.fulfill({json:{products,categories:[{id:category,name:'Coffee'}],sections:[{id:section,name:'Iced Coffee',sort_order:0,is_active:true,updated_at:'2026-10-21T00:00:00Z'}]}});return;}
  if(action==='tables'){await route.fulfill({json:{tables:[{id:one,table_number:5,qr_identifier:two,is_active:true}]}});return;}
  if(action==='orders'){await route.fulfill({json:{orders}});return;}
  if(route.request().method()==='POST'){
   mutations++;await new Promise(r=>setTimeout(r,300));
   if(mutationStatus!==200){await route.fulfill({status:mutationStatus,headers:{'Retry-After':'1'},json:{error:mutationStatus===409?'RELOAD_PRODUCT':'UNAVAILABLE'}});return;}
   const b=route.request().postDataJSON();const p=products.find(p=>p.id===b.id);
   if(p&&b.expectedUpdatedAt&&b.expectedUpdatedAt!==p.updated_at){await route.fulfill({status:409,json:{error:'RELOAD_PRODUCT'}});return;}
   if(p){Object.assign(p,b.fields||b.details||{});p.updated_at='2026-10-21T00:00:01Z';}
   if(action==='transition'){if(orders[0].status!==b.expected){await route.fulfill({status:409,json:{error:'STATE_CONFLICT'}});return;}orders[0].status=b.next;}
   await route.fulfill({json:{ok:true,product:p}});return;
  }
  await route.fulfill({status:404,json:{error:'NOT_FOUND'}});
 });
 await page.goto('/admin/products');await expect(page.getByRole('heading',{name:'Product Management',exact:true})).toBeVisible();
 return {products,setSession:(n:number)=>{sessionStatus=n;},setMutation:(n:number)=>{mutationStatus=n;},count:()=>mutations,imageCount:()=>images};
}
test('temporary session 503 does not discard the authenticated dashboard',async({page})=>{
 const f=await fixture(page);f.setSession(503);const response=page.waitForResponse(r=>r.url().endsWith('/api/admin/session'));
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await response;
 await expect(page.getByRole('heading',{name:'Product Management',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Staff sign in'})).toHaveCount(0);
});
for(const status of[401,403])test(`confirmed session HTTP ${status} rejects dashboard access`,async({page})=>{
 const f=await fixture(page);f.setSession(status);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.getByRole('heading',{name:'Staff sign in'})).toBeVisible();
});
test('editor synchronous repeated submit sends one write and preserves failed input',async({page})=>{
 const f=await fixture(page);await page.locator(`[data-product-id="${one}"]`).getByRole('button',{name:'Edit',exact:true}).click();
 const editor=page.getByRole('form',{name:'Edit product'});await editor.getByLabel('Product name',{exact:true}).fill('Edited fixture');f.setMutation(409);
 await editor.evaluate((el:HTMLFormElement)=>{el.requestSubmit();el.requestSubmit();});
 await expect(editor.getByRole('alert')).toContainText('updated elsewhere');expect(f.count()).toBe(1);
 await expect(editor.getByLabel('Product name',{exact:true})).toHaveValue('Edited fixture');
});
test('archive duplicate activation and restore reconcile the correct card',async({page})=>{
 const f=await fixture(page);page.on('dialog',d=>void d.accept());
 await page.locator(`[data-product-id="${one}"]`).getByRole('button',{name:'Archive',exact:true}).evaluate((b:HTMLButtonElement)=>{b.click();b.click();});
 await expect(page.locator(`[data-product-id="${one}"]`)).toHaveCount(0);expect(f.count()).toBe(1);
 await page.getByLabel('Show archived products').check();const card=page.locator(`[data-product-id="${one}"]`);
 await card.getByRole('button',{name:'Restore',exact:true}).click();await expect(card).toHaveCount(0);expect(f.count()).toBe(2);
});
test('category same-frame submit creates only one simulated operation',async({page})=>{
 const f=await fixture(page);await page.getByRole('button',{name:'Manage Categories',exact:true}).evaluate((b:HTMLButtonElement)=>{b.click();b.click();});
 const form=page.getByRole('form',{name:'Menu section editor'});await form.getByLabel('Section name').fill('Simulated section');
 await form.evaluate((el:HTMLFormElement)=>{el.requestSubmit();el.requestSubmit();});await expect(page.getByRole('status')).toContainText('Category saved');expect(f.count()).toBe(1);
});
test('table repeated save sends one simulated creation',async({page})=>{
 const f=await fixture(page);await page.getByRole('link',{name:'Table QR',exact:true}).click();await page.getByRole('button',{name:'+ Add Table',exact:true}).click();
 await page.getByLabel('Table number',{exact:true}).fill('9');const form=page.locator('form.admin-editor');
 await form.evaluate((el:HTMLFormElement)=>{el.requestSubmit();el.requestSubmit();});await expect(form).toHaveCount(0);expect(f.count()).toBe(1);
});
test('admin layout does not overflow',async({page})=>{
 await fixture(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('availability refresh does not redownload every product thumbnail',async({page})=>{
 const f=await fixture(page);await expect.poll(()=>f.imageCount()).toBe(2);
 await page.getByRole('switch',{name:'Reliability fixture 1 available'}).click();
 await expect(page.getByRole('switch',{name:'Reliability fixture 1 available'})).toHaveAttribute('aria-checked','false');
 expect(f.imageCount()).toBe(2);
});
test('Developer draft duplicate submit sends one creation and one image request',async({page})=>{
 const f=await fixture(page);await page.getByRole('button',{name:'+ Add Product',exact:true}).evaluate((b:HTMLButtonElement)=>{b.click();b.click();});const form=page.getByRole('form',{name:'Add product draft'});
 await form.getByLabel('Product name',{exact:true}).fill('Browser-only draft fixture');await form.getByRole('combobox').nth(0).selectOption(category);await form.getByRole('combobox').nth(1).selectOption(section);
 await form.getByLabel('Base price (₱)',{exact:true}).fill('1');await form.locator('input[type="file"]').setInputFiles(resolve('generated-assets/phase5k/fc9de43c-0819-5b89-8a80-e1a735bfe63a.webp'));
 await form.evaluate((el:HTMLFormElement)=>{el.requestSubmit();el.requestSubmit();});await expect(page.locator('p[role="status"]')).toContainText('Draft saved privately');expect(f.count()).toBe(2);
});
test('repeated payment and pickup actions issue one mutation per expected transition',async({page})=>{
 const f=await fixture(page);await page.getByRole('link',{name:'Order Queue',exact:true}).click();
 for(const name of['Confirm Payment','Mark Ready','Complete Order']){
  await page.getByRole('button',{name,exact:true}).evaluate((b:HTMLButtonElement)=>{b.click();b.click();b.click();});
  await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0);
 }
 expect(f.count()).toBe(3);await page.getByRole('link',{name:'Order History',exact:true}).click();await expect(page.locator('.status-badge')).toHaveText('Completed');
});
test('two editors keep stale-version rejection instead of overwriting',async({page,context})=>{
 const first=await fixture(page),other=await context.newPage(),second=await fixture(other);
 for(const p of[page,other])await p.locator(`[data-product-id="${one}"]`).getByRole('button',{name:'Edit',exact:true}).click();
 await page.getByRole('form',{name:'Edit product'}).getByLabel('Product name',{exact:true}).fill('First tab saved');await page.getByRole('button',{name:'Save product',exact:true}).click();await expect(page.getByRole('status')).toContainText('Product saved');
 Object.assign(second.products[0],first.products[0]); // Mirror the shared authoritative fixture, not browser state.
 await other.getByRole('form',{name:'Edit product'}).getByLabel('Product name',{exact:true}).fill('Second tab unsaved');await other.getByRole('button',{name:'Save product',exact:true}).click();
 await expect(other.locator('p[role="alert"]')).toContainText('updated elsewhere');await expect(other.getByRole('form',{name:'Edit product'}).getByLabel('Product name',{exact:true})).toHaveValue('Second tab unsaved');await other.close();
});
test('same-frame product activation submits one mutation and leaves other products usable',async({page})=>{
 const f=await fixture(page);const control=page.getByRole('switch',{name:'Reliability fixture 1 available'});
 await control.evaluate((el:HTMLButtonElement)=>{el.click();el.click();el.click();});
 await expect(control).toBeDisabled();await expect(page.getByRole('switch',{name:'Reliability fixture 2 available'})).toBeEnabled();
 await expect(control).toHaveAttribute('aria-checked','false');expect(f.count()).toBe(1);
});
for(const status of[409,429,503])test(`product HTTP ${status} preserves session and explains failure`,async({page})=>{
 const f=await fixture(page);f.setMutation(status);await page.getByRole('switch',{name:'Reliability fixture 1 available'}).click();
 await expect(page.locator('p[role="alert"]')).toContainText(status===429?'Too many requests':status===409?'updated elsewhere':"couldn't confirm");
 await expect(page.getByRole('heading',{name:'Product Management',exact:true})).toBeVisible();expect(f.count()).toBe(1);
});
