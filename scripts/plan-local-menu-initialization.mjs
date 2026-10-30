// Strictly offline dry-run planner. Deliberately has NO executable write mode.
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { strict as assert } from 'node:assert';
export function tablePlan(count, existing = []) {
  assert(Number.isInteger(count) && count >= 1 && count <= 9999, 'Invalid table count');
  const numbers = existing.map(t => t.table_number); assert(new Set(numbers).size === numbers.length, 'Duplicate existing table numbers');
  return Array.from({ length: count }, (_, i) => {
    const table_number = i + 1, row = existing.find(t => t.table_number === table_number);
    return row ? { table_number, action: 'preserve', existing: row } : { table_number, action: 'insert-after-approval', insertColumns: { table_number, is_active: true }, qr: 'database-default-only' };
  });
}
export function catalogPlan(proposed, existing = []) {
  const ids = new Set(), slugs = new Set();
  for (const p of proposed) { assert(!ids.has(p.id) && !slugs.has(p.slug), 'Duplicate proposed identity'); ids.add(p.id); slugs.add(p.slug); }
  return proposed.map(p => {
    const byId = existing.find(e => e.id === p.id), bySlug = existing.find(e => e.slug === p.slug);
    if ((byId && byId.slug !== p.slug) || (bySlug && bySlug.id !== p.id)) return { slug:p.slug, action:'refuse-identity-conflict' };
    const approved = p.importReady === true && p.name.approved === true && p.category.approved === true && Number.isFinite(p.price.approvedValue) && p.price.approvedValue >= 0;
    if (!approved) return { slug:p.slug, action:'blocked-unapproved-source' };
    const desired = { id:p.id,slug:p.slug,name:p.name.proposed,category_id:p.category.id,base_price:p.price.approvedValue };
    if (byId) return { slug:p.slug,action:Object.keys(desired).every(k=>byId[k]===desired[k])?'no-op':'refuse-existing-value-conflict' };
    return { slug:p.slug,action:'insert-after-approval',desired };
  });
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  if (args.includes('--apply')) { console.error('REFUSED: this preparation tool has no database write mode.'); process.exitCode = 2; }
  else {
    assert(args.length === 0 || (args.length === 2 && args[0] === '--table-count'), 'Only --table-count N is supported');
    const root = resolve(import.meta.dirname, '..');
    const proposal = JSON.parse(await readFile(join(root,'docs/real-menu-catalog-proposal.json'),'utf8'));
    const tableConfig = JSON.parse(await readFile(join(root,'docs/local-test-table-plan.json'),'utf8'));
    console.log(JSON.stringify({ mode:'offline-proposal-only',databaseConnected:false,catalog:catalogPlan(proposal.products),tables:tablePlan(args.length ? Number(args[1]) : tableConfig.tableCount),warning:'No records inserted; all source approvals and future authorized initializer required' },null,2));
  }
}
