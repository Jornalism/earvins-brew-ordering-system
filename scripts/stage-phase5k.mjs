import {readFile,writeFile}from 'node:fs/promises';
import {createHash}from 'node:crypto';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,q}from './local-guest-db-tools.mjs';
await guardLocal();const root=new URL('../',import.meta.url),p=JSON.parse(await readFile(new URL('docs/phase-5k-plan.json',root),'utf8'));
assert.equal(p.sqlPlan.entries.length,24);assert.equal(p.sqlPlan.entries.filter(e=>e.action==='create').length,23);assert.equal(p.mapping.length,112);
for(const i of p.images)assert.equal(createHash('sha256').update(await readFile(i.path)).digest('hex'),i.sha256);
assert.equal(await adminSql(`select encode(extensions.digest(${q(JSON.stringify(p.sqlPlan))}::jsonb::text,'sha256'),'hex');`),p.sha256);
// Same operator-only immutable plan staging used by Phase 5J, no new grants.
await adminSql(`insert into local_ordering.catalog_import_plans(sha256,plan)values(${q(p.sha256)},${q(JSON.stringify(p.sqlPlan))}::jsonb)on conflict do nothing;`);
assert.deepEqual(JSON.parse(await adminSql(`select plan from local_ordering.catalog_import_plans where sha256=${q(p.sha256)};`)),p.sqlPlan);
const developer=await adminSql("select user_id from public.user_roles where role='developer'and is_active limit 1;");assert(/^[a-f0-9-]{36}$/.test(developer));
const before=await adminSql("select md5(string_agg(to_jsonb(p)::text,''order by id))from public.products p;");
const result=JSON.parse(await adminSql(`begin;set local statement_timeout='20s';select set_config('request.jwt.claims',${q(JSON.stringify({sub:developer,role:'authenticated',aal:'aal2'}))},true);set local role authenticated;select public.apply_local_catalog_import(${q(p.sha256)});select public.apply_local_catalog_import(${q(p.sha256)});reset role;select jsonb_build_object('products',(select count(*)from public.products),'archives',(select count(*)from public.products where is_archived),'newUnavailable',(select count(*)from public.products where id in(${p.sqlPlan.entries.map(e=>q(e.target.id)+'::uuid').join(',')})and not is_available and not price_is_approved),'registered',(select count(*)from local_ordering.products a join public.products p on p.id=a.product_id where not p.is_archived));rollback;`).then(s=>s.split(/\r?\n/).findLast(l=>l.startsWith('{'))));
assert.equal(result.products,143);assert.equal(result.archives,27);assert.equal(result.newUnavailable,24);assert.equal(result.registered,112);
assert.equal(await adminSql("select md5(string_agg(to_jsonb(p)::text,''order by id))from public.products p;"),before);
await writeFile(new URL('docs/phase-5k-import-rehearsal.json',root),JSON.stringify({success:true,sha256:p.sha256,rollbackPreserved:true,observed:result},null,2)+'\n');
console.log(JSON.stringify({staged:true,rehearsalPassed:true,rollbackPreserved:true,...result}));
