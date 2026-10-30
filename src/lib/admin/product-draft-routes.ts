import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {response,uuid} from '@/lib/guest/security';
import {GuestError} from '@/lib/guest/config';
import {prepareDraftImage,draftImageHash,DraftImageError} from './product-image';
type Receipt={requestId:string;productId:string;state:'draft';payload:Record<string,unknown>};
function requestId(value:unknown){if(typeof value!=='string'||!uuid.test(value))throw new GuestError(400,'INVALID_REQUEST');return value;}
function rpcError(error:{code?:string}|null){if(!error)return;if(error.code==='42501')throw new GuestError(403,'DRAFT_ACCESS_DENIED');if(['40001','23505','55P03'].includes(error.code||''))throw new GuestError(409,'DRAFT_CONFLICT');if(['22023','22P02','23514','23503'].includes(error.code||''))throw new GuestError(422,'INVALID_DRAFT');throw new GuestError(503,'UNAVAILABLE');}
export async function productDraftRoute(client:SupabaseClient,action:string,write:boolean,body:Record<string,unknown>,search:URLSearchParams){
 if(action==='create-product'){
  if(!write)throw new GuestError(405,'METHOD_NOT_ALLOWED');
  if(Object.keys(body).some(k=>!['requestId','payload'].includes(k)))throw new GuestError(400,'INVALID_DRAFT');
  const result=await client.rpc('create_product_draft',{p_request_id:requestId(body.requestId),p_payload:body.payload});rpcError(result.error);
  return response(result.data);
 }
 if(action==='product-creation'){
  if(write)throw new GuestError(405,'METHOD_NOT_ALLOWED');
  const result=await client.rpc('read_product_creation_request',{p_request_id:requestId(search.get('requestId'))});rpcError(result.error);return response(result.data);
 }
 if(!write)throw new GuestError(405,'METHOD_NOT_ALLOWED');
 if(Object.keys(body).some(k=>!['requestId','bytes'].includes(k)))throw new GuestError(400,'INVALID_DRAFT');
 const lookup=await client.rpc('read_product_creation_request',{p_request_id:requestId(body.requestId)});rpcError(lookup.error);
 const receipt=lookup.data as Receipt;
 const current=await client.from('products').select('id,catalog_publication_state,is_archived').eq('id',receipt.productId).maybeSingle();
 if(current.error||!current.data||current.data.catalog_publication_state!=='draft'||current.data.is_archived)throw new GuestError(409,'DRAFT_CONFLICT');
 if(typeof body.bytes!=='string'||body.bytes.length>1398104||!/^[A-Za-z0-9+/]*={0,2}$/.test(body.bytes))throw new GuestError(422,'WEBP_REQUIRED');
 const input=Buffer.from(body.bytes,'base64');if(input.toString('base64')!==body.bytes)throw new GuestError(422,'WEBP_REQUIRED');
 let image;try{image=await prepareDraftImage(input);}catch(error){throw new GuestError(error instanceof DraftImageError&&error.message==='IMAGE_BUSY'?429:error instanceof DraftImageError&&error.message==='IMAGE_UNAVAILABLE'?503:422,error instanceof DraftImageError?error.message:'INVALID_WEBP');}
 const path=`products/${receipt.productId}/main.webp`,bucket=client.storage.from('earvins-product-images');
 // No upsert, no delegation and no compensating delete: the committed draft owns
 // this exact slot even if Storage or the subsequent network response fails.
 const upload=await bucket.upload(path,image.bytes,{contentType:'image/webp',cacheControl:'0',upsert:false});
 const downloaded=await bucket.download(path);
 if(downloaded.error||!downloaded.data)throw new GuestError(upload.error?409:503,upload.error?'DRAFT_IMAGE_RETRY':'IMAGE_VERIFICATION_FAILED');
 const bytes=new Uint8Array(await downloaded.data.arrayBuffer());
 if(bytes.length>1048576||draftImageHash(bytes)!==image.sha256)throw new GuestError(409,'DRAFT_IMAGE_CONFLICT');
 return response({productId:receipt.productId,state:'draft',imageUploaded:true,originalBytes:image.originalBytes,storedBytes:bytes.length});
}
