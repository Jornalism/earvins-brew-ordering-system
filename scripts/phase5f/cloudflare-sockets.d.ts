// Narrow test-only declarations. The ca field is an experimental probe, not
// documented as a supported cloudflare:sockets StartTLS option.
declare module 'cloudflare:sockets'{
 interface Socket{opened:Promise<unknown>;closed:Promise<unknown>;readable:ReadableStream<Uint8Array>;writable:WritableStream<Uint8Array>;startTls(options?:{expectedServerHostname?:string;ca?:string}):Socket;close():Promise<void>}
 export function connect(address:{hostname:string;port:number},options:{secureTransport:'starttls'}):Socket;
}
