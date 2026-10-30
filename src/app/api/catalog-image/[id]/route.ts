import {customerImage} from '@/lib/guest/catalog';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){return customerImage(request,(await params).id);}
