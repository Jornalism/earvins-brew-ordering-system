import 'server-only';
import{prepareDraftImage as processImage}from'./image-runtime';
import{DraftImageError,draftImageHash,IMAGE_PRESET,type PreparedImage}from'./product-image-contract';
export{DraftImageError,draftImageHash}from'./product-image-contract';
// Only byte transformations are cached, NEVER staff permission, publication,
// target-path authorization or public responses. Both callers recheck RLS.
const cache=new Map<string,{value:PreparedImage;until:number}>();
const running=new Map<string,Promise<PreparedImage>>();let cachedBytes=0;
export async function prepareDraftImage(bytes:Buffer):Promise<PreparedImage>{
 if(bytes.length>1048576)throw new DraftImageError('WEBP_REQUIRED');
 const key=IMAGE_PRESET+':'+draftImageHash(bytes),now=Date.now();
 for(const [id,entry]of cache)if(entry.until<now){cachedBytes-=entry.value.bytes.length;cache.delete(id);}
 const old=cache.get(key);if(old)return{...old.value,bytes:Buffer.from(old.value.bytes)};
 let job=running.get(key);
 if(!job){
  if(running.size>=2)throw new DraftImageError('IMAGE_BUSY');
  job=processImage(bytes).then(value=>{
   while(cache.size>=8||cachedBytes+value.bytes.length>4194304){const id=cache.keys().next().value;if(!id)break;cachedBytes-=cache.get(id)!.value.bytes.length;cache.delete(id);}
   cache.set(key,{value,until:Date.now()+300000});cachedBytes+=value.bytes.length;return value;
  }).finally(()=>running.delete(key));running.set(key,job);
 }
 const value=await job;return{...value,bytes:Buffer.from(value.bytes)};
}
