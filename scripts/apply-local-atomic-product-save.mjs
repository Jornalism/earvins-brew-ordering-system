// Explicit approval: migration 008 only, LOCAL loopback Docker environment only.
import {readdir,readFile} from 'node:fs/promises';
import {ROOT,guardLocal,run,adminSql,assert} from './local-guest-db-tools.mjs';
await guardLocal();
const files=(await readdir(new URL('supabase/migrations/',ROOT))).filter(f=>f.endsWith('.sql')).sort();
assert(files.length===8&&files.at(-1)==='20261017000800_atomic_product_save.sql','Unexpected migration set');
assert(await adminSql("select count(*)from supabase_migrations.schema_migrations where version='20261016000700';")==='1','007 required');
const statusText=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);assert(JSON.parse(statusText.slice(statusText.indexOf('{'))).API_URL==='http://127.0.0.1:54321','Nonlocal API');
await run(process.execPath,['node_modules/supabase/dist/supabase.js','migration','up','--local']);
assert(await adminSql("select count(*)from supabase_migrations.schema_migrations where version='20261017000800';")==='1','008 not recorded');
await adminSql(await readFile(new URL('supabase/tests/atomic_product_save.sql',ROOT),'utf8'));
console.log('PASS 008 applied LOCAL only; rollback-only atomic save, stale/conflicting writes, full-set confirmation, MFA, revocation and role tests passed');
