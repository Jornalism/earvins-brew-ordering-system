import{env}from'cloudflare:workers';
import{DraftImageError,draftImageHash,inspectWebP,MAX_IMAGE_BYTES,type PreparedImage,type ImagesBinding}from'./product-image-contract';
let active=0;
export async function prepareDraftImage(bytes:Buffer):Promise<PreparedImage>{
 const dimensions=inspectWebP(bytes),binding=env.IMAGES as ImagesBinding|undefined;
 if(!binding)throw new DraftImageError('IMAGE_UNAVAILABLE');
 if(active>=2)throw new DraftImageError('IMAGE_BUSY');active++;
 // Deadline returns safely without admitting replacement work while the binding
 // still executes. No Storage write happens inside this isolated processing job.
 let timer:ReturnType<typeof setTimeout>|undefined;
 const work=(async()=>{
  try{
   const info=await binding.info(new Blob([new Uint8Array(bytes)]).stream());
   if(info.width!==dimensions.width||info.height!==dimensions.height||!['webp','image/webp'].includes(info.format||''))throw new DraftImageError('INVALID_WEBP');
   const scale=Math.min(1,1600/dimensions.width,1600/dimensions.height);
   const result=await binding.input(new Blob([new Uint8Array(bytes)]).stream()).transform({width:Math.max(1,Math.round(dimensions.width*scale)),height:Math.max(1,Math.round(dimensions.height*scale))}).output({format:'image/webp',quality:88,anim:false});
   const response=await result.response(),reader=response.body?.getReader();if(!reader||!response.ok)throw new DraftImageError('IMAGE_UNAVAILABLE');
   const chunks:Uint8Array[]=[];let length=0;
   for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX_IMAGE_BYTES){await reader.cancel();throw new DraftImageError('IMAGE_TOO_LARGE');}chunks.push(value);}
   const output=Buffer.concat(chunks.map(b=>Buffer.from(b))),final=inspectWebP(output);
   if(final.width>1600||final.height>1600)throw new DraftImageError('INVALID_WEBP');
   return{bytes:output,sha256:draftImageHash(output),originalBytes:bytes.length};
  }catch(error){if(error instanceof DraftImageError)throw error;throw new DraftImageError('IMAGE_UNAVAILABLE');}
  finally{active--;if(timer)clearTimeout(timer);}
 })();
 try{return await Promise.race([work,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new DraftImageError('IMAGE_UNAVAILABLE')),5000);})]);}
 finally{if(timer)clearTimeout(timer);}
}
