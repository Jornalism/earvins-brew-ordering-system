import assert from 'node:assert/strict';
export function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value;}
export const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const match=(row,expected)=>Object.entries(expected).every(([k,v])=>same(row[k],v));
export function assertCatalogConflicts(existing,categories,products){
  for(const row of categories){const found=existing.categories.filter(p=>p.id===row.id||p.slug===row.slug||p.name===row.name);assert(!found.length||(found.length===1&&match(found[0],row)),'Conflicting existing category; nothing overwritten');}
  for(const row of products){const found=existing.products.filter(p=>p.id===row.id||p.slug===row.slug);assert(!found.length||(found.length===1&&!found[0].price_is_approved&&found[0].price_revision===0&&match(found[0],row)),'Conflicting/approved existing product; nothing overwritten');}
}
