'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {useOrder} from './order-provider';
import {PageBar,ItemSummary,StatusBadge,CounterNotice,EmptyState} from './ui';
import {money,type OrderStatus} from '@/lib/menu';
import {pollingDelay,terminalStatus} from '@/lib/performance';
const messages:Record<OrderStatus,string>={'Pending Payment':'Please pay at the counter so we can begin preparing your order.','Preparing':'We’re preparing your order. Please wait for your queue number to be called.','Ready for Pickup':'Your order is ready! Please collect it at the counter.','Completed':'Thank you for visiting Earvin’s Brew. Enjoy your order!','Cancelled':'This order has been cancelled. Please speak to our counter staff if you need help.'};
export function OrderView({id,statusPage=false}:{id:string;statusPage?:boolean}){
 const {orders,ready,live,localDemo,refreshOrder,orderError}=useOrder();const [loaded,setLoaded]=useState(false);
 useEffect(()=>{
  if((!live&&!localDemo)||!refreshOrder)return;
  let stopped=false,busy=false,status:OrderStatus|undefined,failures=0,blocked=false,timer:ReturnType<typeof setTimeout>|undefined,lastRead=0,notBefore=0;
  const schedule=(delay:number|null)=>{clearTimeout(timer);if(!stopped&&delay!==null&&!document.hidden&&navigator.onLine)timer=setTimeout(()=>void load(),delay);};
  const load=async()=>{
   if(stopped||busy||document.hidden||!navigator.onLine||terminalStatus(status)||blocked)return;
   busy=true;let retry=0;
   try{status=(await refreshOrder(id)).status;failures=0;lastRead=Date.now();}
   catch(e){const error=e as {status?:number;retryAfter?:number};failures++;retry=error.retryAfter||0;notBefore=Date.now()+(pollingDelay(undefined,failures,retry)||0);if([401,403,404].includes(error.status||0))blocked=true;}
   finally{busy=false;if(!stopped)setLoaded(true);if(!blocked)schedule(pollingDelay(status,failures,retry));}
  };
  const wake=()=>{if(document.hidden||!navigator.onLine){clearTimeout(timer);return;}if(terminalStatus(status))return;const wait=Math.max(notBefore-Date.now(),2000-(Date.now()-lastRead));if(wait>0){if(!blocked)schedule(wait);return;}blocked=false;clearTimeout(timer);void load();};
  void load();window.addEventListener('online',wake);window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);window.addEventListener('offline',wake);
  return()=>{stopped=true;clearTimeout(timer);window.removeEventListener('online',wake);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);window.removeEventListener('offline',wake);};
 },[id,live,localDemo,refreshOrder]);
 const order=orders.find(x=>x.id===id);
 if(!ready||((live||localDemo)&&!loaded&&!order))return <p className="loading">Loading your order…</p>;
 if(!order)return <EmptyState title="Order not found">{live||localDemo?(orderError||'Please reconnect or ask counter staff for help.'):'This demo order is only available in the browser where it was placed.'}</EmptyState>;
 return <><PageBar title={statusPage?'Order status':'Order details'}/><div className="content"><p className="thank-you">{localDemo?'DEMO order received — no real order':'Thank you for your order!'}</p><section className="order-panel"><h2>Queueing number: <span>{order.queue}</span></h2><StatusBadge status={order.status}/><h2 className="order-table">Table {order.table}</h2>{order.items.map(item=><ItemSummary key={item.id} item={item}/>)}<div className="total"><span>Total:</span><strong>{money(order.items.reduce((sum,x)=>sum+x.price*x.quantity,0))}</strong></div></section>{statusPage?<section className="counter-notice"><p role="status">{localDemo?`Demo status: ${order.status}. No payment or real fulfillment.`:messages[order.status]}</p></section>:localDemo?<p className="demo-note">LOCAL DEMO — NO REAL ORDERS. Watch the laptop demo dashboard for status updates.</p>:<CounterNotice/>}{orderError&&<p role="alert">{orderError}</p>}{!statusPage&&<Link className="button outline" href={`/order/${id}/status`}>View order status</Link>}<Link className="button primary" href="/menu">Back to Menu</Link>{!live&&!localDemo&&<p className="demo-note">Demo order · Status updates and daily queue resets are not connected yet.</p>}</div></>;
}
