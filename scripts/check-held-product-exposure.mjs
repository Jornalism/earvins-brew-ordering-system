// Read-only LOCAL check. Never print API keys or held product metadata.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {guardLocal,run,ROOT} from './local-guest-db-tools.mjs';
await guardLocal();
const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(raw.slice(raw.indexOf('{')));
assert.equal(status.API_URL,'http://127.0.0.1:54321');
const key=status.ANON_KEY||status.PUBLISHABLE_KEY;
const ids=['be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001','f49106e3-72b7-50bd-b7a0-92d6499a8c45','e887c173-01c8-5d37-8ee8-83770c8fec24'];
const r=await fetch(status.API_URL+'/rest/v1/products?id=in.('+ids.join(',')+')&select=id,name,base_price',{headers:{apikey:key,Authorization:'Bearer '+key}});
assert.equal(r.status,200);const rows=await r.json();
const catalog=await fetch('http://127.0.0.1:3002/api/catalog');assert.equal(catalog.status,200);
const data=await catalog.json();
const result={readOnly:true,localOnly:true,heldRecordsChecked:4,anonymousRestMetadataVisible:rows.length,customerCatalogHeldRecords:data.products.filter(p=>ids.includes(p.id)).length,customerCatalogEntries:data.products.length};
await writeFile(new URL('docs/phase-5p-held-exposure.json',ROOT),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
