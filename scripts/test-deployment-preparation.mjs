// Offline only: no env loading, network, subprocesses, database or writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
const root=new URL('../',import.meta.url),read=path=>readFile(new URL(path,root),'utf8');
const settings=JSON.parse(await read('docs/deployment/private-workers-settings.example.json'));
test('inert configuration is closed, not an active deployment',()=>{
 for(const key of ['deploymentAllowed','publicOrderingEnabled','privateTestOrderingEnabled','hyperdriveEnabled','databaseResultCachingEnabled'])assert.equal(settings[key],false);
 assert.match(settings.canonicalOrigin,/YOUR_WORKER/);
});
test('LOCAL capabilities, credentials and review routes are excluded',()=>{
 for(const key of ['EARVINS_LOCAL_ORDERING','EARVINS_GUEST_LOCAL_BACKEND','EARVINS_LOCAL_ANON_KEY'])assert.ok(settings.denyLocalFlags.includes(key));
 for(const path of ['.env*','supabase/local-only/'])assert.ok(settings.excludeFromPublishedArtifacts.includes(path));
 assert.ok(settings.removeProductionRoutes.includes('/local-menu-preview'));
});
test('eight migration inputs contain no LOGIN/password provisioning or LOCAL functions',async()=>{
 const files=(await readdir(new URL('supabase/migrations/',root))).filter(x=>x.endsWith('.sql')).sort();
 assert.equal(files.length,8);assert.match(files[0],/000100_schema/);assert.match(files.at(-1),/000800_atomic_product_save/);
 for(const file of files){const sql=(await read('supabase/migrations/'+file)).replace(/--[^\n]*/g,'');
  assert.match(sql,/begin;/i);assert.match(sql,/commit;/i);
  assert.doesNotMatch(sql,/\bpassword\s+'|\bcreate\s+role\s+\w+\s+login\b/i);
  assert.doesNotMatch(sql,/create\s+(?:or\s+replace\s+)?function\s+private\.local_/i);
 }
});
test('hosted inventory is read-only, not a migration',async()=>{
 const sql=(await read('supabase/checks/hosted_readiness_inventory.sql')).replace(/--[^\n]*/g,'');
 assert.match(sql,/begin transaction read only;/i);assert.match(sql,/rollback;/i);
 assert.doesNotMatch(sql,/\b(create|alter|drop|insert|update|delete|truncate|grant|revoke|copy)\s/i);
 for(const value of ['deleted_at','banned_until','storage.allow_any_operation','forbidden_local_schema'])assert.ok(sql.includes(value));
});
test('approval and live revocation predicates remain intact',async()=>{
 assert.match(await read('supabase/migrations/20261016000600_product_price_approval.sql'),/p\.price_is_approved and not p\.price_is_test_placeholder/);
 const staff=await read('supabase/migrations/20261016000700_staff_account_state.sql');
 for(const value of ["'aal2'",'r.is_active','u.deleted_at is null','u.banned_until'])assert.ok(staff.includes(value));
});
test('live tables use database-created QR identifiers, not caller-selected tokens',async()=>{
 const api=await read('src/lib/admin/server.ts'),schema=await read('supabase/migrations/20261015000100_schema.sql'),ui=await read('src/components/admin/live-admin.tsx');
 assert.ok(api.includes('insert({table_number:b.number})'));assert.ok(api.includes("client.rpc('rotate_table_qr'"));
 assert.match(schema,/qr_identifier uuid not null unique default gen_random_uuid\(\)/);
 assert.ok(ui.includes('/menu?qr=${t.qr_identifier}'));assert.ok(ui.includes('function LiveTables()'));
});
