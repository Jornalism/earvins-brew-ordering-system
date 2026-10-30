import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {GuestError} from '@/lib/guest/config';
import {uuid} from '@/lib/guest/security';
import {prepareDraftImage} from './product-image';

/** Called only after the shared live-role, AAL2, Origin and private-gate checks.
 * The RPC independently repeats authorization, version, price and image checks. */
export async function publishExistingDraft(client:SupabaseClient,role:string,body:Record<string,unknown>){
 if(role!=='developer')throw new GuestError(403,'DEVELOPER_REQUIRED');
 if(Object.keys(body).some(k=>!['id','expectedUpdatedAt','expectedPriceRevision','reason','confirmPublication'].includes(k))||
  typeof body.id!=='string'||!uuid.test(body.id)||typeof body.expectedUpdatedAt!=='string'||
  body.expectedUpdatedAt.length>50||!/^\d{4}-\d\d-\d\dT/.test(body.expectedUpdatedAt)||!Number.isFinite(Date.parse(body.expectedUpdatedAt))||
  !Number.isSafeInteger(body.expectedPriceRevision)||Number(body.expectedPriceRevision)<0||
  typeof body.reason!=='string'||body.reason.trim().length<10||body.reason.length>500||body.confirmPublication!==true)
  throw new GuestError(422,'INVALID_PUBLICATION');
 // Validate the actual private bytes, not a client assertion or metadata row.
 // Download uses the staff JWT/RLS; it neither replaces nor uploads the image.
 const productId=body.id.toLowerCase(),path=`products/${productId}/main.webp`;
 const image=await client.storage.from('earvins-product-images').download(path);
 if(image.error||!image.data||image.data.size<12||image.data.size>1048576||image.data.type!=='image/webp')
  throw new GuestError(422,'VALID_PRODUCT_IMAGE_REQUIRED');
 try{await prepareDraftImage(Buffer.from(await image.data.arrayBuffer()));}
 catch(error){if(error instanceof Error&&error.message==='IMAGE_BUSY')throw new GuestError(429,'PUBLICATION_UNAVAILABLE');if(error instanceof Error&&error.message==='IMAGE_UNAVAILABLE')throw new GuestError(503,'PUBLICATION_UNAVAILABLE');throw new GuestError(422,'VALID_PRODUCT_IMAGE_REQUIRED');}
 const {data,error}=await client.rpc('publish_product',{p_product_id:productId,p_expected_updated_at:body.expectedUpdatedAt,
  p_expected_price_revision:body.expectedPriceRevision,p_reason:body.reason.trim()});
 if(error){
  if(error.code==='42501')throw new GuestError(403,'PUBLICATION_DENIED');
  if(['40001','23505','55P03'].includes(error.code||''))throw new GuestError(409,'RELOAD_PRODUCT');
  if(['22023','23503','23514'].includes(error.code||''))throw new GuestError(422,'PUBLICATION_REQUIREMENTS_NOT_MET');
  if(['42883','PGRST202'].includes(error.code||''))throw new GuestError(409,'PUBLICATION_NOT_INSTALLED');
  throw new GuestError(503,'PUBLICATION_UNAVAILABLE');
 }
 if(!data||data.id!==productId||data.published!==true)throw new GuestError(503,'PUBLICATION_UNAVAILABLE');
 return data;
}
