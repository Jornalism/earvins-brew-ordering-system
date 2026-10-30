import{test,expect}from'@playwright/test';
const id='11111111-1111-4111-8111-111111111111';
for(const status of['Completed','Cancelled'])test(`tracking stops at ${status} and protects the receipt on refresh`,async({page})=>{
 let reads=0;await page.clock.install();
 await page.route('**/api/guest/orders/**',async route=>{reads++;await route.fulfill({json:{order:{id,queue_number:1,table_number:5,status,items:[{name:'Browser-only order fixture',quantity:1,unit_price:1,note:'',customizations:[]}]}}});});
 await page.goto('/order/'+id+'/status');await expect(page.locator('.order-panel .status-badge')).toHaveText(status);expect(reads).toBe(1);
 await page.clock.fastForward(120000);await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));});expect(reads).toBe(1);
 await page.reload();await expect(page.locator('.order-panel .status-badge')).toHaveText(status);expect(reads).toBe(2);
});
test('tracking honors Retry-After without overlapping focus requests',async({page})=>{
 let reads=0;await page.clock.install();
 await page.route('**/api/guest/orders/**',async route=>{reads++;if(reads===1){await route.fulfill({status:503,headers:{'Retry-After':'30'},json:{error:'BACKEND_UNAVAILABLE'}});return;}
 await route.fulfill({json:{order:{id,queue_number:1,table_number:5,status:'Ready for Pickup',items:[]}}});});
 await page.goto('/order/'+id+'/status');await expect(page.getByRole('heading',{name:'Order not found'})).toBeVisible();expect(reads).toBe(1);
 await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('focus'));});await page.clock.fastForward(10000);expect(reads).toBe(1);
 await page.clock.fastForward(21000);await expect(page.locator('.order-panel .status-badge')).toHaveText('Ready for Pickup');expect(reads).toBe(2);
});
