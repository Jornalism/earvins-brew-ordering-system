import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {adminSql,guardLocal,ROOT} from './local-guest-db-tools.mjs';
await guardLocal();
const facts=JSON.parse(await adminSql(`select jsonb_build_object(
 'qaArchived',(select bool_and(is_archived and not is_available and not price_is_approved)from public.products where catalog_publication_state='draft'),
 'archives',(select count(*)from public.products where is_archived),
 'migrations',(select count(*)from supabase_migrations.schema_migrations));`));
assert.equal(facts.qaArchived,true);assert.equal(facts.archives,28);assert.equal(facts.migrations,12);
const response=await fetch('http://127.0.0.1:3002/api/catalog');assert.equal(response.status,200);
const catalog=await response.json();assert.equal(catalog.products.length,112);
facts.catalogEntries=catalog.products.length;
await writeFile(new URL('docs/phase-5p-final-state.json',ROOT),JSON.stringify(facts,null,2)+'\n');
console.log(JSON.stringify(facts));
