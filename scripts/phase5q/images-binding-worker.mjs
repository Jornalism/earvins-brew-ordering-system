// Isolated LOCAL binding experiment, not an application upload endpoint.
const imagesBindingWorker={async fetch(request,env){
 const headers={'Cache-Control':'private, no-store'};
 if(new URL(request.url).pathname==='/health')return new Response('local',{headers});
 if(request.method!=='POST')return new Response(null,{status:405,headers});
 try{
  const reader=request.body?.getReader();if(!reader)return new Response(null,{status:422,headers});
  const chunks=[];let length=0;
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>1048576){await reader.cancel();return new Response(null,{status:413,headers});}chunks.push(value);}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const text=new TextDecoder();if(length<12||request.headers.get('content-type')!=='image/webp'||text.decode(bytes.subarray(0,4))!=='RIFF'||text.decode(bytes.subarray(8,12))!=='WEBP')return new Response(null,{status:422,headers});
  const info=await env.IMAGES.info(new Blob([bytes]).stream());
  if(!info.width||!info.height||info.width*info.height>16000000)return new Response(null,{status:422,headers});
  const scale=Math.min(1,1600/info.width,1600/info.height);
  const result=await env.IMAGES.input(new Blob([bytes]).stream()).transform({width:Math.max(1,Math.round(info.width*scale)),height:Math.max(1,Math.round(info.height*scale))}).output({format:'image/webp'});
  const output=await result.response();const optimized=await output.arrayBuffer();
  if(optimized.byteLength>1048576)return new Response(null,{status:422,headers});
  return new Response(optimized,{headers:{...headers,'Content-Type':'image/webp'}});
 }catch{return new Response(null,{status:422,headers});}
}};
export default imagesBindingWorker;
