import {selectorError} from '../src/lib/product-selectors.ts';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export class DemoError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(message,status=422)=>{throw new DemoError(status,message);};
const exact=(value,allowed)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k));
export function createDemoStore(inputMenu){
 const menu=structuredClone(inputMenu);
 const revision='demo:'+createHash('sha256').update(JSON.stringify({products:menu.products,sections:menu.sections})).digest('hex');
 for(const p of menu.products)if(p.selectionRules)p.optionRevision=revision;
 if(menu.products.length!==88||menu.sections.length!==14||menu.checkoutEnabled!==false)throw Error('Invalid reviewed menu');
 const sessions=new Map(),orders=new Map(),keys=new Map();let sequence=0,epoch=randomUUID();
 const transitions={'Pending Payment':['Preparing','Cancelled'],Preparing:['Ready for Pickup','Cancelled'],'Ready for Pickup':['Completed','Cancelled'],Completed:[],Cancelled:[]};
 function session(id){if(sessions.has(id))return sessions.get(id);if(sessions.size>=200)fail('DEMO_SESSION_CAPACITY',503);const next={id:randomBytes(24).toString('hex'),csrf:randomBytes(24).toString('hex')};sessions.set(next.id,next);return next;}
 function admit(id,csrf){const s=sessions.get(id);if(!s||s.csrf!==csrf)fail('DEMO_SESSION_RELOAD_REQUIRED',403);return s;}
 function submit(sessionId,key,body){
  if(!sessions.has(sessionId))fail('DEMO_SESSION_RELOAD_REQUIRED',403);
  if(!uuid.test(key||''))fail('DEMO_IDEMPOTENCY_KEY_REQUIRED');
  if(!exact(body,['epoch','table','items'])||body.epoch!==epoch)fail('DEMO_RESET_RELOAD_REQUIRED',409);
  if(!Number.isInteger(body.table)||body.table<1||body.table>8||!Array.isArray(body.items)||!body.items.length||body.items.length>30)fail('DEMO_INVALID_CART');
  const items=body.items.map(i=>{
   if(!exact(i,['productId','quantity','sizeOptionId','sweetnessOptionId','flavorOptionId','temperatureOptionId','optionRevision'])||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>99)fail('DEMO_INVALID_ITEM');
   const p=menu.products.find(p=>p.id===i.productId);if(!p||p.customizationBlocked||p.soldOut||p.archived)fail('DEMO_PRODUCT_UNAVAILABLE');
   const size=p.sizes?.find(s=>s.id===i.sizeOptionId),sweetness=p.sweetnessOptions?.find(s=>s.id===i.sweetnessOptionId);
   if(p.sizes?.length?!size:i.sizeOptionId!==undefined)fail('DEMO_INVALID_SIZE');
   if(p.sweetnessOptions?.length?!sweetness:i.sweetnessOptionId!==undefined)fail('DEMO_INVALID_SWEETNESS');
   if(selectorError(p,{sizeOptionId:i.sizeOptionId,flavorOptionId:i.flavorOptionId,temperatureOptionId:i.temperatureOptionId,optionRevision:i.optionRevision}))fail('DEMO_INVALID_SELECTOR');
   const flavor=p.flavorOptions?.find(c=>c.id===i.flavorOptionId),temperature=p.temperatureOptions?.find(c=>c.id===i.temperatureOptionId);
   const price=size?.price??p.price;if(!Number.isFinite(price)||price<0)fail('DEMO_INVALID_PRICE');
   return {id:randomUUID(),productId:p.id,name:p.name,flavor:flavor?.label||'',temperature:temperature?.label||'',...(flavor?{flavorOptionId:flavor.id}:{}),...(temperature?{temperatureOptionId:temperature.id}:{}),...(p.optionRevision?{optionRevision:p.optionRevision}:{}),size:size?.label||'',sweetness:sweetness?.label||'',note:'',quantity:i.quantity,price,...(size?{sizeOptionId:size.id}:{}),...(sweetness?{sweetnessOptionId:sweetness.id}:{})};
  });
  const fingerprint=createHash('sha256').update(JSON.stringify(body)).digest('hex'),scope=sessionId+':'+key,existing=keys.get(scope);
  if(existing){if(existing.fingerprint!==fingerprint)fail('DEMO_IDEMPOTENCY_CONFLICT',409);return orders.get(existing.id).order;}
  if(orders.size>=100)fail('DEMO_ORDER_CAPACITY_RESET_REQUIRED',503);
  const order={id:randomUUID(),queue:'D'+String(++sequence).padStart(3,'0'),table:body.table,items,status:'Pending Payment',createdAt:new Date().toISOString(),demo:true};
  orders.set(order.id,{sessionId,order});keys.set(scope,{fingerprint,id:order.id});return order;
 }
 function read(id,sessionId){const entry=orders.get(id);if(!entry||entry.sessionId!==sessionId)fail('DEMO_ORDER_NOT_FOUND',404);return entry.order;}
 function update(id,status){const entry=orders.get(id);if(!entry)fail('DEMO_ORDER_NOT_FOUND',404);if(!transitions[entry.order.status]?.includes(status))fail('DEMO_INVALID_STATUS_TRANSITION',409);entry.order={...entry.order,status};return entry.order;}
 return {menu,session,admit,submit,read,update,list:()=>[...orders.values()].map(x=>x.order).reverse(),get epoch(){return epoch;},reset(){orders.clear();keys.clear();sequence=0;epoch=randomUUID();return epoch;}};
}
