// Test/build preload: external sockets and fetch are denied; localhost only.
import net from 'node:net';
import {syncBuiltinESMExports} from 'node:module';
const allowed=h=>['127.0.0.1','localhost','::1'].includes(h);
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){let a=args[0];if(Array.isArray(a))a=a[0];if(typeof a==='string')throw Error('OFFLINE_SOCKET_PATH_DENIED');
 const host=typeof a==='object'?a.host:typeof args[1]==='string'?args[1]:'localhost';if(!allowed(host||'localhost'))throw Error('OFFLINE_EXTERNAL_SOCKET_DENIED');return connect.apply(this,args);};
const wire=globalThis.fetch;globalThis.fetch=(x,init)=>{if(!allowed(new URL(typeof x==='string'||x instanceof URL?x:x.url).hostname))throw Error('OFFLINE_EXTERNAL_FETCH_DENIED');return wire(x,init);};
syncBuiltinESMExports();
