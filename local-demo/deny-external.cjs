/* eslint-disable @typescript-eslint/no-require-imports -- Synchronous Node --require preload is intentionally CommonJS. */
// The isolated UI child cannot contact Supabase or any external host.
const net=require('node:net'),{syncBuiltinESMExports}=require('node:module');
const allowed=host=>['localhost','127.0.0.1','::1'].includes(host);
const original=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){const first=Array.isArray(args[0])?args[0]:args,options=first[0];const host=typeof options==='object'?options.host:typeof first[1]==='string'?first[1]:'localhost';if(!allowed(host||'localhost'))throw Error('DEMO_EXTERNAL_NETWORK_DENIED');return original.apply(this,args);};
const fetchOriginal=globalThis.fetch;globalThis.fetch=function(input,...rest){const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);if(!allowed(url.hostname))throw Error('DEMO_EXTERNAL_NETWORK_DENIED');return fetchOriginal(input,...rest);};
require('node:tls').connect=()=>{throw Error('DEMO_EXTERNAL_TLS_DENIED');};syncBuiltinESMExports();
