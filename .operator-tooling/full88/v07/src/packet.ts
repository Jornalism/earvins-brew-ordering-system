import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {CONTRACT} from './readiness.ts';
import {need} from './types.ts';
import type {Binding,Packet,Row} from './types.ts';
export const EXPECTED_V06='fe7709330260db48d4a1d0c3fbb5ef26ac18b8089704310253cedb3ed7bcd04e';
export const hash=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
export const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const SHA=/^[0-9a-f]{64}$/;
export const root=fileURLToPath(new URL('../input-v06/',import.meta.url));
export const TABLES=['categories','menu_sections','products','product_sizes','product_sweetness_options','product_images','product_flavor_options','product_temperature_options','product_selection_rules','product_size_selector_choices'];
export const id=(x:unknown)=>{need(typeof x==='string'&&UUID.test(x),'INVALID_ID');return x;};
export function cents(x:unknown):number {need((typeof x==='number'||typeof x==='string')&&/^\d+(?:\.\d{1,2})?$/.test(String(x)),'INVALID_PRICE');return Math.round(Number(x)*100);}
function freeze(value:unknown){if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}}
function bytes(directory:string,rel:string){const base=path.resolve(directory),f=path.resolve(base,rel);need(f.startsWith(base+path.sep),'INPUT_PATH');let cursor=base;need(!fs.lstatSync(cursor).isSymbolicLink(),'INPUT_REPARSE');for(const part of path.relative(base,f).split(path.sep)){cursor=path.join(cursor,part);need(!fs.lstatSync(cursor).isSymbolicLink(),'INPUT_REPARSE');}return fs.readFileSync(f);}
export function loadPacket(reviewedV07PackageSha256:string,directory=root){
 need(SHA.test(reviewedV07PackageSha256),'INDEPENDENT_V07_PACKAGE_BINDING_REQUIRED');
 const manifestBytes=bytes(directory,'release-manifest.json');need(hash(manifestBytes)===EXPECTED_V06,'V06_MANIFEST_MISMATCH');
 const manifest=JSON.parse(manifestBytes.toString('utf8')) as {entries:{file:string;sha256:string}[]};
 const expected=manifest.entries.find(e=>e.file==='initialization/full88-initialization.REVIEW-ONLY.json');need(expected,'PACKET_PIN_MISSING');
 const data=bytes(directory,'packet.json');need(hash(data)===expected.sha256,'PACKET_HASH_MISMATCH');
 const packet=JSON.parse(data.toString('utf8')) as Packet;
 need(packet.projectRef==='yzcyhxokibfyprpbkrkv'&&packet.origin==='https://earvins-brew.earvinsbrew.workers.dev'&&packet.executionApproved===false&&packet.checkoutEnabled===false,'PACKET_SCOPE');
 const counts:Record<string,number>={categories:5,menu_sections:14,products:88,product_sizes:100,product_sweetness_options:18,product_images:88,product_flavor_options:3,product_temperature_options:2,product_selection_rules:2,product_size_selector_choices:10};
 for(const t of TABLES)need(packet.insertOnlyRows[t]?.length===counts[t],'PACKET_COUNTS');
 need(new Set(packet.insertOnlyRows.products.map(p=>p.id)).size===88&&packet.images.length===88,'PACKET_DUPLICATES');
 const productIds=new Set(packet.insertOnlyRows.products.map(p=>id(p.id)));
 for(const d of packet.ownerDecisions){need(productIds.has(id(d.productId))&&d.priceConfirmed===true&&d.availabilityConfirmed===true,'OWNER_DECISION');const p=packet.insertOnlyRows.products.find(p=>p.id===d.productId);need(p&&cents(p.base_price)===cents(d.basePrice),'OWNER_PRICE');}
 need(packet.ownerDecisions.length===88,'OWNER_COUNT');
 const imageIds=new Set<string>();
 for(const im of packet.images){need(productIds.has(id(im.productId))&&!imageIds.has(im.productId)&&SHA.test(im.sha256),'IMAGE_MAPPING');imageIds.add(im.productId);const b=bytes(directory,'images/'+im.productId+'.webp');need(b.length===im.bytes&&hash(b)===im.sha256,'IMAGE_HASH_MISMATCH');}
 need(packet.tables.length===8&&packet.tables.every((t,n)=>JSON.stringify(t)===JSON.stringify({table_number:n+1,is_active:true})),'DB_GENERATED_TABLES_REQUIRED');
 const imageSetSha256=hash(JSON.stringify(packet.images.map(i=>({id:i.productId,sha256:i.sha256,bytes:i.bytes})).sort((a,b)=>a.id.localeCompare(b.id))));
 const binding:Binding={version:7,projectRef:packet.projectRef,origin:packet.origin,v06ManifestSha256:EXPECTED_V06,packetSha256:hash(data),imageSetSha256,contractSha256:hash(JSON.stringify(CONTRACT)),reviewedV07PackageSha256};
 freeze(packet);Object.freeze(binding);
 return {packet,binding,sourceImage:(productId:string)=>{const im=packet.images.find(i=>i.productId===productId);need(im,'UNKNOWN_IMAGE');const b=bytes(directory,'images/'+id(productId)+'.webp');need(hash(b)===im.sha256&&b.length===im.bytes,'IMAGE_HASH_MISMATCH');return b;}};
}
export function rowKey(table:string,row:Row):string {
 if(table==='product_selection_rules')return id(row.product_id);
 if(table==='product_size_selector_choices')return JSON.stringify([id(row.product_id),id(row.size_option_id),row.kind,row.flavor_option_id??null,row.temperature_option_id??null]);
 return id(row.id);
}
export function sameRow(expected:Row,actual:Row):boolean {return Object.entries(expected).every(([k,v])=>['price','base_price'].includes(k)?cents(v)===cents(actual[k]):JSON.stringify(v)===JSON.stringify(actual[k]));}
