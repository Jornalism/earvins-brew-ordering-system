import 'server-only';
import sharp from 'sharp';
import {DraftImageError,draftImageHash,inspectWebP} from './product-image-contract';
export {DraftImageError,draftImageHash} from './product-image-contract';
// Native image processing is LOCAL Node-only, not a Workers deployment adapter.
let active=0;
export async function prepareDraftImage(bytes:Buffer){
 inspectWebP(bytes);
 if(bytes.length<12||bytes.length>1048576||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw new DraftImageError('WEBP_REQUIRED');
 if(active>=2)throw new DraftImageError('IMAGE_BUSY');active++;
 try{
  const image=sharp(bytes,{limitInputPixels:16000000,failOn:'warning'}).timeout({seconds:5});
  const metadata=await image.metadata();
  if(metadata.format!=='webp'||(metadata.pages??1)!==1||!metadata.width||!metadata.height)throw new DraftImageError('WEBP_REQUIRED');
  // Decode/encode validates actual pixels, strips metadata and keeps real content.
  const optimized=await image.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:88,effort:4}).toBuffer();
  if(!optimized.length||optimized.length>1048576)throw new DraftImageError('IMAGE_TOO_LARGE');
  return {bytes:optimized,sha256:draftImageHash(optimized),originalBytes:bytes.length};
 }catch(error){if(error instanceof DraftImageError)throw error;throw new DraftImageError('INVALID_WEBP');}finally{active--;}
}
