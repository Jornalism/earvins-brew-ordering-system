'use client';
import {createContext,useContext,useState,useEffect,useRef,useCallback,type ReactNode} from 'react';
import type {OrderStatus} from '@/lib/menu';
import {useLocalDemo} from '@/lib/use-local-demo';
import {useCatalog} from './catalog-provider';
import {useLiveCustomer} from './customer-mode';
import {customerRequest,guestCsrf} from '@/lib/live-customer';
import {selectorPayload} from '@/lib/product-selectors';
import {cartCatalogError} from '@/lib/cart-catalog';
import {confirmedStatusMayAdvance} from '@/lib/order-status';
import {localDemoId} from '@/lib/local-demo-id';
import {pendingValid,recoveryDelay,failedAttempt,type Submission,type SubmissionState} from '@/lib/order-attempt';
export type CartItem={id:string;productId:string;name:string;size:string;sweetness:string;note:string;quantity:number;price:number;sizeOptionId?:string;sweetnessOptionId?:string;flavorOptionId?:string;temperatureOptionId?:string;flavor?:string;temperature?:string;optionRevision?:string};
export type Order={id:string;queue:string;table:number;items:CartItem[];status:OrderStatus;createdAt?:string};
type State={cart:CartItem[];orders:Order[];demoLoaded?:boolean;table?:number};
const initial:State={cart:[],orders:[]};
const valid=(v:unknown):v is State=>!!v&&typeof v==='object'&&Array.isArray((v as State).cart)&&Array.isArray((v as State).orders);
type Store=State & {ready:boolean;storageError:string;checkoutError:string;saveItem:(item:CartItem)=>boolean;removeItem:(id:string)=>void;placeOrder:()=>string|null|Promise<string|null>;changeStatus:(id:string,status:OrderStatus)=>void;loadExamples:()=>void;live?:boolean;presentationOnly?:boolean;localDemo?:boolean;pending?:boolean;refreshOrder?:(id:string)=>Promise<Order>;orderError?:string;receiptId?:string;submissionState?:SubmissionState};
const Context=createContext<Store|null>(null);
const transitions:Record<OrderStatus,OrderStatus[]>={'Pending Payment':['Preparing','Cancelled'],Preparing:['Ready for Pickup','Cancelled'],'Ready for Pickup':['Completed','Cancelled'],Completed:[],Cancelled:[]};
export function OrderProvider({children}:{children:ReactNode}){const live=useLiveCustomer(),catalog=useCatalog();return live?<LiveOrderProvider>{children}</LiveOrderProvider>:catalog.localDemo?<SharedDemoOrderProvider>{children}</SharedDemoOrderProvider>:<DemoOrderProvider key={catalog.presentationOnly?'full-menu':'historical-demo'}>{children}</DemoOrderProvider>;}
function DemoOrderProvider({children}:{children:ReactNode}){
 const catalog=useCatalog();
 const {state,ready,update,storageError}=useLocalDemo(catalog.presentationOnly?'earvins-local-pdf-cart-v1':'earvins-customer-demo-v1',initial,valid);
 const unavailable=state.cart.some(item=>{const p=catalog.products.find(p=>p.id===item.productId);return !p||p.archived||p.soldOut});
 const activeTable=state.table??catalog.table;
 const checkoutError=catalog.presentationOnly?'Local menu presentation only. Checkout is disabled.':!catalog.tables.some(t=>t.number===activeTable&&t.active)?'This table is inactive. Please speak to counter staff.':unavailable?'An item in your cart is unavailable. Remove it before placing your order.':'';
 const saveItem=(item:CartItem)=>{if(catalog.presentationOnly&&(!ready||!catalog.ready||cartCatalogError([item],catalog.products)||catalog.products.find(p=>p.id===item.productId)?.customizationBlocked))return false;update(s=>({...s,table:catalog.table,cart:s.cart.some(x=>x.id===item.id)?s.cart.map(x=>x.id===item.id?item:x):[...s.cart,item]}));return true;};
 const removeItem=(id:string)=>update(s=>({...s,cart:s.cart.filter(x=>x.id!==id)}));
 const placeOrder=()=>{if(catalog.presentationOnly)return null;if(!state.cart.length||checkoutError||!ready||!catalog.ready)return null;const id=crypto.randomUUID();update(s=>{const order:Order={id,queue:String(s.orders.length+1).padStart(3,'0'),table:s.table??catalog.table,items:s.cart,status:'Pending Payment',createdAt:new Date().toISOString()};return {...s,cart:[],orders:[...s.orders,order]}});return id;};
 const changeStatus=(id:string,status:OrderStatus)=>{if(catalog.presentationOnly)return;update(s=>({...s,orders:s.orders.map(o=>o.id===id&&transitions[o.status].includes(status)?{...o,status}:o)}));};
 const loadExamples=()=>{if(catalog.presentationOnly)return;update(s=>{if(s.demoLoaded)return s;const sample:OrderStatus[]=['Pending Payment','Preparing','Ready for Pickup','Completed','Cancelled'];return {...s,demoLoaded:true,orders:[...s.orders,...sample.map((status,i)=>({id:crypto.randomUUID(),queue:String(s.orders.length+i+1).padStart(3,'0'),table:i+1,status,createdAt:new Date(Date.now()-i*3600000).toISOString(),items:[{id:crypto.randomUUID(),productId:'vietnamese-coffee',name:'Vietnamese Coffee',size:'16oz',sweetness:'Less Sweet',note:'More ice',quantity:1,price:120},{id:crypto.randomUUID(),productId:'croissant',name:'Croissant',size:'',sweetness:'',note:'',quantity:1,price:90}]}))]}});};
 return <Context.Provider value={{...state,presentationOnly:catalog.presentationOnly,ready:ready&&catalog.ready,storageError,checkoutError,saveItem,removeItem,placeOrder,changeStatus,loadExamples}}>{children}</Context.Provider>;
}
export function useOrder(){const v=useContext(Context);if(!v)throw new Error('OrderProvider missing');return v;}

type LiveCart={cart:CartItem[];draftKey:string;tableQr?:string;pending?:Submission;receiptId?:string};
const LIVE_KEY='earvins-live-cart-v1';
function LiveOrderProvider({children}:{children:ReactNode}){
 const catalog=useCatalog();const {products:liveProducts,tableQr:liveTableQr,refresh:refreshCatalog}=catalog;const [saved,setSaved]=useState<LiveCart>({cart:[],draftKey:''}),current=useRef(saved),busy=useRef(false);
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[orderError,setOrderError]=useState(''),[orders,setOrders]=useState<Order[]>([]),[submissionState,setSubmissionState]=useState<SubmissionState>('idle');
 const load=useCallback(()=>{const raw=localStorage.getItem(LIVE_KEY);if(raw===null)return {cart:[],draftKey:crypto.randomUUID()} as LiveCart;const x=JSON.parse(raw);if(!x||!Array.isArray(x.cart)||x.cart.length>50||typeof x.draftKey!=='string'||x.pending&&(!pendingValid(x.pending)||x.pending.key!==x.draftKey))throw Error('Saved order attempt could not be read. Ask counter staff to reconcile before starting again.');return x as LiveCart;},[]);
 const commit=useCallback((next:LiveCart,strict=false)=>{try{localStorage.setItem(LIVE_KEY,JSON.stringify(next));}catch{if(strict)throw Error('Browser storage is required to submit safely.');setError('Browser storage is unavailable. Please keep this page open.');}current.current=next;setSaved(next);},[]);
 useEffect(()=>{const restore=()=>{try{const next=load();current.current=next;setSaved(next);setSubmissionState(next.pending?'unconfirmed':next.receiptId?'confirmed':'idle');}catch(e){setError((e as Error).message);}setReady(true);};queueMicrotask(restore);const sync=(e:StorageEvent)=>{if(e.key===LIVE_KEY)restore();};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);},[load]);
 const convert=useCallback((o:{id:string;queue_number:number;table_number:number;status:OrderStatus;items:{name:string;quantity:number;unit_price:number;note:string;customizations:{kind:string;label:string}[]}[]})=>({id:o.id,queue:String(o.queue_number).padStart(3,'0'),table:o.table_number,status:o.status,items:o.items.map((i,n)=>({id:`${o.id}:${n}`,productId:'',name:i.name,size:i.customizations.find(c=>c.kind==='size')?.label||'',sweetness:i.customizations.find(c=>c.kind==='sweetness')?.label||'',flavor:i.customizations.find(c=>c.kind==='flavor')?.label||'',temperature:i.customizations.find(c=>c.kind==='temperature')?.label||'',note:i.note,quantity:i.quantity,price:Number(i.unit_price)}))}),[]);
 const confirmed=useRef(new Map<string,Order>());
 const remember=useCallback((next:Order,strictRead=false)=>{const old=confirmed.current.get(next.id);if(!confirmedStatusMayAdvance(old?.status,next.status)){if(old&&!strictRead)return old;throw Error(old?'ORDER_RESPONSE_STALE':'ORDER_STATUS_INVALID');}confirmed.current.set(next.id,next);setOrders(items=>[...items.filter(o=>o.id!==next.id),next]);return next;},[]);
 const orderReads=useRef(new Map<string,Promise<Order>>());
 const refreshOrder=useCallback(async(id:string)=>{const existing=orderReads.current.get(id);if(existing)return existing;const job=(async()=>{try{const {order}=await customerRequest(`/api/guest/orders/${id}`);if(order?.id!==id)throw Error('ORDER_RESPONSE_INVALID');const next=remember(convert(order),true);setOrderError('');return next;}catch(e){const status=(e as {status:number}).status;if(status===404||status===401)setOrders(old=>old.filter(o=>o.id!==id));setOrderError(status===404||status===401?'This order is unavailable in this session. Please speak to counter staff.':'Unable to refresh your order. Reconnect to see its latest status.');throw e;}})();orderReads.current.set(id,job);try{return await job;}finally{if(orderReads.current.get(id)===job)orderReads.current.delete(id);}},[convert,remember]);
 const cartError=cartCatalogError(saved.cart,catalog.products);
 const checkoutError=saved.pending?'':!catalog.tableActive?'Please scan an active table QR code before placing your order.':saved.tableQr&&saved.tableQr!==catalog.tableQr?'Your cart belongs to another table. Remove its items before changing tables.':cartError||catalog.storageError;
 const saveItem=(item:CartItem)=>{
  try{const old=load();
   if(!ready||catalog.tablePending||!catalog.tableActive||!catalog.tableQr||!navigator.onLine){setError('Please reconnect and validate an active table QR before adding items.');return false;}
   if(old.pending){setError('Please resolve your pending submission before editing the cart.');return false;}
   if(old.cart.length&&old.tableQr!==catalog.tableQr){setError('Please clear the existing table cart first.');return false;}
   commit({...old,tableQr:catalog.tableQr,draftKey:crypto.randomUUID(),cart:old.cart.some(i=>i.id===item.id)?old.cart.map(i=>i.id===item.id?item:i):[...old.cart,item]},true);setError('');return true;
  }catch{setError('Unable to save your cart in this browser. Your existing items have not been removed.');return false;}
 };
 const removeItem=(id:string)=>{try{const old=load();if(old.pending)return;commit({...old,draftKey:crypto.randomUUID(),cart:old.cart.filter(i=>i.id!==id)},true);setError('');}catch{setError('Unable to update the saved cart. Keep the current page open and ask counter staff for help.');}};
 const submitLocked=useCallback(async(automatic=false)=>{
  if(busy.current||!ready||checkoutError||!navigator.onLine)return null;busy.current=true;
  let inProgress:Submission|undefined;
  try{
   const old=load();if(!old.cart.length&&!old.pending)return null;
   if(automatic&&(!old.pending||old.pending.blocked||(old.pending.automaticChecks||0)>=2))return null;
   if(old.pending?.retryAt&&Date.now()<old.pending.retryAt){setError('Please wait before checking this same order again.');return null;}
   if(!old.pending){const issue=cartCatalogError(old.cart,liveProducts);if(issue){setError(issue);return null;}}
   setSubmissionState(old.pending?'checking':'submitting');
   if(old.pending){inProgress={...old.pending,automaticChecks:(old.pending.automaticChecks||0)+(automatic?1:0)};commit({...old,pending:inProgress},true);}
   const csrf=await guestCsrf(!!old.pending);
   if(load().draftKey!==old.draftKey)throw Error('Cart changed during session setup');
   const pending=inProgress||old.pending||{key:old.draftKey,body:{tableQr:old.tableQr||liveTableQr||'',items:old.cart.map(i=>({productId:i.productId,quantity:i.quantity,...selectorPayload(i),note:i.note,...(i.sizeOptionId?{sizeOptionId:i.sizeOptionId}:{}),...(i.sweetnessOptionId?{sweetnessOptionId:i.sweetnessOptionId}:{})}))}};
   inProgress=pending;
   commit({...old,pending:inProgress},true);
   const {order}=await customerRequest('/api/guest/orders',{method:'POST',headers:{'Idempotency-Key':inProgress.key,'X-CSRF-Token':csrf},body:JSON.stringify(inProgress.body)});
   const next=convert(order);if(!next.id||!next.items.length)throw Error('Order response unconfirmed');
   try{commit({cart:[],draftKey:crypto.randomUUID(),receiptId:next.id},true);setError('');}
   catch{const held={...old,pending:inProgress,receiptId:next.id};current.current=held;setSaved(held);setError('Order confirmed, but the receipt could not be saved in this browser. Keep this page open and show the receipt at the counter.');}
   remember(next);setSubmissionState('confirmed');return next.id;
  }catch(e){const status=(e as {status?:number;retryAfter?:number}).status;
   if(status===422||status===400){commit({...current.current,pending:undefined});setError('The order could not be accepted. Please refresh the menu and review your selections.');void refreshCatalog?.();setSubmissionState('idle');}
   else{
    const pending=inProgress||current.current.pending;
    if(pending){try{commit({...current.current,pending:failedAttempt(pending,status,(e as {retryAfter?:number}).retryAfter)},true);}catch{const held={...current.current,pending:{...pending,blocked:true}};current.current=held;setSaved(held);setError('The pending order is still unconfirmed. Keep this page open and ask counter staff before starting another order.');}}
    setSubmissionState('unconfirmed');setError([401,403].includes(status||0)?'Your checkout session expired or is unavailable. Ask counter staff to check the pending order; do not start a new one.':status===409?'This order key conflicts with an existing attempt. Ask counter staff to reconcile it; do not start a new order.':status===429?'Please wait before checking the same order again. Your attempt is retained.':'Order not confirmed yet. Your attempt is saved. Reconnect to check the same order; no new order key will be created.');
   }
   return null;
  }finally{busy.current=false;}
 },[ready,checkoutError,load,commit,convert,remember,liveProducts,liveTableQr,refreshCatalog]);
 const requesting=useRef(false);
 const placeOrder=useCallback(async(automatic=false)=>{if(requesting.current)return null;if(!navigator.locks){setError('This browser cannot coordinate safe checkout. Use an up-to-date browser or ask counter staff; your pending attempt is retained.');return null;}requesting.current=true;try{return await navigator.locks.request('earvins-live-checkout',{ifAvailable:true},lock=>{if(!lock){if(!automatic)setError('Another tab is checking this order. Please wait; do not submit a new one.');return null;}return submitLocked(automatic);});}finally{requesting.current=false;}},[submitLocked]);
 useEffect(()=>{
  if(!ready||!saved.pending||['submitting','checking','confirmed'].includes(submissionState))return;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const wake=()=>{clearTimeout(timer);if(document.hidden||!navigator.onLine)return;const delay=recoveryDelay(saved.pending!,Date.now());if(delay!==null)timer=setTimeout(()=>void placeOrder(true),delay);};
  wake();window.addEventListener('online',wake);window.addEventListener('offline',wake);document.addEventListener('visibilitychange',wake);
  return()=>{clearTimeout(timer);window.removeEventListener('online',wake);window.removeEventListener('offline',wake);document.removeEventListener('visibilitychange',wake);};
 },[ready,saved.pending,submissionState,placeOrder]);
 return <Context.Provider value={{cart:saved.cart,orders,table:catalog.table||undefined,ready:ready&&catalog.ready,storageError:error,checkoutError,saveItem,removeItem,placeOrder:()=>placeOrder(false),changeStatus:()=>{},loadExamples:()=>{},live:true,pending:!!saved.pending,submissionState,receiptId:saved.receiptId,refreshOrder,orderError}}>{children}</Context.Provider>;
}

// Isolated LAN demo. Drafts persist in this tab; shared orders live only in the gateway.
function SharedDemoOrderProvider({children}:{children:ReactNode}){
 const catalog=useCatalog();const {localDemo,selectTable,products}=catalog;const epoch=localDemo?.epoch;
 const [cart,setCart]=useState<CartItem[]>([]),[table,setTable]=useState<number|undefined>(),[orders,setOrders]=useState<Order[]>([]),[error,setError]=useState(''),[orderError,setOrderError]=useState(''),[draftReady,setDraftReady]=useState(false),[receiptId,setReceiptId]=useState<string|undefined>();
 type Attempt={key:string;body:{epoch:string;table:number;items:{productId:string;quantity:number;sizeOptionId?:string;sweetnessOptionId?:string;flavorOptionId?:string;temperatureOptionId?:string;optionRevision?:string}[]}};
 const attempt=useRef<Attempt|null>(null),busy=useRef(false);const [pending,setPending]=useState(false);const key='earvins-lan-demo-draft-v2';
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;try{
  const saved=JSON.parse(sessionStorage.getItem(key)||'null');
  if(saved){if(!Array.isArray(saved.cart)||saved.cart.length>30||cartCatalogError(saved.cart,products)||saved.cart.some((i:CartItem)=>i.note||products.find(p=>p.id===i.productId)?.customizationBlocked))throw Error();
   setCart(saved.cart);if(saved.cart.length){if(!Number.isInteger(saved.table)||saved.table<1||saved.table>8)throw Error();setTable(saved.table);selectTable(saved.table);}
   if(saved.epoch===epoch){if(saved.pending&&/^[a-f0-9-]{36}$/i.test(saved.pending.key||''))attempt.current=saved.pending;setPending(!!attempt.current);if(typeof saved.receiptId==='string')setReceiptId(saved.receiptId);}else setError('The demo restarted or reset. Review your preserved sample cart before submitting a new demo order.');
  }
 }catch{setError('Saved demo draft could not be restored. No order was automatically submitted.');}setDraftReady(true);});return()=>{active=false;};},[epoch,products,selectTable]);
 function persist(nextCart:CartItem[],nextTable:number|undefined,nextAttempt:Attempt|null,nextReceipt=receiptId){try{sessionStorage.setItem(key,JSON.stringify({epoch,cart:nextCart,table:nextTable,pending:nextAttempt,receiptId:nextReceipt}));setCart(nextCart);setTable(nextTable);attempt.current=nextAttempt;setPending(!!nextAttempt);setReceiptId(nextReceipt);return true;}catch{setError('Demo browser storage is unavailable. No new demo request will be sent.');return false;}}
 const checkoutError=!draftReady?'Restoring demo cart…':cartCatalogError(cart,products)||(!pending&&table!==undefined&&table!==catalog.table?'Your demo cart belongs to another sample table. Clear it before changing tables.':'');
 const saveItem=(item:CartItem)=>{if(!draftReady||pending||busy.current||cartCatalogError([item],products)||products.find(p=>p.id===item.productId)?.customizationBlocked)return false;if(cart.length&&table!==catalog.table){setError('Clear the demo cart before changing sample tables.');return false;}const next=cart.some(i=>i.id===item.id)?cart.map(i=>i.id===item.id?item:i):[...cart,item];if(next.length>30){setError('The demo cart limit is 30 item lines.');return false;}const saved=persist(next,catalog.table,null);if(saved)setError('');return saved;};
 const refreshOrder=useCallback(async(id:string)=>{const response=await fetch('/api/local-demo/orders/'+encodeURIComponent(id),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(5000)});if(!response.ok){setOrderError('Demo order unavailable. The demo may have restarted or reset.');throw Object.assign(Error('DEMO_ORDER_UNAVAILABLE'),{status:response.status});}const data=await response.json();setOrders(old=>[...old.filter(o=>o.id!==id),data.order]);setOrderError('');return data.order as Order;},[]);
 const placeOrder=async()=>{if(busy.current||!localDemo||checkoutError||!cart.length)return null;busy.current=true;
  const next=attempt.current||{key:localDemoId(),body:{epoch:localDemo.epoch,table:table??catalog.table,items:cart.map(i=>({productId:i.productId,quantity:i.quantity,...selectorPayload(i),...(i.sizeOptionId?{sizeOptionId:i.sizeOptionId}:{}),...(i.sweetnessOptionId?{sweetnessOptionId:i.sweetnessOptionId}:{})}))}};
  if(!persist(cart,table,next)){busy.current=false;return null;}
  try{const r=await fetch('/api/local-demo/orders',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json','X-Demo-CSRF':localDemo.csrf,'Idempotency-Key':next.key},body:JSON.stringify(next.body)});if(!r.ok){if([400,403,409,422,503].includes(r.status))persist(cart,table,null);const failure=await r.json().catch(()=>({}));throw Error(/^DEMO_[A-Z_]+$/.test(failure.error||'')?failure.error:'DEMO_REQUEST_REJECTED');}const data=await r.json();setOrders(old=>[...old.filter(o=>o.id!==data.order.id),data.order]);if(!persist([],undefined,null,data.order.id))return null;setError('');return data.order.id as string;}catch(e){const code=e instanceof Error&&/^DEMO_[A-Z_]+$/.test(e.message)?e.message:'DEMO_RESPONSE_UNCONFIRMED';setError(code+'. Check the demo dashboard before using the same submit button again. Reload the menu after a demo reset.');return null;}finally{busy.current=false;}
 };
 return <Context.Provider value={{cart,orders,table,localDemo:true,pending,receiptId,ready:catalog.ready&&draftReady,storageError:error,checkoutError,saveItem,removeItem:id=>{if(!pending&&!busy.current){const next=cart.filter(i=>i.id!==id);persist(next,next.length?table:undefined,null);}},placeOrder,changeStatus:()=>{},loadExamples:()=>{},refreshOrder,orderError}}>{children}</Context.Provider>;
}
