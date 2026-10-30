import{test,expect,type Page}from'@playwright/test';
const id=(n:number)=>`11111111-1111-4111-8111-${String(n).padStart(12,'0')}`,qr=(n:number)=>id(n+100);
const product={id:id(1),name:'SYNTHETIC Drink',category:'Coffee',sectionId:id(10),sectionName:'Synthetic menu',description:'Synthetic fixture only',price:125,soldOut:false,image:'/images/missing-synthetic.png',sizes:[{id:id(2),label:'Small',price:150},{id:id(3),label:'Large',price:175}],sweetnessOptions:[{id:id(4),label:'Original'},{id:id(5),label:'Less Sweet'}]};
test.beforeEach(async({page,request})=>{const reset=await request.post('/__fixture/reset',{headers:{'X-Fixture-Only':'1'}});expect(reset.ok()).toBe(true);page.on('pageerror',e=>console.log('SYNTHETIC_BROWSER_ERROR '+e.message.slice(0,300)));page.on('response',r=>{if(r.status()>=400&&r.request().resourceType()==='script')console.log('SYNTHETIC_SCRIPT_STATUS '+r.status()+' '+new URL(r.url()).pathname);});});
type Body={tableQr:string;items:{productId:string;quantity:number;note:string;sizeOptionId?:string;sweetnessOptionId?:string}[]};
async function backend(page:Page){let dropped=false,dropNext=false,unavailable=false,requests=0;const menu=structuredClone(product);const saved=new Map<string,{body:string;order:Record<string,unknown>}>();
 await page.context().route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url());if(url.origin!=='http://127.0.0.1:3147')return route.abort('blockedbyclient');
  if(url.pathname==='/api/catalog')return route.fulfill({json:{products:[{...menu,soldOut:unavailable}],sections:[{id:id(10),name:'Synthetic menu',sortOrder:0}]}});
  if(url.pathname==='/api/table'){const t=JSON.parse(r.postData()||'{}').tableQr;const number=Array.from({length:8},(_,i)=>i+1).find(n=>qr(n)===t);return route.fulfill({status:number?200:422,json:number?{number}:{error:'INVALID_TABLE'}});}
  if(url.pathname==='/api/guest/session')return route.fulfill({json:{csrfToken:'synthetic-only'}});
  if(url.pathname==='/api/guest/orders'&&r.method()==='POST'){
   requests++;const body=JSON.parse(r.postData()!)as Body,key=r.headers()['idempotency-key'];expect(Object.keys(body).sort()).toEqual(['items','tableQr']);
   for(const item of body.items){expect(Object.keys(item).every(x=>['productId','quantity','note','sizeOptionId','sweetnessOptionId'].includes(x))).toBe(true);expect(item).not.toHaveProperty('price');}
   let entry=saved.get(key);if(entry)expect(entry.body).toBe(r.postData());
   else{const item=body.items[0],unit=menu.sizes.find(x=>x.id===item.sizeOptionId)?.price??menu.price;entry={body:r.postData()!,order:{id:id(500+saved.size),queue_number:saved.size+1,table_number:Array.from({length:8},(_,i)=>i+1).find(n=>qr(n)===body.tableQr),status:'Pending Payment',total:unit*item.quantity,items:[{name:product.name,quantity:item.quantity,unit_price:unit,note:item.note,customizations:[{kind:'size',label:item.sizeOptionId===id(3)?'Large':'Small'},{kind:'sweetness',label:'Original'}]}]}};saved.set(key,entry);}
   if(dropNext&&!dropped){dropped=true;return route.abort('connectionreset');}return route.fulfill({json:{order:entry.order}});
  }
  if(url.pathname.startsWith('/api/guest/orders/')){const entry=[...saved.values()].find(x=>x.order.id===url.pathname.split('/').at(-1));return route.fulfill({status:entry?200:404,json:entry?{order:entry.order}:{error:'NOT_FOUND'}});}
  // No real API (including Admin/Auth) may leave this synthetic browser fixture.
  if(url.pathname.startsWith('/api/'))return route.fulfill({status:403,json:{error:'FIXTURE_DENIED'}});
  return route.continue();
 });
 return{saved,count:()=>requests,drop:()=>{dropNext=true;},soldOut:()=>{unavailable=true;},reprice:()=>{menu.sizes[0].price=160;},removeOriginal:()=>{menu.sweetnessOptions=menu.sweetnessOptions.filter(x=>x.id!==id(4));}};
}
async function add(page:Page,n=1){await page.goto('/menu?qr='+qr(n));await expect(page.locator('.table-indicator')).toHaveText('Table '+n);await page.goto('/product/'+product.id);await expect(page.getByRole('button',{name:'Add to cart',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page).toHaveURL(/\/cart$/);}
test('all eight QR routes map correctly; numeric table and forged QR cannot authorize Add',async({page})=>{
 await backend(page);for(let n=1;n<=8;n++){await page.goto('/menu?qr='+qr(n));await expect(page.locator('.table-indicator')).toHaveText('Table '+n);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.evaluate(()=>sessionStorage.clear());await page.goto('/menu?table=5');await page.goto('/product/'+product.id);await expect(page.getByRole('button',{name:'Add to cart',exact:true})).toBeDisabled();
 await page.goto('/product/'+product.id+'?qr='+id(999));await expect(page.getByRole('button',{name:'Add to cart',exact:true})).toBeDisabled();
});
test('options, quantity, cart total, durable table and checkout payload',async({page})=>{
 const b=await backend(page);await page.goto('/menu?qr='+qr(3));await expect(page.locator('.table-indicator')).toHaveText('Table 3');await page.goto('/product/'+product.id);
 await page.getByRole('radio',{name:/^Large /}).check();await page.getByRole('button',{name:'Increase quantity'}).click();await expect(page.locator('.total')).toContainText('₱350.00');
 await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page).toHaveURL(/\/cart$/);await page.reload();await expect(page.locator('.total')).toContainText('₱350.00');await expect(page.locator('.soft-panel').first()).toContainText('Table 3');
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(/\/order\//);expect(b.saved.size).toBe(1);expect([...b.saved.values()][0].order.table_number).toBe(3);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('lost committed response and reload replay one idempotency key and one fixture order',async({page})=>{
 const b=await backend(page);await add(page);b.drop();await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page.locator('p[role="alert"]')).toContainText("couldn't confirm");
 const key=[...b.saved.keys()][0];b.reprice();await page.reload();await expect(page.locator('.summary-row')).toHaveCount(1);await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(/\/order\//);expect(b.saved.size).toBe(1);expect([...b.saved.keys()][0]).toBe(key);expect(b.count()).toBe(2);
});
test('cross-table cart and offline submission remain blocked',async({page})=>{
 const b=await backend(page);await add(page,1);const validated=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/table'&&r.ok());await page.goto('/product/'+product.id+'?qr='+qr(2));await validated;await expect(page.getByRole('button',{name:'Add to cart',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Add to cart',exact:true}).click();expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('earvins-live-cart-v1')!).cart.length)).toBe(1);
 await page.goto('/cart');await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeDisabled();expect(b.count()).toBe(0);
 await page.goto('/menu?qr='+qr(1));await expect(page.locator('.table-indicator')).toHaveText('Table 1');await page.goto('/cart');await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeEnabled();await page.context().setOffline(true);await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeDisabled();await page.context().setOffline(false);
});
test('rapid double submission creates one request and one fixture order',async({page})=>{
 const b=await backend(page);await add(page,8);await page.getByRole('button',{name:'Place order',exact:true}).evaluate((e:HTMLButtonElement)=>{e.click();e.click();e.click();});await expect(page).toHaveURL(/\/order\//);expect(b.count()).toBe(1);expect(b.saved.size).toBe(1);
});

test('changed catalog price blocks an unsubmitted cart until reviewed and saved',async({page})=>{
 const b=await backend(page);await add(page,3);b.reprice();await page.reload();
 await expect(page.locator('p[role="alert"]')).toContainText('price or options');await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeDisabled();expect(b.count()).toBe(0);
 await page.getByRole('link',{name:'Edit',exact:true}).click();await expect(page.locator('.total')).toContainText('₱160.00');await page.getByRole('button',{name:'Save changes',exact:true}).click();
 await expect(page).toHaveURL(/\/cart$/);await expect(page.locator('.total')).toContainText('₱160.00');await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(/\/order\//);expect(b.saved.size).toBe(1);expect([...b.saved.values()][0].order.total).toBe(160);
});
test('removed sweetness option blocks checkout without changing the saved cart',async({page})=>{
 const b=await backend(page);await add(page,1);b.removeOriginal();await page.reload();await expect(page.locator('p[role="alert"]')).toContainText('price or options');await expect(page.getByRole('button',{name:'Place order',exact:true})).toBeDisabled();expect(b.count()).toBe(0);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('earvins-live-cart-v1')!).cart.length)).toBe(1);
});

test('built production checkout remains disabled before any real order write',async({request})=>{
 const r=await request.post('/api/guest/orders',{headers:{Origin:'http://127.0.0.1:3147','X-Earvins-Checkout':'1'},data:{tableQr:qr(1),items:[{productId:product.id,quantity:1,sizeOptionId:id(2),sweetnessOptionId:id(4)}]}});
 expect(r.status()).toBe(403);expect((await r.json()).error).toBe('PRODUCTION_CHECKOUT_DISABLED');
});
test('built staff queue and transitions reject anonymous and forged identity headers',async({request})=>{
 const attempts:Record<string,string>[]=[{}, {'Cf-Access-Authenticated-User-Email':'forged@example.invalid','x-earvins-private-verified':'1'}];for(const headers of attempts){
  const list=await request.get('/api/admin/orders',{headers});expect(list.status()).toBe(403);
  const change=await request.post('/api/admin/transition',{headers:{...headers,Origin:'http://127.0.0.1:3147','X-Earvins-Admin':'1'},data:{id:id(500),expected:'Pending Payment',next:'Preparing'}});expect(change.status()).toBe(403);
 }
});
