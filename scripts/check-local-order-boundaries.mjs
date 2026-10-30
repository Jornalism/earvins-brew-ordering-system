// Read-only artifact audit. Never prints credentials, matches or environment values.
import {readFile,readdir} from 'node:fs/promises';
import {ROOT,assert} from './local-guest-db-tools.mjs';
import {localOrderConfig} from './local-customer-tools.mjs';
const url=new URL(await localOrderConfig()),secret=decodeURIComponent(url.password);
let files=0;async function scan(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=new URL(e.name+(e.isDirectory()?'/':''),dir);if(e.isDirectory())await scan(p);else if(/\.(js|json|html|rsc|txt)$/.test(e.name)){const content=await readFile(p,'utf8');assert(!content.includes(secret),'Local DB secret found in artifact');if(p.pathname.includes('/static/'))assert(!/EARVINS_GUEST_DATABASE_URL|EARVINS_LOCAL_ANON_KEY/.test(content),'Server configuration code entered browser bundle');if(e.name.endsWith('.nft.json'))assert(!/\.env\.local-orders\.local|supabase[\\/]+local-only/.test(content),'Local provisioning entered deployment file trace');files++;}}}
await scan(new URL('.next/',ROOT));assert(files>100,'Build not found');
for(const f of await readdir(new URL('supabase/migrations/',ROOT))){const sql=await readFile(new URL('supabase/migrations/'+f,ROOT),'utf8');assert(!/earvins_local_order_login|earvins_local_order_server|private\.local_place_order|is_local_test/.test(sql),'Test capability entered production migrations');}
console.log('PASS local credential absent from built artifacts, server configuration absent from browser chunks, local provisioning absent from file traces and production migrations');
