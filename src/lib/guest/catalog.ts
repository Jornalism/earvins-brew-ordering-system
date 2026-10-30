import 'server-only';
import type {NextRequest} from 'next/server';
import {guestConfig,GuestError} from './config';
import {guestTransaction} from './database';
import {metadata,response,failure,jsonBody,uuid} from './security';
import type {GuestConfig} from './config';
import type {Product} from '@/lib/menu';
import {catalogSections} from '@/lib/menu-sections';
import {createSingleFlight} from '@/lib/performance';
import {PrivateImageCache,imageEtag,matchesEtag,privateCacheHeaders} from './private-image-cache';
import {productionRequest} from '@/lib/deployment/request-context';
import type {CatalogSection} from '@/lib/menu-sections';
const state=globalThis as typeof globalThis&{earvinsCatalogFlight?:ReturnType<typeof createSingleFlight<Product[]>>;earvinsImageBytes?:PrivateImageCache};
// Only overlapping reads coalesce. No permission/publication decision survives
// a completed read: archive, role revocation and price changes remain live.
async function readCatalog(c:GuestConfig,signal:AbortSignal){
 if(c.production){const value=await guestTransaction(c,async db=>(await db.query('select private.read_customer_catalog(null,null) as value')).rows[0].value,signal);return value.products.map((p:Product&{sectionId:string;sectionName:string})=>({...p,menuSectionId:p.sectionId,menuSection:p.sectionName})) as Product[];}
 const read=state.earvinsCatalogFlight??=createSingleFlight<Product[]>();
 return read(c.databaseUrl,()=>guestTransaction(c,async db=>(await db.query('select private.local_catalog() as value')).rows[0].value,signal));
}
export async function customerCatalog(request:NextRequest){try{
 const c=guestConfig();if(!c.localTest&&!c.production)throw new GuestError(404,'NOT_FOUND');metadata(request,c,false);
 // Reuse only metadata already returned by the authorized catalog function.
 // Empty-section customer discovery needs a separately approved DB read path.
 let products:Product[],sections:CatalogSection[];
 if(c.production){const value=await guestTransaction(c,async db=>(await db.query('select private.read_customer_catalog(null,null) as value')).rows[0].value,request.signal);
  products=value.products.map((p:Product&{sectionId:string;sectionName:string})=>({...p,menuSectionId:p.sectionId,menuSection:p.sectionName}));sections=value.sections.map((s:{id:string;name:string;sortOrder:number})=>({id:s.id,name:s.name,sort_order:s.sortOrder,is_active:true}));
 }else{products=await readCatalog(c,request.signal);sections=catalogSections(products);}
 const body=JSON.stringify({enabled:true,products,sections}),etag=imageEtag(body);
 const headers={...privateCacheHeaders,ETag:etag};
 if(matchesEtag(request.headers.get('if-none-match'),etag))return new Response(null,{status:304,headers});
 return new Response(body,{headers:{...headers,'Content-Type':'application/json'}});
}catch(e){return failure(e);}}
export async function customerTable(request:NextRequest){try{const c=guestConfig();if(!c.localTest&&!c.production)throw new GuestError(404,'NOT_FOUND');metadata(request,c,true);const b=await jsonBody(request) as Record<string,unknown>;if(!b||Object.keys(b).join()!=='tableQr'||typeof b.tableQr!=='string'||!uuid.test(b.tableQr))throw new GuestError(400,'INVALID_REQUEST');const number=await guestTransaction(c,async db=>{const r=await db.query(c.production?'select table_number as value from private.resolve_table_qr($1::uuid)':'select private.local_resolve_table($1::uuid) as value',[b.tableQr]);if(!r.rows[0]?.value)throw new GuestError(422,'INVALID_TABLE');return r.rows[0].value;},request.signal);return response({number});}catch(e){return failure(e);}}
export async function customerImage(request:Request,id:string){try{
 const c=guestConfig();if((!c.localTest&&!c.production)||!uuid.test(id)||request.headers.get('host')!==c.host||request.headers.get('sec-fetch-site')==='cross-site')return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const origin=request.headers.get('origin');if(origin&&origin!==c.origin)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const products=await readCatalog(c,request.signal);if(!products.some(p=>p.id===id))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const preview=productionRequest(),key=c.production?preview?.config.publishableKey:process.env.EARVINS_LOCAL_ANON_KEY;if(!key)throw Error();
 const cache=state.earvinsImageBytes??=new PrivateImageCache();
 const api=c.production?preview!.config.apiUrl:'http://127.0.0.1:54321';
 const value=await cache.read(c.host+':'+id,etag=>fetch(`${api}/storage/v1/object/authenticated/earvins-product-images/products/${id}/main.webp`,{
  // Never follow redirects with Storage credentials; the byte cache rejects
  // every 3xx except a valid conditional 304 backed by existing cached bytes.
  headers:{apikey:key,...(!c.production?{Authorization:`Bearer ${key}`}:{ }),...(etag?{'If-None-Match':etag}:{})},cache:'no-store',signal:AbortSignal.any([request.signal,AbortSignal.timeout(5000)]),redirect:'manual'}));
 const headers={...privateCacheHeaders,'Content-Type':'image/webp',ETag:value.etag};
 if(matchesEtag(request.headers.get('if-none-match'),value.etag))return new Response(null,{status:304,headers});
 return new Response(Buffer.from(value.bytes),{headers});
}catch{return new Response(null,{status:503,headers:{'Cache-Control':'private, no-store'}});}}
