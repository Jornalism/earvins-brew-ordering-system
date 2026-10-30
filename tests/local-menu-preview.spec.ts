import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
type Manifest={categories:{name:string}[];products:{id:string;category:string}[];preservedWebps:Record<string,{sha256:string}>};
const load=async()=>JSON.parse(await readFile('docs/local-test-catalog.json','utf8')) as Manifest;
test('local preview: all entries, compact responsive rows, original logo and disabled ordering',async({page},info)=>{
  const m=await load(),errors:string[]=[],forbiddenRequests:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{const u=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname)){forbiddenRequests.push('external');return route.abort();}if(u.pathname.startsWith('/api/guest/'))forbiddenRequests.push('guest');await route.continue();});
  await page.goto('/local-menu-preview');
  await expect(page.getByRole('note')).toContainText('All prices ₱1.00');
  const logo=page.locator('.brand-logo');await expect(logo).toHaveAttribute('alt','Earvin’s Brew Café & Bakery');
  expect(await logo.evaluate((el:HTMLImageElement)=>Math.abs(el.width/el.height-1012/527))).toBeLessThan(.03);
  await expect(page.getByRole('button',{name:'Cart disabled in preview'})).toBeDisabled();
  const ids=new Set<string>();
  for(const c of m.categories){
    const button=page.getByRole('button',{name:c.name,exact:true});await button.click();
    await expect(button).toHaveAttribute('aria-pressed','true');
    const expected=m.products.filter(p=>p.category===c.name);const rows=page.locator('.product-row');await expect(rows).toHaveCount(expected.length);
    for(const id of await rows.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-product-id')!)))ids.add(id);
    expect(await rows.evaluateAll(nodes=>nodes.every(n=>{const info=n.querySelector('.product-info')!.getBoundingClientRect(),add=n.querySelector('button')!.getBoundingClientRect();return info.right<=add.left&&add.width>=44;}))).toBe(true);
    expect(await page.locator('.product-row strong').allTextContents()).toEqual(expected.map(()=>'₱1.00'));
    expect(await rows.locator('button:not(:disabled)').count()).toBe(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(!expected.length)await expect(page.getByText('No items are available in this category yet.')).toBeVisible();
    if(['Coffee','Pastries','Add-ons'].includes(c.name)){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`test-results/${info.project.name}-local-preview-${c.name}.png`});}
    const box=await button.boundingBox(),nav=await page.locator('.categories').boundingBox();expect(box!.x).toBeGreaterThanOrEqual(nav!.x);expect(box!.x+box!.width).toBeLessThanOrEqual(nav!.x+nav!.width+1);
  }
  expect(ids.size).toBe(108);expect(errors).toEqual([]);expect(forbiddenRequests).toEqual([]);
  await expect(page.locator('main a[href^="/product/"]')).toHaveCount(0);
});
test('preview disabled by default; foreign hosts/origins and mutations denied',async({request})=>{
  expect((await request.get('http://127.0.0.1:3104/local-menu-preview')).status()).toBe(404);
  expect((await request.get('http://127.0.0.1:3104/api/local-menu-preview/images/P001')).status()).toBe(404);
  const blockedHeaders:Record<string,string>[]=[{Host:'evil.invalid'},{Origin:'https://evil.invalid'},{'Sec-Fetch-Site':'cross-site'}];
  for(const headers of blockedHeaders)expect((await request.get('/api/local-menu-preview/images/P001',{headers})).status()).toBe(404);
  expect((await request.post('/api/local-menu-preview/images/P001')).status()).toBe(405);
  expect((await request.get('/api/local-menu-preview/images/P999')).status()).toBe(404);
  const html=await (await request.get('/local-menu-preview')).text();expect(html).not.toContain('C:\\Users');expect(html).not.toContain('webpSha256');
});
test('all 114 preserved WebPs served byte-identically without upload or modification',async({request},info)=>{
  test.skip(info.project.name!=='mobile','One complete image sweep is sufficient');
  const m=await load();for(const [id,image] of Object.entries(m.preservedWebps)){const r=await request.get(`/api/local-menu-preview/images/${id}`);expect(r.status()).toBe(200);expect(r.headers()['content-type']).toBe('image/webp');expect(r.headers()['cache-control']).toContain('no-store');const b=await r.body();expect(b.length).toBeLessThanOrEqual(1048576);expect(createHash('sha256').update(b).digest('hex')).toBe(image.sha256);}
});
