// Loopback-only HTTP/SQL integration fixture. Never imported by src or deployed.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {randomUUID} from 'node:crypto';
import {OrderSignalRoom,signalResponse,publishOrderSignal} from '../src/lib/order-signals.ts';
import {parseOrderItem} from '../src/lib/guest/order-item-input.ts';
export function recoveryHttp(f,{port,upstream,root}){
 const origin='http://127.0.0.1:'+port,q=s=>"'"+String(s).replaceAll("'","''")+"'",b=s=>`decode(${q(s)},'hex')`,uuid=/^[a-f0-9-]{36}$/i;
 const sessions=new Map(),staff=new Map(),staffId=randomUUID();staff.set(staffId,'cafe_admin');
 const state={dropResponses:0,delay:0,sessionFailures:0,adminFailures:0,orderFailures:0,staleStatus:null,signalsEnabled:true,dropSignals:false,reads:0,adminReads:0,probes:0,eventConnections:0,lastCommit:0,posts:[],keys:[]};
 const rooms=new Map(),readers=new Set();
 const namespace={idFromName:name=>name,get:name=>({fetch:request=>{if(!rooms.has(name))rooms.set(name,new OrderSignalRoom());return rooms.get(name).fetch(request);}})};
 const publish=async id=>{if(!state.dropSignals)await publishOrderSignal(namespace,id);};
 const events=async(req,res,scope,id)=>{
  state.probes++;const controller=new AbortController();res.once('close',()=>controller.abort());
  const response=await signalResponse(state.signalsEnabled?namespace:undefined,new Request(origin+req.url,{headers:{accept:req.headers.accept||''},signal:controller.signal}),scope,id);
  res.writeHead(response.status,Object.fromEntries(response.headers));if(!response.body)return res.end();
  const reader=response.body.getReader();readers.add(reader);if(response.headers.get('content-type')?.includes('text/event-stream'))state.eventConnections++;
  try{while(!res.destroyed){const {value,done}=await reader.read();if(done)break;res.write(value);}}catch{}finally{readers.delete(reader);await reader.cancel().catch(()=>{});res.end();}
 };
 const json=(res,status,value)=>{if(res.destroyed)return;res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(value));};
 const read=async req=>{let raw='';for await(const part of req){raw+=part;if(raw.length>32768)throw Object.assign(Error(),{status:413});}return JSON.parse(raw);};
 const server=http.createServer(async(req,res)=>{try{
  if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!=='127.0.0.1:'+port)return json(res,403,{});
  const url=new URL(req.url,origin),p=url.pathname,cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split('='))),role=staff.get(cookies.recovery_staff);
  if(req.method!=='GET'&&req.headers.origin!==origin)return json(res,403,{});
  if(p.startsWith('/api/admin/')){
   if(!role)return json(res,401,{error:'STAFF_REQUIRED'});
   if(p==='/api/admin/order-events')return events(req,res,'staff');
   if(p==='/api/admin/session')return json(res,200,{user:{email:'synthetic@example.invalid',role,verified:true,canCancelPaid:false,canRefund:false},factorState:{total:1,unverifiedTotp:0,verifiedTotp:1,unexpected:0},factors:[],staffAccessReady:true});
   if(p==='/api/admin/orders'){state.adminReads++;
    if(state.adminFailures>0){state.adminFailures--;return json(res,503,{error:'BACKEND_UNAVAILABLE'});}
    return json(res,200,await f.json(f.staff(`select jsonb_build_object('orders',coalesce(jsonb_agg(to_jsonb(o)||jsonb_build_object('order_items',(select coalesce(jsonb_agg(to_jsonb(i)||jsonb_build_object('order_item_customizations',(select coalesce(jsonb_agg(to_jsonb(c)),'[]')from public.order_item_customizations c where order_item_id=i.id))),'[]')from public.order_items i where order_id=o.id),'order_refunds','[]'::jsonb,'order_status_history',(select coalesce(jsonb_agg(to_jsonb(h)),'[]')from public.order_status_history h where order_id=o.id))),'[]'))from public.orders o`,role)));
   }
   if(p==='/api/admin/transition'&&req.method==='POST'){if(req.headers['x-earvins-admin']!=='1')return json(res,403,{});const v=await read(req);await f.staff(`select public.transition_order(${q(v.id)},${q(v.expected)},${q(v.next)})`,role);state.lastCommit=Date.now();await publish(v.id);return json(res,200,{ok:true});}
   return json(res,404,{});
  }
  if(p==='/api/catalog'){const raw=await f.json(f.local('select private.local_catalog()')),catalog=await f.catalog();return json(res,200,{enabled:true,products:raw.map(p=>({...p,menuSectionId:p.sectionId,menuSection:p.sectionName})),sections:catalog.sections.map(s=>({id:s.id,name:s.name,sort_order:s.sortOrder,is_active:true}))});}
  if(p==='/api/table'){const v=await read(req);if(!uuid.test(v.tableQr||''))return json(res,422,{error:'INVALID_TABLE'});const number=await f.json(f.local(`select to_json(private.local_resolve_table(${q(v.tableQr)}))`));return number?json(res,200,{number}):json(res,422,{error:'INVALID_TABLE'});}
  if(p.startsWith('/api/catalog-image/')){const id=p.split('/').at(-1);if(!uuid.test(id))return json(res,404,{});const file=path.join(root,'public/images/local-full-menu',id+'.webp');if(!fs.existsSync(file))return json(res,404,{});res.writeHead(200,{'content-type':'image/webp'});return res.end(fs.readFileSync(file));}
  let sid=cookies.recovery_guest,s=sessions.get(sid);
  if(p==='/api/guest/session'){
   if(state.sessionFailures>0){state.sessionFailures--;return json(res,503,{error:'BACKEND_UNAVAILABLE'});}
   if(!s&&req.method==='GET')return json(res,401,{error:'SESSION_REQUIRED'});
   if(!s){s=await f.session('local');sid=randomUUID();sessions.set(sid,s);res.setHeader('set-cookie',`recovery_guest=${sid}; Path=/; HttpOnly; SameSite=Strict`);}
   return json(res,200,{csrfToken:'SYNTHETIC_CSRF'});
  }
  if(p==='/api/guest/orders'&&req.method==='POST'){
   if(!s||req.headers['x-csrf-token']!=='SYNTHETIC_CSRF')return json(res,401,{error:'SESSION_REQUIRED'});
   const body=await read(req),key=req.headers['idempotency-key'];state.posts.push(body);state.keys.push(key);
   if(!uuid.test(key||'')||!uuid.test(body.tableQr||'')||!Array.isArray(body.items)||!body.items.length||Object.keys(body).some(k=>!['tableQr','items'].includes(k)))return json(res,400,{error:'INVALID_REQUEST'});
   let items;try{items=body.items.map(parseOrderItem);}catch{return json(res,400,{error:'INVALID_REQUEST'});}
   const made=await f.json(f.local(`select row_to_json(o)from private.local_place_order(${b(s.token)},${q(body.tableQr)},${q(key)},${q(JSON.stringify(items))}::jsonb,${b(s.ip)},false)o`));
   const order=await f.json(f.local(`select private.read_guest_order(${b(s.token)},${q(made.id)})`));
   state.lastCommit=Date.now();await publish(order.id);
   // Withhold success after COMMIT. A controlled 503 avoids Edge's automatic
   // socket replay obscuring the application's confirmation-recovery path.
   if(state.dropResponses>0){state.dropResponses--;return json(res,503,{error:'COMMIT_RESPONSE_UNCONFIRMED'});}
   if(state.delay)await new Promise(resolve=>setTimeout(resolve,state.delay));
   return json(res,200,{order});
  }
  if(p.startsWith('/api/guest/orders/')){if(!s)return json(res,401,{});const parts=p.split('/'),id=parts[4];if(!uuid.test(id)||parts.length>6||parts[5]&&parts[5]!=='events')return json(res,404,{});try{
   const order=await f.json(f.local(`select private.read_guest_order(${b(s.token)},${q(id)})`));
   if(parts[5]==='events')return events(req,res,'order',id);
   state.reads++;if(state.orderFailures>0){state.orderFailures--;return json(res,503,{error:'BACKEND_UNAVAILABLE'});}if(state.staleStatus){const stale=state.staleStatus;state.staleStatus=null;return json(res,200,{order:{...order,status:stale}});}return json(res,200,{order});
  }catch{return json(res,404,{error:'ORDER_NOT_FOUND'});}}
  if(p.startsWith('/api/'))return json(res,404,{error:'TEST_ROUTE_DENIED'});
  if(req.method!=='GET')return json(res,405,{});
  const headers={host:'127.0.0.1:'+upstream};for(const k of ['accept','rsc','next-router-state-tree','next-router-prefetch','next-url'])if(req.headers[k])headers[k]=req.headers[k];
  const proxy=http.request({hostname:'127.0.0.1',port:upstream,path:req.url,headers},r=>{res.writeHead(r.statusCode||502,r.headers);r.pipe(res);});proxy.on('error',()=>json(res,502,{}));proxy.end();
 }catch(e){json(res,e.status||(e.detail?.includes('Idempotency conflict')?409:e.sqlstate==='42501'?403:422),{error:'SYNTHETIC_REQUEST_REJECTED'});}});
 return{server,state,origin,staffId,publish,disconnect:async()=>{for(const reader of [...readers])await reader.cancel().catch(()=>{});}};
}
