import {localPreviewAllowed,previewImage} from '@/lib/local-menu-preview';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request,context:{params:Promise<{image:string}>}){
  if(!localPreviewAllowed(request.headers))return new Response(null,{status:404});
  const {image}=await context.params;
  try{
    const bytes=await previewImage(image);
    if(!bytes)return new Response(null,{status:404});
    return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','X-Robots-Tag':'noindex'}});
  }catch{return new Response('Preview image unavailable',{status:503});}
}
