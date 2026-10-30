// Shared validation, with no native addon or platform binding dependency.
import{createHash}from'node:crypto';
export const IMAGE_PRESET='webp-fit-1600-q88-v1';
export const MAX_IMAGE_BYTES=1048576;
export class DraftImageError extends Error{}
export const draftImageHash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
export type PreparedImage={bytes:Buffer;sha256:string;originalBytes:number};
export interface ImagesBinding{
 info(stream:ReadableStream<Uint8Array>):Promise<{format?:string;width?:number;height?:number;fileSize?:number}>;
 input(stream:ReadableStream<Uint8Array>):{transform(options:{width:number;height:number}):{output(options:{format:'image/webp';quality:number;anim:boolean}):Promise<{response():Response|Promise<Response>}>}};
}
export function inspectWebP(bytes:Buffer){
 if(bytes.length<20||bytes.length>MAX_IMAGE_BYTES||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)throw new DraftImageError('WEBP_REQUIRED');
 let offset=12,width=0,height=0,canvasWidth=0,canvasHeight=0,frames=0,chunks=0;
 while(offset<bytes.length){
  if(offset+8>bytes.length||++chunks>256)throw new DraftImageError('INVALID_WEBP');
  const kind=bytes.toString('ascii',offset,offset+4),size=bytes.readUInt32LE(offset+4),start=offset+8,end=start+size;
  if(end+(size%2)>bytes.length)throw new DraftImageError('INVALID_WEBP');
  if(kind==='ANIM'||kind==='ANMF')throw new DraftImageError('ANIMATION_NOT_ALLOWED');
  if(kind==='VP8X'){if(size!==10||(bytes[start]&2)!==0)throw new DraftImageError('ANIMATION_NOT_ALLOWED');canvasWidth=bytes.readUIntLE(start+4,3)+1;canvasHeight=bytes.readUIntLE(start+7,3)+1;}
  if(kind==='VP8 '){if(size<10||bytes[start+3]!==0x9d||bytes[start+4]!==1||bytes[start+5]!==0x2a)throw new DraftImageError('INVALID_WEBP');width=bytes.readUInt16LE(start+6)&16383;height=bytes.readUInt16LE(start+8)&16383;frames++;}
  if(kind==='VP8L'){if(size<5||bytes[start]!==0x2f)throw new DraftImageError('INVALID_WEBP');width=1+(bytes[start+1]|((bytes[start+2]&63)<<8));height=1+((bytes[start+2]>>6)|(bytes[start+3]<<2)|((bytes[start+4]&15)<<10));frames++;}
  offset=end+(size%2);
 }
 if(offset!==bytes.length||frames!==1||!width||!height||width*height>16000000||(canvasWidth&&(canvasWidth!==width||canvasHeight!==height)))throw new DraftImageError('INVALID_WEBP');
 return{width,height};
}
