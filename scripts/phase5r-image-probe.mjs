// LOCAL test entry, never an application route. Executes the actual shared app
// processor plus Workers runtime alias, without Auth/DB/Storage side effects.
import{prepareDraftImage}from'../src/lib/admin/product-image';
import{Buffer}from'node:buffer';
const probe={async fetch(request){
 if(new URL(request.url).pathname==='/health')return new Response('local');
 try{const bytes=Buffer.from(await request.arrayBuffer());const result=await prepareDraftImage(bytes);return new Response(result.bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store',ETag:'"'+result.sha256+'"'}});}
 catch(e){return new Response(e.message,{status:e.message==='IMAGE_BUSY'?429:e.message==='IMAGE_UNAVAILABLE'?503:422,headers:{'Cache-Control':'no-store'}});}
}};
export default probe;
