import 'server-only';
import {readFile} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';

export type PreviewProduct={id:string;name:string;category:string;primaryImage:string;identityReview:boolean;images:{reviewId:string}[]};
type Manifest={previewOnly:boolean;databaseImportAuthorized:boolean;productionCheckoutAllowed:boolean;categories:{name:string}[];products:(PreviewProduct&{basePrice:number;ownerApproved:boolean;previewOnly:boolean;productionCheckoutAllowed:boolean})[];preservedWebps:Record<string,{path:string;sha256:string}>};
// Opt-in is server-only. Never infer permission from NEXT_PUBLIC_* or forwarded headers.
export function localPreviewAllowed(h:Pick<Headers,'get'>){
  if(process.env.EARVINS_MENU_PREVIEW!=='1')return false;
  const host=h.get('host')||'';
  if(!/^(localhost|127\.0\.0\.1):\d{1,5}$/.test(host)||h.get('sec-fetch-site')==='cross-site')return false;
  const origin=h.get('origin');
  return !origin||origin===`http://${host}`;
}
export async function previewManifest():Promise<Manifest>{
  const m:Manifest=JSON.parse(await readFile(resolve('docs/local-test-catalog.json'),'utf8'));
  if(!m.previewOnly||m.databaseImportAuthorized||m.productionCheckoutAllowed||m.products.some(p=>p.basePrice!==1||p.ownerApproved||!p.previewOnly||p.productionCheckoutAllowed))throw Error('Preview manifest is not safe');
  return m;
}
export async function previewImage(id:string){
  if(!/^P\d{3}$/.test(id))return null;
  const m=await previewManifest();
  // Only the reviewed image allowlist is accepted; never accept a path from a URL.
  const entry=m.preservedWebps[id];if(!entry)return null;
  const dir=resolve('generated-assets/menu-review/webp'),path=resolve(entry.path),rel=relative(dir,path);
  if(rel.startsWith('..')||isAbsolute(rel)||!path.endsWith('.webp'))throw Error('Invalid preview image');
  const bytes=await readFile(path);
  if(bytes.length>1024*1024||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('Preview image changed');
  return bytes;
}
