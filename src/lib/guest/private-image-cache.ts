import 'server-only';
import {createHash} from 'node:crypto';
import {createSingleFlight} from '../performance';

type ImageValue={bytes:Uint8Array;etag:string;originEtag:string|null};
// Bounded process-local BYTE cache only. Every reuse rechecks publication in
// catalog.ts and revalidates with authenticated Storage. Never caches authority.
export class PrivateImageCache{
 private entries=new Map<string,ImageValue>();
 private total=0;
 private flight=createSingleFlight<ImageValue>();
 constructor(private readonly budget=16*1024*1024){}
 async read(key:string,fetchImage:(etag:string|null)=>Promise<Response>){
  return this.flight(key,async()=>{
   const old=this.entries.get(key);
   const res=await fetchImage(old?.originEtag??null);
   if(res.status===304){
    if(!old||!old.originEtag)throw Error('Invalid image revalidation');
    this.entries.delete(key);this.entries.set(key,old);return old;
   }
   if(!res.ok){this.remove(key);await res.body?.cancel();throw Error('Image unavailable');}
   if(!res.headers.get('content-type')?.toLowerCase().startsWith('image/webp'))throw Error('Invalid image type');
   const length=Number(res.headers.get('content-length')||0);if(length>1048576){await res.body?.cancel();throw Error('Image too large');}
   const reader=res.body?.getReader();if(!reader)throw Error('Missing image');
   const chunks:Uint8Array[]=[];let size=0;
   try{for(;;){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>1048576)throw Error('Image too large');chunks.push(next.value);}}
   catch(e){await reader.cancel().catch(()=>{});throw e;}
   const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
   if(size<12||Buffer.from(bytes.subarray(0,4)).toString()!=='RIFF'||Buffer.from(bytes.subarray(8,12)).toString()!=='WEBP')throw Error('Invalid image');
   const value={bytes,etag:'"'+createHash('sha256').update(bytes).digest('hex')+'"',originEtag:res.headers.get('etag')};
   this.remove(key);
   while(this.entries.size&&(this.total+size>this.budget||this.entries.size>=128))this.remove(this.entries.keys().next().value!);
   if(size<=this.budget){this.entries.set(key,value);this.total+=size;}
   return value;
  });
 }
 private remove(key:string){const old=this.entries.get(key);if(old){this.total-=old.bytes.byteLength;this.entries.delete(key);}}
}
export const imageEtag=(text:string)=>'"'+createHash('sha256').update(text).digest('hex')+'"';
export function matchesEtag(header:string|null,etag:string){return !!header&&header.split(',').some(x=>x.trim().replace(/^W\//,'')===etag||x.trim()==='*');}
export const privateCacheHeaders={'Cache-Control':'private, no-cache, max-age=0, must-revalidate','CDN-Cache-Control':'no-store','Cloudflare-CDN-Cache-Control':'no-store','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
