import type {NextRequest} from 'next/server';
import {orderEvents} from '@/lib/guest/checkout';
import {methodNotAllowed} from '@/lib/guest/security';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:NextRequest,context:{params:Promise<{id:string}>}){return orderEvents(request,(await context.params).id);}
export const POST=methodNotAllowed;
export const PUT=methodNotAllowed;
export const PATCH=methodNotAllowed;
export const DELETE=methodNotAllowed;
export const OPTIONS=methodNotAllowed;

export const HEAD=methodNotAllowed;
