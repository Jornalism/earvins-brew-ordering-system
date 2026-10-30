// Disposable LOCAL worker only, never imported into Next routes.
import {guestTransaction} from '../../src/lib/guest/database';
const worker={async fetch(request:Request,env:Record<string,string>){
 if(new URL(request.url).hostname!=='127.0.0.1'||request.method!=='POST')return new Response(null,{status:404});
 const body=await request.json() as {action:string;slot?:number;order?:string};
 if(body.action==='health')return Response.json({ok:true,runtime:'workerd'});
 if(body.action==='tls-probe'){
  // SSLRequest/handshake ONLY: sends no PostgreSQL startup/auth credentials.
  const {connect}=await import('cloudflare:sockets');let socket=connect({hostname:'tls-tx',port:6432},{secureTransport:'starttls'});
  socket.closed.catch(()=>{});let timer:ReturnType<typeof setTimeout>|undefined;
  try{const writer=socket.writable.getWriter();await writer.write(new Uint8Array([0,0,0,8,4,210,22,47]));writer.releaseLock();const reader=socket.readable.getReader();const reply=await reader.read();reader.releaseLock();if(reply.value?.[0]!==83)throw Error('SSLRequest rejected');
   // ca is intentionally a probe, not a claim that StartTLS supports this Node option.
   socket=socket.startTls({ca:env.TEST_CA});socket.closed.catch(()=>{});
   // opened alone is NOT evidence of completed certificate verification.
   // An encrypted Startup packet for a nonexistent test user forces TLS and
   // the first server read. No password, guest token or real login is sent.
   const fields=new TextEncoder().encode('user\0nonexistent_tls_probe\0database\0postgres\0\0');const packet=new Uint8Array(8+fields.length),view=new DataView(packet.buffer);view.setUint32(0,packet.length);view.setUint32(4,196608);packet.set(fields,8);
   const tlsWriter=socket.writable.getWriter();await tlsWriter.write(packet);tlsWriter.releaseLock();const tlsReader=socket.readable.getReader();
   const tlsReply=await Promise.race([tlsReader.read(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('TLS probe timeout')),3000);})]);tlsReader.releaseLock();if(tlsReply.done||!tlsReply.value?.length)throw Error('TLS peer closed before protocol response');return Response.json({ok:true});
  }catch(e){return Response.json({ok:false,diagnostic:String((e as Error).message).slice(0,300)},{status:503});}
  finally{clearTimeout(timer);await socket.close().catch(()=>{});}
 }
 if(!['basic','abort','hold','deadline','wrong-ca','wrong-name','order','tampered-order','read-other','raw-table','lock','try-lock'].includes(body.action))return new Response(null,{status:400});
 const start=performance.now(),controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 if(body.action==='abort')timer=setTimeout(()=>controller.abort(),150);
 const config={databaseUrl:body.action==='wrong-name'?env.TEST_DATABASE_URL.replace('@tls-tx:','@tls-wrong:'):env.TEST_DATABASE_URL,localTest:false,tls:{ca:body.action==='wrong-ca'?env.WRONG_CA:env.TEST_CA,rejectUnauthorized:true}};
 try{
  const value=await guestTransaction(config as never,async db=>{
   if(body.action==='raw-table')return (await db.query('select * from public.orders')).rows;
   if(body.action==='lock'){await db.query('select pg_advisory_xact_lock(51007001)');await db.query('select pg_sleep(0.7)');return {locked:true};}
   if(body.action==='try-lock')return (await db.query('select pg_try_advisory_xact_lock(51007001) as locked')).rows[0];
   if(['order','tampered-order','read-other'].includes(body.action)){
    const guests=JSON.parse(env.TEST_GUESTS) as {hash:string;ip:string;key:string}[];
    if(!Number.isInteger(body.slot)||body.slot!<0||body.slot!>=guests.length)throw Error('Invalid fixture slot');
    const g=guests[body.slot!],hash=Buffer.from(g.hash,'hex');
    if(body.action==='read-other')return (await db.query('select private.read_guest_order($1,$2) as value',[hash,body.order])).rows[0].value;
    const item={product_id:env.TEST_PRODUCT,quantity:2,...(body.action==='tampered-order'?{unit_price:0,total:0}:{})};
    const made=(await db.query('select id,queue_number,business_date from private.place_order($1,$2,$3,$4::jsonb,$5,false)',[hash,env.TEST_QR,g.key,JSON.stringify([item]),Buffer.from(g.ip,'hex')])).rows[0];
    const read=(await db.query('select private.read_guest_order($1,$2) as value',[hash,made.id])).rows[0].value;
    return {...made,total:read.total};
   }
   if(['hold','abort'].includes(body.action))await db.query('select pg_sleep(0.7)');
   if(body.action==='deadline')for(let i=0;i<3;i++)await db.query('select pg_sleep(4)');
   return (await db.query('select current_user,session_user,(select ssl from pg_stat_ssl where pid=pg_backend_pid()) as backend_tls,pg_backend_pid() as pid')).rows[0];
  },AbortSignal.any([request.signal,controller.signal]));
  return Response.json({ok:true,value,wallMs:performance.now()-start},{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const diagnostic=String((error as Error).message||'').replaceAll(new URL(env.TEST_DATABASE_URL).password,'[redacted]').replace(/postgres(?:ql)?:\/\/\S+/gi,'[database URL redacted]').replace(/[A-Za-z0-9_-]{32,}/g,'[opaque]').slice(0,240);
  return Response.json({ok:false,code:(error as {code?:string}).code||'UNAVAILABLE',diagnostic,wallMs:performance.now()-start},{status:503,headers:{'Cache-Control':'no-store'}});}
 finally{clearTimeout(timer);}
}};
export default worker;
