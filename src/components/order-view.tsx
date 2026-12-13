'use client';
import Link from 'next/link';
import {useCallback,useState} from 'react';
import {useOrder} from './order-provider';
import {PageBar,ItemSummary,StatusBadge,CounterNotice,EmptyState} from './ui';
import {money,type OrderStatus} from '@/lib/menu';
import {terminalStatus} from '@/lib/performance';
import {useOrderUpdates,updateMessage} from '@/lib/use-order-updates';
const messages:Record<OrderStatus,string>={'Pending Payment':'Please pay at the counter so we can begin preparing your order.','Preparing':'We’re preparing your order. Please wait for your queue number to be called.','Ready for Pickup':'Your order is ready! Please collect it at the counter.','Completed':'Thank you for visiting Earvin’s Brew. Enjoy your order!','Cancelled':'This order has been cancelled. Please speak to our counter staff if you need help.'};
export function OrderView({id,statusPage=false}:{id:string;statusPage?:boolean}){
 const {orders,ready,live,localDemo,refreshOrder,orderError}=useOrder();const [loaded,setLoaded]=useState(false);
 const read=useCallback(async()=>{try{if(refreshOrder)return terminalStatus((await refreshOrder(id)).status);}finally{setLoaded(true);}},[refreshOrder,id]);
 const updates=useOrderUpdates({enabled:!!((live||localDemo)&&refreshOrder),events:live?`/api/guest/orders/${id}/events`:undefined,read});
 const order=orders.find(x=>x.id===id);
 if(!ready||((live||localDemo)&&!loaded&&!order&&updates.phase!=='offline'))return <p className="loading">Loading your order…</p>;
 if(!order)return <EmptyState title={live||localDemo?"Order status unavailable":"Order not found"}>{live||localDemo?(orderError||'Please reconnect or ask counter staff for help.'):'This demo order is only available in the browser where it was placed.'}</EmptyState>;
 return <><PageBar title={statusPage?'Order status':'Order details'}/><div className="content"><p className="thank-you">{localDemo?'DEMO order received — no real order':'Thank you for your order!'}</p><section className="order-panel"><h2>Queueing number: <span>{order.queue}</span></h2><StatusBadge status={order.status}/><h2 className="order-table">Table {order.table}</h2>{order.items.map(item=><ItemSummary key={item.id} item={item}/>)}<div className="total"><span>Total:</span><strong>{money(order.items.reduce((sum,x)=>sum+x.price*x.quantity,0))}</strong></div></section>{statusPage?<section className="counter-notice"><p role="status">{localDemo?`Demo status: ${order.status}. No payment or real fulfillment.`:messages[order.status]}</p></section>:localDemo?<p className="demo-note">LOCAL DEMO — NO REAL ORDERS. Watch the laptop demo dashboard for status updates.</p>:<CounterNotice/>}{(live||localDemo)&&<div className="order-updates"><p role="status" data-order-connection>{updateMessage(updates.phase,updates.lastConfirmed)}</p>{['paused','delayed'].includes(updates.phase)&&<button className="button outline" onClick={updates.retry}>Retry status check</button>}</div>}{orderError&&<p role="alert">{orderError}</p>}{!statusPage&&<Link className="button outline" href={`/order/${id}/status`}>View order status</Link>}<Link className="button primary" href="/menu">Back to Menu</Link>{!live&&!localDemo&&<p className="demo-note">Demo order · Status updates and daily queue resets are not connected yet.</p>}</div></>;
}
