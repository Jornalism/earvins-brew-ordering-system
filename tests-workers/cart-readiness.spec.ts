import {test,expect} from '@playwright/test';
import {guardLocal,adminSql} from '../scripts/local-guest-db-tools.mjs';
for(const waitForTable of [false,true]){
 test(`cart survives second drink after full navigation ${waitForTable?'after QR readiness':'while QR revalidation is delayed'}`,async({page})=>{
  await guardLocal();const qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5 and is_active;');
  await page.goto(`/menu?qr=${qr}`);await expect(page.locator('.table-indicator')).toHaveText('Table 5');
  const c=await(await page.request.get('/api/catalog')).json();const first=c.products.find((p:{category:string;soldOut:boolean})=>p.category==='Coffee'&&!p.soldOut),second=c.products.find((p:{category:string;soldOut:boolean})=>p.category==='Non-coffee'&&!p.soldOut);
  const validated=page.waitForResponse(r=>r.url().endsWith('/api/table')&&r.ok());await page.goto(`/product/${first.id}`);await validated;
  await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page).toHaveURL(/\/cart$/);await expect(page.locator('.summary-row')).toHaveCount(1);
  await page.route('**/api/table',async route=>{await new Promise(r=>setTimeout(r,1500));await route.continue();});
  const revalidated=page.waitForResponse(r=>r.url().endsWith('/api/table')&&r.ok());await page.goto(`/product/${second.id}`);
  if(waitForTable)await revalidated;
  else{await expect(page.getByRole('button',{name:'Add to cart',exact:true})).toBeDisabled();await expect(page.locator('p[role="status"]')).toContainText('Validating your table');await revalidated;}
  await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page).toHaveURL(/\/cart$/);await expect(page.locator('.summary-row')).toHaveCount(2);
  await page.reload();await expect(page.locator('.summary-row')).toHaveCount(2);
  const thirdValidation=page.waitForResponse(r=>r.url().endsWith('/api/table')&&r.ok());await page.goto(`/product/${first.id}`);await thirdValidation;
  // Two synchronous submit events must not duplicate a single Add action.
  await page.locator('form.customization').evaluate((form:HTMLFormElement)=>{form.requestSubmit();form.requestSubmit();});
  await expect(page).toHaveURL(/\/cart$/);await expect(page.locator('.summary-row')).toHaveCount(3);
  const rejected=page.waitForResponse(r=>r.url().endsWith('/api/table')&&r.status()===422);
  await page.goto(`/product/${second.id}?qr=00000000-0000-4000-8000-000000000000`);await rejected;
  await expect(page.getByRole('button',{name:'Add to cart',exact:true})).toBeDisabled();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('earvins-live-cart-v1')!).cart.length)).toBe(3);
  // Browsing/cart only: no guest creation, order writes or fixture cleanup.
 });
}
