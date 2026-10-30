import menu from '@/data/local-full-menu.json';
import {localFullMenuAllowed} from '@/lib/local-full-menu-policy';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
 if(!localFullMenuAllowed(request,process.env))return Response.json({error:'LOCAL_PRESENTATION_UNAVAILABLE'},{status:404,headers});
 return Response.json(menu,{headers});
}
