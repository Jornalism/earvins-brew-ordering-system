// Offline only: reads originals, writes ONLY separate generated-assets/menu-review.
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
const root = resolve(import.meta.dirname, '..');
const out = join(root, 'generated-assets', 'menu-review');
const roots = [join(root, 'references'), 'C:\\Users\\nico\\Downloads\\grab menu all images', join(root, 'public', 'images', 'products')];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const sources = [];
async function walk(dir) {
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a,b)=>a.name.localeCompare(b.name))) {
    const path=join(dir,entry.name); if(entry.isSymbolicLink())continue;
    if(entry.isDirectory())await walk(path);
    else if(entry.isFile()) { const bytes=await readFile(path); const record={path,filename:entry.name,bytes:bytes.length,sha256:digest(bytes)};
      if(/\.(png|jpe?g|webp)$/i.test(path)){const meta=await sharp(bytes).metadata();record.width=meta.width;record.height=meta.height;record.pixelHash=digest(await sharp(bytes).rotate().ensureAlpha().raw().toBuffer());}
      sources.push(record);
    }
  }
}
for(const dir of roots)await walk(dir);
await mkdir(out,{recursive:true});
const images=sources.filter(s=>s.pixelHash && /product-images|grab menu images/i.test(s.path));
const representatives=[...new Map(images.map(s=>[s.pixelHash,s])).values()].map((s,i)=>({...s,reviewId:`P${String(i+1).padStart(3,'0')}`}));
// Prefer the project reference pathname when the same pixels occur in Downloads.
for(const s of representatives){const project=images.find(x=>x.pixelHash===s.pixelHash&&x.path.startsWith(join(root,'references')));if(project)Object.assign(s,project);}
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
for(let page=0;page<Math.ceil(representatives.length/20);page++){
  const group=representatives.slice(page*20,page*20+20), composites=[];
  for(let i=0;i<group.length;i++){
    const s=group[i],x=(i%4)*360,y=Math.floor(i/4)*320;
    const tile=await sharp(s.path).rotate().resize(340,250,{fit:'contain',background:'white'}).png().toBuffer();
    composites.push({input:tile,left:x+10,top:y});
    const lines=[`${s.reviewId} ${s.filename.slice(0,38)}`,s.filename.slice(38,78)].filter(Boolean);
    composites.push({input:Buffer.from(`<svg width="360" height="65"><rect width="360" height="65" fill="white"/>${lines.map((l,j)=>`<text x="8" y="${22+j*22}" font-family="Arial" font-size="15">${xml(l)}</text>`).join('')}</svg>`),left:x,top:y+250});
  }
  await sharp({create:{width:1440,height:Math.ceil(group.length/4)*320,channels:3,background:'white'}}).composite(composites).png().toFile(join(out,`contact-${page+1}.png`));
}
const conversions=[];await mkdir(join(out,'webp'),{recursive:true});
for(const s of representatives){
  // No downscaling or cropping: quality 90 WebP derivative, same oriented dimensions.
  const target=join(out,'webp',`${s.reviewId}-${s.sha256.slice(0,12)}.webp`);
  const result=await sharp(s.path).rotate().webp({quality:90,effort:6}).toBuffer();
  const meta=await sharp(result).metadata();
  if(result.length>1048576)throw Error('Derivative exceeds size limit; manual review needed');
  await writeFile(target,result);conversions.push({reviewId:s.reviewId,sourcePath:s.path,sourceSha256:s.sha256,target,bytes:result.length,width:meta.width,height:meta.height,format:meta.format,quality:90,visualApproval:'pending'});
}
const groupBy=key=>[...Map.groupBy(sources,s=>s[key]).values()].filter(g=>g[0][key]&&g.length>1).map(g=>g.map(s=>s.path));
await writeFile(join(out,'source-inventory.json'),JSON.stringify({roots,sources,exactDuplicateGroups:groupBy('sha256'),pixelDuplicateGroups:groupBy('pixelHash'),representatives,conversions},null,2)+'\n');
// Ensure reference bytes are unchanged after all processing.
for(const s of sources)if(digest(await readFile(s.path))!==s.sha256)throw Error('Source changed during preparation');
console.log(JSON.stringify({files:sources.length,productImageCopies:images.length,uniquePixelImages:representatives.length,contactSheets:Math.ceil(representatives.length/20),webpCopies:conversions.length,maxWebpBytes:Math.max(...conversions.map(c=>c.bytes)),allOriginalHashesUnchanged:true}));
