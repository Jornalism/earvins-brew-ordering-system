// Existing recovery acceptance extension: synthetic identities, real loopback HTTP/SQL.
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';
import {expect} from '@playwright/test';
import {confirmedStatusMayAdvance} from '../src/lib/order-status.ts';
import {OrderSignalRoom,signalResponse} from '../src/lib/order-signals.ts';
export async function statusTests({test,context,cart,gateway,db,origin,out,q}){
 const latencies=[];let customer,staff,other,p,a,second,id,queue;
 const transition=async(expected,next)=>{await db.staff(`select public.transition_order(${q(id)},${q(expected)},${q(next)})`,'cafe_admin');return Date.now();};
 await test('Status guard rejects stale/unknown statuses and terminal reversals',async()=>{
  for(const [old,next,ok]of [[undefined,'Pending Payment',true],['Preparing','Ready for Pickup',true],['Preparing','Pending Payment',false],['Ready for Pickup','Preparing',false],['Completed','Ready for Pickup',false],['Completed','Cancelled',false],['Cancelled','Completed',false],['Preparing','Cancelled',true],[undefined,'forged',false],[undefined,'toString',false],[undefined,'constructor',false]])assert.equal(confirmedStatusMayAdvance(old,next),ok);
 });
 await test('Signal payloads contain no status/order/identity data; routes, capacity and cancellation bounded',async()=>{
  assert.equal((await signalResponse(undefined,new Request('http://localhost/watch'),'staff')).status,501);
  const room=new OrderSignalRoom();assert.equal((await room.fetch(new Request('http://localhost/forged'))).status,404);
  assert.equal((await room.fetch(new Request('http://localhost/watch',{method:'POST'}))).status,404);
  const readers=[];for(let n=0;n<24;n++){const r=await room.fetch(new Request('http://localhost/watch'));readers.push(r.body.getReader());}
  assert.equal((await room.fetch(new Request('http://localhost/watch'))).status,429);
  assert.equal(new TextDecoder().decode((await readers[0].read()).value),'event: ready\ndata: {}\n\n');
  await room.fetch(new Request('http://localhost/publish',{method:'POST'}));assert.equal(new TextDecoder().decode((await readers[0].read()).value),'event: changed\ndata: {}\n\n');
  for(const r of readers)await r.cancel();const restored=await room.fetch(new Request('http://localhost/watch'));assert.equal(restored.status,200);await restored.body.cancel();
 });
 try{
  await test('New committed order automatically arrives on two authorized staff sessions',async()=>{
   customer=await context();staff=await context();other=await context();for(const c of [staff,other])await c.addCookies([{name:'recovery_staff',value:gateway.staffId,url:origin}]);
   a=await staff.newPage();second=await other.newPage();for(const page of [a,second]){await page.goto(origin+'/admin/orders');await expect(page.locator('[data-order-connection]')).toContainText('Live updates connected');}
   p=await cart(customer);await p.getByRole('button',{name:'Place order',exact:true}).click();await expect(p).toHaveURL(/\/order\//,{timeout:20000});id=p.url().split('/').at(-1);queue=await p.locator('.order-panel h2 span').innerText();await expect(p.locator('[data-order-connection]')).toContainText('Live updates connected');
   const committed=gateway.state.lastCommit;for(const page of [a,second])await expect(page.getByRole('article',{name:'Queue '+queue,exact:true})).toContainText('Pending Payment',{timeout:7000});latencies.push({mode:'new-order-to-both-staff',ms:Date.now()-committed});
  });
  await test('Actual staff commit drives customer Preparing, Ready, Completed and second staff synchronization',async()=>{
   const card=a.getByRole('article',{name:'Queue '+queue,exact:true});
   for(const [label,status]of [['Confirm Payment','Preparing'],['Mark Ready','Ready for Pickup'],['Complete Order','Completed']]){

    const start=Date.now();await card.getByRole('button',{name:label,exact:true}).click();
    await expect(p.locator('.order-panel')).toContainText(status,{timeout:7000});const visible=Date.now();
    assert.equal((await db.value('select row_to_json(o)from public.orders o where id='+q(id))).status,status);
    latencies.push({status,commitToCustomerMs:visible-gateway.state.lastCommit,clickToCustomerMs:visible-start});
    if(status==='Completed')await expect(second.getByRole('article',{name:'Queue '+queue,exact:true})).toHaveCount(0,{timeout:7000});else await expect(second.getByRole('article',{name:'Queue '+queue,exact:true})).toContainText(status,{timeout:7000});
   }
   await expect(p.locator('[data-order-connection]')).toContainText('Final status confirmed');
  });
  await test('Terminal customer stops requests; old invalidation cannot regress confirmed status',async()=>{
   const before=gateway.state.reads;await gateway.publish(id);await p.waitForTimeout(3800);assert.equal(gateway.state.reads,before);await expect(p.locator('.order-panel')).toContainText('Completed');
  });
  await customer.close();customer=await context();p=await cart(customer);await p.getByRole('button',{name:'Place order',exact:true}).click();await expect(p).toHaveURL(/\/order\//);id=p.url().split('/').at(-1);await expect(p.locator('[data-order-connection]')).toContainText('Live updates connected');
  await test('Lost event recovers from authoritative validation read without a page refresh',async()=>{
   gateway.state.dropSignals=true;const start=await transition('Pending Payment','Preparing');await expect(p.locator('.order-panel')).toContainText('Preparing',{timeout:19000});latencies.push({mode:'lost-event-validation',ms:Date.now()-start});gateway.state.dropSignals=false;
  });
  await test('Interrupted subscriptions reconnect, reauthorize and refetch missed state',async()=>{
   await gateway.disconnect();const start=await transition('Preparing','Ready for Pickup');await expect(p.locator('.order-panel')).toContainText('Ready for Pickup',{timeout:12000});await expect(p.locator('[data-order-connection]')).toContainText('Live updates connected',{timeout:12000});latencies.push({mode:'interrupted-reconnect',ms:Date.now()-start});
  });
  await test('Offline retains last confirmed state; online, focus and reload reconcile without a new order',async()=>{
   await customer.setOffline(true);await expect(p.locator('[data-order-connection]')).toContainText('Offline');await expect(p.locator('.order-panel')).toContainText('Ready for Pickup');await transition('Ready for Pickup','Completed');await customer.setOffline(false);await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(p.locator('.order-panel')).toContainText('Completed',{timeout:10000});const posts=gateway.state.posts.length;await p.reload();await expect(p.locator('.order-panel')).toContainText('Completed');assert.equal(gateway.state.posts.length,posts);
  });
  await test('Foreign/anonymous customer and unauthorized staff cannot subscribe or probe',async()=>{
   const c=await context();assert.equal((await c.request.get(origin+'/api/admin/order-events',{headers:{Accept:'application/json'}})).status(),401);assert.equal((await c.request.get(origin+'/api/guest/orders/'+id+'/events',{headers:{Accept:'application/json'}})).status(),401);await c.request.post(origin+'/api/guest/session',{headers:{Origin:origin},data:{}});assert.equal((await c.request.get(origin+'/api/guest/orders/'+id+'/events',{headers:{Accept:'application/json'}})).status(),404);await c.close();
  });
  await test('Missing relay uses three-second fallback on customer and staff; no subscription retry storm',async()=>{
   gateway.state.signalsEnabled=false;await customer.close();customer=await context();p=await cart(customer);await a.reload();await expect(a.locator('[data-order-connection]')).toContainText('checking for updates');
   await p.getByRole('button',{name:'Place order',exact:true}).click();await expect(p).toHaveURL(/\/order\//);id=p.url().split('/').at(-1);queue=await p.locator('.order-panel h2 span').innerText();await expect(p.locator('[data-order-connection]')).toContainText('checking for updates');await expect(a.getByRole('article',{name:'Queue '+queue,exact:true})).toBeVisible({timeout:7000});
   const probes=gateway.state.probes,start=await transition('Pending Payment','Preparing');await expect(p.locator('.order-panel')).toContainText('Preparing',{timeout:7000});latencies.push({mode:'polling-fallback',ms:Date.now()-start});assert.equal(gateway.state.probes,probes);
  });
  await test('Delayed reads preserve confirmed status; request backoff and manual recovery',async()=>{
   gateway.state.orderFailures=1;await expect(p.locator('[data-order-connection]')).toContainText('Updates delayed',{timeout:6000});const reads=gateway.state.reads;await p.evaluate(()=>{for(let n=0;n<10;n++)window.dispatchEvent(new Event('focus'));});await p.waitForTimeout(1500);assert.equal(gateway.state.reads,reads);await expect(p.locator('.order-panel')).toContainText('Preparing');await expect(p.locator('[data-order-connection]')).toContainText('checking for updates',{timeout:12000});
  });
  await test('Stale HTTP status cannot overwrite a newer confirmed status',async()=>{
   gateway.state.staleStatus='Pending Payment';await expect(p.locator('[data-order-connection]')).toContainText('Updates delayed',{timeout:6000});await expect(p.locator('.order-panel .status-badge')).toHaveText('Preparing');await expect(p.locator('[data-order-connection]')).toContainText('checking for updates',{timeout:12000});
  });
  await test('Five failed reads pause automatically; focus does not restart retries; explicit retry recovers',async()=>{
   await p.clock.install();await p.reload();await expect(p.locator('[data-order-connection]')).toContainText('checking for updates');gateway.state.orderFailures=5;
   for(let n=0;n<5;n++){const before=gateway.state.reads;await p.clock.runFor(n===0?3100:Math.min(120000,3000*2**n)+100);await expect.poll(()=>gateway.state.reads,{timeout:5000}).toBe(before+1);if(n<4)await expect(p.locator('[data-order-connection]')).toContainText('Updates delayed');}
   await expect(p.locator('[data-order-connection]')).toContainText('Updates paused');const reads=gateway.state.reads;
   await p.clock.runFor(125000);await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await p.clock.runFor(5000);assert.equal(gateway.state.reads,reads);
   await p.getByRole('button',{name:'Retry status check'}).click();await expect(p.locator('[data-order-connection]')).toContainText('checking for updates');await p.clock.resume();
  });
  await test('Unmount closes connections and polling; no order-status reads after navigation',async()=>{
   await other.close();other=null;await p.goto(origin+'/menu');await a.goto(origin+'/admin/products');const reads=gateway.state.reads,adminReads=gateway.state.adminReads;await p.waitForTimeout(4000);assert.equal(gateway.state.reads,reads);assert.equal(gateway.state.adminReads,adminReads);
  });
 }catch(e){fs.writeFileSync(path.join(out,'status-test-failure.json'),JSON.stringify({customer:p&&!p.isClosed()?{status:await p.locator('.order-panel .status-badge').innerText().catch(()=>''),connection:await p.locator('[data-order-connection]').innerText().catch(()=>''),alerts:await p.locator('main [role=alert]').allTextContents().catch(()=>[])}:null,reads:gateway.state.reads,remainingFailures:gateway.state.orderFailures,staleQueued:!!gateway.state.staleStatus},null,2));throw e;}finally{gateway.state.signalsEnabled=true;gateway.state.dropSignals=false;for(const c of [customer,staff,other])await c?.close();}
 fs.writeFileSync(path.join(out,'status-latency.json'),JSON.stringify({scope:'LOOPBACK_ONLY_SYNTHETIC_AUTH_REAL_POSTGRESQL',timingBasis:'SQL COMMIT acknowledgment at loopback gateway to observed UI; not hosted latency',latencies,guarantee:false,hostedMeasured:false},null,2)+'\n');
}
