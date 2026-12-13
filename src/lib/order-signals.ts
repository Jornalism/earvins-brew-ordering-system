// Invalidation signals only. No order data, identities, tokens or durable state.
export type SignalNamespace={idFromName(name:string):unknown;get(id:unknown):{fetch(request:Request):Promise<Response>}};
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
function room(scope:'staff'|'order',id?:string){if(scope==='order'&&(!id||!uuid.test(id)))throw Error('INVALID_ORDER');return scope==='staff'?'staff-queue':'order:'+id;}
export async function signalResponse(namespace:SignalNamespace|undefined,request:Request,scope:'staff'|'order',id?:string){
 // Callers MUST perform their normal guest ownership or staff AAL2 admission first.
 const key=room(scope,id);
 if(!namespace)return Response.json({available:false},{status:501,headers:{'Cache-Control':'private, no-store'}});
 if(request.headers.get('accept')==='application/json')return Response.json({available:true},{headers:{'Cache-Control':'private, no-store'}});
 return namespace.get(namespace.idFromName(key)).fetch(new Request('https://order-signals.invalid/watch',{signal:request.signal}));
}
export async function publishOrderSignal(namespace:SignalNamespace|undefined,id:string){
 if(!namespace||!uuid.test(id))return;
 // Best effort AFTER commit. Failure must never change an order result or retry its write.
 await Promise.allSettled((['staff','order'] as const).map(scope=>namespace.get(namespace.idFromName(room(scope,id))).fetch(new Request('https://order-signals.invalid/publish',{method:'POST',signal:AbortSignal.timeout(1000)}))));
}
/** Native Durable Object fetch class. Internal binding only; no public relay route.
 * SQLite namespace supports Free; no SQL/storage is used for these transient hints. */
export class OrderSignalRoom {
 private clients=new Set<{send:(event:string)=>void;close:()=>void}>();
 async fetch(request:Request):Promise<Response>{
  const path=new URL(request.url).pathname;
  if(path==='/publish'&&request.method==='POST'){
   if(request.body){const reader=request.body.getReader();const first=await reader.read();await reader.cancel();if(!first.done||first.value?.byteLength)return new Response(null,{status:400});}
   for(const client of [...this.clients])client.send('changed');return new Response(null,{status:204});
  }
  if(path!=='/watch'||request.method!=='GET'||request.body)return new Response(null,{status:404});
  if(this.clients.size>=24)return new Response(null,{status:429,headers:{'Retry-After':'10'}});
  let remove=()=>{};
  const body=new ReadableStream<Uint8Array>({start:controller=>{
   let closed=false;const encoder=new TextEncoder();
   const close=()=>{if(closed)return;closed=true;clearTimeout(ttl);clearInterval(ping);this.clients.delete(client);request.signal.removeEventListener('abort',close);try{controller.close();}catch{}};
   const send=(event:string)=>{if(closed)return;try{if((controller.desiredSize??0)<0){close();return;}controller.enqueue(encoder.encode(`event: ${event}\ndata: {}\n\n`));}catch{close();}};
   const client={send,close},ttl=setTimeout(()=>{send('renew');close();},30000),ping=setInterval(()=>send('heartbeat'),10000);
   this.clients.add(client);remove=close;request.signal.addEventListener('abort',close,{once:true});if(request.signal.aborted)close();else send('ready');
  },cancel:()=>remove()});
  return new Response(body,{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }
}
