// Offline source cropping and exact LOCAL import preparation. No database writes.
import {readFile,writeFile,mkdir}from 'node:fs/promises';
import {resolve,join}from 'node:path';
import {createHash}from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {guardLocal,adminSql,q}from './local-guest-db-tools.mjs';
await guardLocal();const root=resolve(import.meta.dirname,'..'),out=join(root,'generated-assets','phase5k'),sources='C:/Users/nico/Downloads/grab menu all images';await mkdir(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const uuid=s=>{const h=hash(Buffer.from('earvins-phase5k:'+s));return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;};
const names=['Pasta','Cakes','Croissants / Sandwiches','Belgian Waffle','Pastries / Cookies','Egg Creme Series','Seasonal Drinks','Fruit Soda','Ice Blended','Non-Coffee','Iced Coffee','Hot Coffee','Signature Coffee','Meals','Croffles','Nachos'];
const sections=names.map((name,i)=>({id:`eb100010-0000-5000-8000-${String(i+1).padStart(12,'0')}`,name,sort_order:i}));
const reviewed=JSON.parse(await readFile(join(root,'docs','complete-menu-reconciliation.json'),'utf8'));
assert.equal(hash(await readFile(reviewed.source)),reviewed.sourceSha256,'PDF changed; review required');assert.equal(reviewed.products.length,88);
const mapping=reviewed.products.map(p=>({id:p.id,sectionId:sections.find(s=>s.name===({'Croissant / Sandwiches':'Croissants / Sandwiches','Sweet New Additions':'Pastries / Cookies'}[p.group]||p.group)).id,source:'PDF page '+p.page,sourceGroup:p.group}));
const categories=JSON.parse(await adminSql('select jsonb_agg(to_jsonb(c))from public.categories c;'));
// Rectangles are native source coordinates; no upscaling or reconstruction.
const croffles=[['Classic Croffle',80,[20,230,240,175]],['Sugar Croffle',90,[265,225,265,190]],['Nutella Croffle',120,[535,235,245,190]],['Strawberry Croffle',120,[790,225,275,190]],['Matcha Croffle',110,[15,500,270,180]],['Biscoff Croffle',120,[285,510,275,170]],['Chocolate Croffle',110,[550,505,245,180]],['Cookies N Cream Croffle',120,[795,495,285,190]],['Blueberry Croffle',120,[235,765,255,180]],['Pistachio Croffle',120,[630,775,270,180]]];
const meals=[['Hotdog & Egg',99,[117,444,412,335]],['Tocino & Egg',99,[567,444,410,335]],['Longganisa & Egg',99,[989,444,420,335]],['Spam & Egg',119,[115,900,420,330]],['Ham & Egg',99,[564,900,420,330]],['Tapa & Egg',129,[989,900,420,330]],['Daing na Bangus & Egg',129,[115,1330,420,335]],['Thick Bacon & Egg',119,[564,1330,420,335]],['Sisig & Egg',119,[989,1330,420,335]],['Embutido & Egg',99,[322,1760,420,260]],['Chicken Katsu & Egg',129,[817,1760,430,260]]];
const inputs=[...croffles.map(([name,price,crop])=>({name,price,crop,file:'croffle.jpg',section:'Croffles',category:'Pastries'})),...meals.map(([name,price,crop])=>({name,price,crop,file:'Rice Meals.jpg',section:'Meals',category:'Meals'})),{name:'Sausage Meal',price:119,crop:[280,665,1020,800],file:'Sausage Meal.jpg',section:'Meals',category:'Meals'}, {name:"EJ's Inasal Meal",price:129,crop:[220,735,1060,680],file:"Ej's Inasal Meal.jpg",section:'Meals',category:'Meals'}, {name:'Loaded Nachos',price:220,crop:[180,5,825,835],file:'Loaded Nachos.jpg',section:'Nachos',category:'Add-ons'}];
assert.equal(inputs.length,24);const images=[],entries=[];
for(const item of inputs){
 const id=item.name==='Pistachio Croffle'?'707e94a4-a96c-5b0b-912b-c432270243ce':uuid(item.name),source=join(sources,item.file),bytes=await readFile(source),meta=await sharp(bytes).metadata();
 const[left,top,width,height]=item.crop;assert(left>=0&&top>=0&&left+width<=meta.width&&top+height<=meta.height);
 const target=join(out,id+'.webp');
 let photo=await sharp(bytes).extract({left,top,width,height}).ensureAlpha().png().toBuffer();
 // Remove source-sheet annotation pixels with transparent cutouts, never fill
 // or reconstruct food hidden by a promotional graphic.
 let svg='';
 if(item.file==='croffle.jpg'){
  const badges=[[211,258,30],[505,262,32],[736,268,36],[989,260,32],[253,538,32],[516,545,35],[740,545,36],[1032,547,36],[439,805,32],[834,803,32]];
  const[cx,cy,r]=badges[croffles.findIndex(c=>c[0]===item.name)];
  svg=`<svg width="${width}" height="${height}"><mask id="m"><rect width="100%" height="100%" fill="white"/><circle cx="${cx-left}" cy="${cy-top}" r="${r}" fill="black"/>${item.name==='Cookies N Cream Croffle'?'<rect width="100%" height="24" fill="black"/>':''}</mask><rect width="100%" height="100%" fill="white" mask="url(#m)"/></svg>`;
 }else if(item.file==='Rice Meals.jpg'){
  svg=`<svg width="${width}" height="${height}"><ellipse cx="${width/2}" cy="${height*.42}" rx="${width*.48}" ry="${height*.47}" fill="white"/></svg>`;
 }else if(item.file==='Sausage Meal.jpg'||item.file==="Ej's Inasal Meal.jpg"){
  const[cx,cy,r]=item.file==='Sausage Meal.jpg'?[270,1320,215]:[1240,820,155];
  svg=`<svg width="${width}" height="${height}"><mask id="m"><rect width="100%" height="100%" fill="white"/><circle cx="${cx-left}" cy="${cy-top}" r="${r}" fill="black"/></mask><rect width="100%" height="100%" fill="white" mask="url(#m)"/></svg>`;
 }
 if(svg)photo=await sharp(photo).composite([{input:Buffer.from(svg),blend:'dest-in'}]).png().toBuffer();
 if(item.file==='croffle.jpg'){
  // The menu sheet uses a flat backdrop. Reuse its actual corner colour only
  // for removed graphic pixels; no photographic texture is synthesized.
  const rgb=await sharp(bytes).extract({left:0,top:0,width:1,height:1}).removeAlpha().raw().toBuffer();
  photo=await sharp(photo).composite([{input:Buffer.from(`<svg width="${width}" height="${height}"><rect x="${width-48}" width="48" height="46" fill="white"/></svg>`),blend:'dest-out'}]).flatten({background:{r:rgb[0],g:rgb[1],b:rgb[2]}}).png().toBuffer();
 }
 const side=Math.min(640,Math.max(width,height));
 const cropBytes=await sharp(photo).resize({width:side,height:side,fit:'contain',withoutEnlargement:true,background:'#fff'}).webp({quality:94,effort:6}).toBuffer();assert(cropBytes.length<=1048576);await writeFile(target,cropBytes);
 images.push({id,name:item.name,source,sourceSha256:hash(bytes),path:target,sha256:hash(cropBytes),bytes:cropBytes.length,crop:{left,top,width,height},review:'pending visual crop review'});
 const sectionId=sections.find(s=>s.name===item.section).id;mapping.push({id,sectionId,source:item.file});
 const before=item.name==='Pistachio Croffle'?JSON.parse(await adminSql(`select private.local_import_state(array[${q(id)}::uuid],false)->0;`)):null;
 if(before){assert.equal(before.details.name,'Pistachio Croffle');assert(before.details.is_archived&&!before.details.is_available);assert.equal(await adminSql(`select price_is_approved from public.products where id=${q(id)};`),'f');}
 const categoryId=categories.find(c=>c.name===item.category).id;
 const targetRecord={id,slug:before?.slug||'menu-'+item.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,''),details:{name:before?.details.name||item.name,description:before?.details.description||'',category_id:categoryId,base_price:item.price,is_available:false,is_archived:false},sizes:before?.sizes||[],sweetness:before?.sweetness||[],image:{storage_path:`products/${id}/main.webp`,alt_text:item.name}};
 entries.push({action:before?'update':'create',...(before?{before,expected_updated_at:await adminSql(`select updated_at from public.products where id=${q(id)};`)}:{}),target:targetRecord});
 assert.equal(hash(await readFile(source)),hash(bytes));
}
const sqlPlan={version:1,entries};
const sha256=await adminSql(`select encode(extensions.digest(${q(JSON.stringify(sqlPlan))}::jsonb::text,'sha256'),'hex');`);
const result={sections,mapping,sqlPlan,sha256,images,newProducts:23,restoredProducts:1,productionApproval:false};
await writeFile(join(root,'docs','phase-5k-plan.json'),JSON.stringify(result,null,2)+'\n');
// Before/after contact sheets keep originals and crops side by side.
for(let page=0;page<3;page++){
 const group=images.slice(page*8,page*8+8),tiles=[];
 for(let i=0;i<group.length;i++){const x=(i%2)*700,y=Math.floor(i/2)*280,p=group[i];tiles.push({input:await sharp(p.source).resize(325,230,{fit:'contain',background:'white'}).png().toBuffer(),left:x,top:y});tiles.push({input:await sharp(p.path).resize(325,230,{fit:'contain',background:'white'}).png().toBuffer(),left:x+340,top:y});const text=p.name.replaceAll('&','&amp;');tiles.push({input:Buffer.from(`<svg width="690" height="40"><rect width="690" height="40" fill="white"/><text x="5" y="25" font-family="Arial" font-size="18">${text} — Source / Crop</text></svg>`),left:x,top:y+235});}
 await sharp({create:{width:1400,height:1120,channels:3,background:'white'}}).composite(tiles).png().toFile(join(out,`before-after-${page+1}.png`));
}
console.log(JSON.stringify({prepared:true,sections:sections.length,mappings:mapping.length,newProducts:23,restore:1,images:24,sourceHashesPreserved:true,staged:false}));
