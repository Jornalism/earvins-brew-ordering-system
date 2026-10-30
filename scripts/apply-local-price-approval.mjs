// Explicit LOCAL-only operator command. Never links/pushes/resets a project.
import {readdir} from 'node:fs/promises';
import {ROOT,guardLocal,run,adminSql,assert} from './local-guest-db-tools.mjs';
await guardLocal();
const files=(await readdir(new URL('supabase/migrations/',ROOT))).filter(f=>f.endsWith('.sql')).sort();
assert(files.length===6&&files.at(-1)==='20261016000600_product_price_approval.sql','Unexpected migration set');
await run(process.execPath,['node_modules/supabase/dist/supabase.js','migration','up','--local']);
assert(await adminSql("select count(*) from supabase_migrations.schema_migrations where version='20261016000600';")==='1','Migration not recorded');
console.log('PASS migration 006 applied/recorded on LOCAL Supabase only; no reset or hosted connection');
