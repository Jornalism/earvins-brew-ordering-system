import {test,expect}from'@playwright/test';
import {execFileSync}from'node:child_process';
test('rapid quantities, Add, uncertain checkout retry and refresh retain one checkout identity',async({page})=>{
 const qr=execFileSync(process.execPath,['--input-type=module','-e',"import{guardLocal,adminSql}from'./scripts/local-guest-db-tools.mjs';await guardLocal();console.log(await adminSql('select qr_identifier from public.cafe_tables where table_number=5 and is_active;'));"],{cwd:process.cwd(),windowsHide:true,encoding:'utf8'}).trim();
 let submissions=0;const keys:string[]=[];let dropped=true;
 // Every guest operation is intercepted. No real guest sessions/orders are created.
 await page.route('**/api/guest/**',async route=>{
  if(new URL(route.request().url()).pathname==='/api/guest/session'){await route.fulfill({json:{csrfToken:'browser-only-fixture'}});return;}
  if(route.request().method()==='POST'){
   submissions++;keys.push(route.request().headers()['idempotency-key']);await new Promise(r=>setTimeout(r,300));
   if(dropped){dropped=false;await route.abort('connectionreset');return;}
   await route.fulfill({status:503,headers:{'Retry-After':'1'},json:{error:'BACKEND_UNAVAILABLE'}});return;
  }
  await route.fulfill({status:404,json:{error:'NOT_FOUND'}});
 });
 await page.goto('/menu?qr='+qr);await expect(page.locator('.table-indicator')).toHaveText('Table 5');
 const catalog=await(await page.request.get('/api/catalog')).json();const product=catalog.products.find((p:{category:string;soldOut:boolean})=>p.category==='Coffee'&&!p.soldOut);
 await page.goto('/product/'+product.id);const add=page.getByRole('button',{name:'Add to cart',exact:true});await expect(add).toBeEnabled();
 await page.getByRole('button',{name:'Increase quantity'}).evaluate((b:HTMLButtonElement)=>{b.click();b.click();b.click();});
 await expect(page.getByLabel('Quantity',{exact:true})).toHaveText('4');
 await page.locator('form.customization').evaluate((f:HTMLFormElement)=>{f.requestSubmit();f.requestSubmit();});
 await expect(page).toHaveURL(/\/cart$/);await expect(page.locator('.summary-row')).toHaveCount(1);await expect(page.locator('.line-price small')).toHaveText('4x');
 const place=page.getByRole('button',{name:'Place order',exact:true});await expect(place).toBeEnabled();
 await place.evaluate((b:HTMLButtonElement)=>{b.click();b.click();b.click();});await expect(page.locator('p[role="alert"]')).toContainText("couldn't confirm your order yet");expect(submissions).toBe(1);
 await page.reload();await expect(page.locator('.summary-row')).toHaveCount(1);await page.getByRole('button',{name:'Place order',exact:true}).click();
 await expect(page.locator('p[role="alert"]')).toContainText("couldn't confirm your order yet");expect(submissions).toBe(2);expect(keys[0]).toBe(keys[1]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
