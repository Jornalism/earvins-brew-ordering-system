import http from 'node:http';import {isIP} from 'node:net';import {createDemoStore,DemoError,uuid} from './store.mjs';
import {serverFrameRelay} from './relay.mjs';
const loopback=ip=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(ip);
export function privateIPv4(ip){const p=ip.split('.').map(Number);return isIP(ip)===4&&(p[0]===10||(p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168));}
export function createDemoServer({menu,address,netmask,port,upstreamPort,env=process.env}){
 if(env.NODE_ENV!=='development'||env.EARVINS_LAN_DEMO!=='1'||env.EARVINS_LOCAL_ORDERING==='1'||(env.EARVINS_RUNTIME&&env.EARVINS_RUNTIME!=='local')||env.CLOUDFLARE_ACCOUNT_ID||env.EARVINS_RELEASE_ARTIFACT==='1'||!privateIPv4(address))throw Error('DEMO_DEVELOPMENT_ONLY');
 const store=createDemoStore(menu),rates=new Map(),channels=new Set();
 const ipNumber=ip=>ip.split('.').reduce((n,p)=>(n*256+Number(p))>>>0,0),mask=ipNumber(netmask),network=ipNumber(address)&mask;
 const origins=new Set([`http://localhost:${port}`,`http://127.0.0.1:${port}`,`http://${address}:${port}`]);
 const output=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"frame-ancestors 'none'"});res.end(JSON.stringify(data));};
 const body=async req=>{if(req.headers['content-type']!=='application/json')throw new DemoError(415,'DEMO_JSON_REQUIRED');let n=0;const chunks=[];for await(const chunk of req){n+=chunk.length;if(n>16384)throw new DemoError(413,'DEMO_BODY_TOO_LARGE');chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString());}catch{throw new DemoError(400,'DEMO_BAD_JSON');}};
 const server=http.createServer(async(req,res)=>{try{
  const remote=req.socket.remoteAddress||'',ip=remote.replace(/^::ffff:/,''),local=loopback(remote);
  if(!local&&(!privateIPv4(ip)||(ipNumber(ip)&mask)!==network))return output(res,403,{error:'DEMO_LOCAL_SUBNET_ONLY'});
  const origin=`http://${req.headers.host||''}`;if(!origins.has(origin))return output(res,403,{error:'DEMO_HOST_DENIED'});
  const url=new URL(req.url,origin),pathname=url.pathname;
  if(req.headers.origin&&req.headers.origin!==origin||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return output(res,403,{error:'DEMO_ORIGIN_DENIED'});
  const admin=pathname==='/local-demo/admin'||pathname.startsWith('/api/local-demo/admin');
  if(admin&&(!local||!['localhost','127.0.0.1'].includes(url.hostname)))return output(res,403,{error:'DEMO_DASHBOARD_LAPTOP_ONLY'});
  if(req.method!=='GET'&&req.headers.origin!==origin)return output(res,403,{error:'DEMO_ORIGIN_REQUIRED'});
  const now=Date.now(),rate=rates.get(ip);if(!rate||now-rate.time>60000){if(rates.size>200)rates.clear();rates.set(ip,{time:now,count:1});}else if(++rate.count>600)return output(res,429,{error:'DEMO_RATE_LIMIT'});
  const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('earvins_lan_demo='))?.slice(17);
  if(pathname==='/api/local-full-menu'&&req.method==='GET'){
   const session=store.session(cookie);res.setHeader('Set-Cookie',`earvins_lan_demo=${session.id}; Path=/; HttpOnly; SameSite=Strict`);
   return output(res,200,{...store.menu,localDemo:{csrf:session.csrf,epoch:store.epoch}});
  }
  if(pathname.startsWith('/api/local-demo/')){
   if(req.method!=='GET')store.admit(cookie,req.headers['x-demo-csrf']);
   if(pathname==='/api/local-demo/orders'&&req.method==='POST')return output(res,200,{order:store.submit(cookie,req.headers['idempotency-key'],await body(req))});
   const receipt=pathname.match(/^\/api\/local-demo\/orders\/([a-f0-9-]+)$/i);if(receipt&&uuid.test(receipt[1])&&req.method==='GET')return output(res,200,{order:store.read(receipt[1],cookie)});
   if(pathname==='/api/local-demo/admin/orders'&&req.method==='GET')return output(res,200,{orders:store.list(),epoch:store.epoch});
   if(pathname==='/api/local-demo/admin/status'&&req.method==='POST'){const input=await body(req);if(!input||Object.keys(input).some(k=>!['id','status'].includes(k)))throw new DemoError(422,'DEMO_INVALID_UPDATE');return output(res,200,{order:store.update(input.id,input.status)});}
   if(pathname==='/api/local-demo/admin/reset'&&req.method==='POST'){const input=await body(req);if(input?.confirm!=='RESET DEMO')throw new DemoError(422,'DEMO_RESET_CONFIRMATION_REQUIRED');return output(res,200,{epoch:store.reset()});}
   return output(res,404,{error:'DEMO_ROUTE_NOT_FOUND'});
  }
  // Only existing customer UI, a separate demo dashboard and known static assets.
  // No proxying /admin, /api/admin, /api/guest, /api/catalog, Auth or arbitrary URLs.
  const page=['/','/menu','/cart','/local-demo/admin'].includes(pathname)||/^\/product\/[a-f0-9-]{36}$/i.test(pathname)||/^\/order\/[a-f0-9-]{36}(\/status)?$/i.test(pathname);
  const decoded=decodeURIComponent(pathname);
  const asset=/^\/_next\/static\/[a-zA-Z0-9_./()[\]@-]+$/.test(decoded)&&!decoded.includes('..')||/^\/images\/local-full-menu\/[a-f0-9-]{36}\.webp$/i.test(pathname)||decoded==="/images/Earvins's Logo.png";
  if(req.method!=='GET'||!(page||asset))return output(res,404,{error:'DEMO_ROUTE_NOT_FOUND'});
  const headers={host:`127.0.0.1:${upstreamPort}`};for(const name of ['accept','rsc','next-router-state-tree','next-router-prefetch','next-url','range'])if(typeof req.headers[name]==='string')headers[name]=req.headers[name];
  // Required by the installed Next development RSC/debug protocol. These are
  // bounded random rendering IDs, never authentication or session headers.
  for(const name of ['x-nextjs-request-id','x-nextjs-html-request-id'])if(typeof req.headers[name]==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(req.headers[name]))headers[name]=req.headers[name];
  const upstream=http.request({hostname:'127.0.0.1',port:upstreamPort,path:url.pathname+url.search,method:'GET',headers},r=>{
   const safe={};for(const name of ['content-type','content-length','content-encoding','vary'])if(r.headers[name])safe[name]=r.headers[name];
   res.writeHead(r.statusCode||502,{...safe,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':`connect-src 'self' ws://localhost:${port} ws://127.0.0.1:${port} ws://${address}:${port}; frame-ancestors 'none'; form-action 'self'; base-uri 'self'`});r.pipe(res);
  });upstream.setTimeout(60000,()=>upstream.destroy());upstream.on('error',()=>{if(!res.headersSent)output(res,502,{error:'DEMO_UI_NOT_READY'});else res.destroy();});upstream.end();
 }catch(e){if(!res.headersSent)output(res,e instanceof DemoError?e.status:400,{error:e instanceof DemoError?e.message:'DEMO_REQUEST_REJECTED'});else res.destroy();}});
 // Next 16 development hydration receives React debug records over /_next/hmr.
 // Forward server records, but discard client text/binary commands/logs. Only
 // bounded WebSocket control frames may travel back to the isolated UI child.
 server.on('upgrade',(req,socket,head)=>{
  const remote=req.socket.remoteAddress||'',ip=remote.replace(/^::ffff:/,''),origin=`http://${req.headers.host||''}`;
  let url;try{url=new URL(req.url,origin);}catch{socket.destroy();return;}
  if((!loopback(remote)&&(!privateIPv4(ip)||(ipNumber(ip)&mask)!==network))||!origins.has(origin)||req.headers.origin!==origin||url.pathname!=='/_next/hmr'||[...url.searchParams.keys()].some(k=>k!=='id')||!/^[-a-zA-Z0-9_]{1,128}$/.test(url.searchParams.get('id')||'')||req.headers.upgrade?.toLowerCase()!=='websocket'){socket.destroy();return;}
  channels.add(socket);socket.on('close',()=>channels.delete(socket));
  const upstream=http.request({hostname:'127.0.0.1',port:upstreamPort,path:url.pathname+url.search,headers:{host:`127.0.0.1:${upstreamPort}`,origin:`http://127.0.0.1:${upstreamPort}`,connection:'Upgrade',upgrade:'websocket','sec-websocket-key':req.headers['sec-websocket-key'],'sec-websocket-version':'13'}});
  upstream.on('upgrade',(response,peer,initial)=>{
   socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${response.headers['sec-websocket-accept']}\r\n\r\n`);const forward=serverFrameRelay(frame=>socket.write(frame),()=>socket.destroy());if(initial.length)forward(initial);peer.on('data',forward);
   let buffer=Buffer.alloc(0),frames=0;
   function read(chunk){buffer=Buffer.concat([buffer,chunk]);if(buffer.length>32768){socket.destroy();return;}while(buffer.length>=2){let length=buffer[1]&127,offset=2;if(!(buffer[1]&128)||(buffer[0]&112)){socket.destroy();return;}if(length===127){socket.destroy();return;}if(length===126){if(buffer.length<4)return;length=buffer.readUInt16BE(2);offset=4;}if(length>16384){socket.destroy();return;}const total=offset+4+length;if(buffer.length<total)return;const frame=buffer.subarray(0,total);buffer=buffer.subarray(total);const opcode=frame[0]&15;if(opcode>=8){if(![8,9,10].includes(opcode)||length>125||!(frame[0]&128)){socket.destroy();return;}peer.write(frame);}else if(++frames>1000){socket.destroy();return;}}}
   socket.on('data',read);if(head.length)read(head);socket.on('close',()=>peer.destroy());peer.on('close',()=>socket.destroy());peer.on('end',()=>socket.end());peer.on('error',()=>socket.destroy());socket.on('error',()=>peer.destroy());
  });upstream.on('response',()=>socket.destroy());upstream.on('error',()=>socket.destroy());upstream.end();
 });
 server.closeDemoChannels=()=>{for(const channel of channels)channel.destroy();channels.clear();};
 server.requestTimeout=15000;server.headersTimeout=10000;return server;
}
