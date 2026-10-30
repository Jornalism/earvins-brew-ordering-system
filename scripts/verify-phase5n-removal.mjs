// Read-only LOCAL verification of the one approved disposable section removal.
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,ROOT} from './local-guest-db-tools.mjs';
await guardLocal();
const pointer=JSON.parse(await readFile(new URL('tmp/phase5n-backup-current.json',ROOT),'utf8'));
const before=JSON.parse(await readFile(pointer.backupFolder+'/fingerprints.json','utf8'));
const tables=['public.products','public.product_sizes','public.product_sweetness_options','public.product_images','public.categories','public.orders','public.order_items','public.order_item_customizations','public.order_status_history','public.order_refunds','public.daily_queue_counters','public.cafe_tables','public.user_roles','auth.mfa_factors','local_ordering.products','local_ordering.catalog_import_plans','local_ordering.catalog_import_runs','storage.objects'];
const current=JSON.parse(await adminSql('select jsonb_object_agg(name,value)from('+tables.map(t=>`select '${t}' name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(row_to_json(x)::text,E'\\n' order by row_to_json(x)::text collate "C"),''))) value from ${t} x`).join(' union all ')+')t;'));
for(const table of tables)assert.deepEqual(current[table],before[table],table+' changed');
const state=JSON.parse(await adminSql("select jsonb_build_object('sections',(select count(*)from public.menu_sections),'testSectionRemaining',(select count(*)from public.menu_sections where id='c4bc808e-5a23-4b43-a343-27f3fede05a9'),'auditEvents',(select count(*)from private.menu_section_removal_audit where section_id='c4bc808e-5a23-4b43-a343-27f3fede05a9'),'migrationApplied',exists(select 1 from supabase_migrations.schema_migrations where version='20261020001100'));"));
assert.equal(state.sections,16);assert.equal(state.testSectionRemaining,0);assert.equal(state.auditEvents,1);assert(state.migrationApplied);
const report={success:true,...state,protectedTablesUnchanged:tables.length,products:current['public.products'].count,images:current['public.product_images'].count,originalOrders:current['public.orders'].count,tables:current['public.cafe_tables'].count};
await writeFile(new URL('docs/phase-5n-removal-verification.json',ROOT),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
