import {NextRequest} from 'next/server';
import {adminRoute} from '@/lib/admin/server';
export const runtime='nodejs';
type Context={params:Promise<{path:string[]}>};
export async function GET(r:NextRequest,c:Context){return adminRoute(r,(await c.params).path);}
export async function POST(r:NextRequest,c:Context){return adminRoute(r,(await c.params).path);}
