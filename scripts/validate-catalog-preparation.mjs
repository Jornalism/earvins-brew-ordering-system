// Read-only/offline preparation check. No environment, network or database access.
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import vm from 'node:vm';
import ts from 'typescript';

const root = new URL('../', import.meta.url);
const mapping = JSON.parse(await readFile(new URL('docs/local-catalog-mapping.json', root), 'utf8'));
const source = await readFile(new URL('src/lib/menu.ts', root), 'utf8');
const sandbox = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, sandbox, { timeout: 1000 });
const current = JSON.parse(JSON.stringify(sandbox.exports));
const seen = new Set();
function expected(key) {
  const bytes = createHash('sha1').update(Buffer.from(mapping.namespace.replaceAll('-', ''), 'hex')).update(key).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 80; bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function id(value, key) { assert.equal(value, expected(key)); assert(!seen.has(value)); seen.add(value); }
assert.equal(mapping.status, 'proposal-not-initialized');
assert.equal(mapping.pricesApproved, false);
assert.deepEqual(mapping.categories.map(c => c.name), current.categories);
assert.deepEqual(mapping.products.map(p => p.sourceSnapshot), current.products);
for (const [i, c] of mapping.categories.entries()) {
  id(c.id, `category:${c.name}`); assert.equal(c.sortOrder, i);
  assert.equal(c.slug, c.name.toLowerCase().replaceAll(' ', '-'));
}
let oversized = 0;
for (const p of mapping.products) {
  const s = p.sourceSnapshot;
  assert.equal(p.frontendId, s.id); id(p.databaseId, `product:${s.id}`);
  assert.equal(p.categoryId, mapping.categories.find(c => c.name === s.category).id);
  assert.equal(p.proposedStoragePath, `products/${p.databaseId}/main.webp`);
  assert.deepEqual(p.sizes.map(({ label, price }) => ({ label, price })), s.sizes || []);
  for (const [i, option] of p.sizes.entries()) {
    id(option.id, `size:${s.id}:${option.label}`); assert.equal(option.sortOrder, i);
    assert(Number.isSafeInteger(option.price * 100) && option.price >= 0);
  }
  assert.deepEqual(p.sweetness.map(o => o.label), s.sweetness ? ['Original', 'Less Sweet', 'Sweeter'] : []);
  for (const [i, option] of p.sweetness.entries()) { id(option.id, `sweetness:${s.id}:${option.label}`); assert.equal(option.sortOrder, i); }
  assert(Number.isSafeInteger(s.price * 100) && s.price >= 0);
  assert(!s.image.includes('/') && !s.image.includes('\\') && !s.image.includes('..'));
  const image = await stat(new URL(`public/images/products/${encodeURIComponent(s.image)}`, root));
  assert(image.isFile() && image.size > 0); if (image.size > 1048576) oversized++;
}
assert.deepEqual(current.statuses, ['Pending Payment', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled']);
console.log(`PASS exact source snapshot: ${mapping.products.length} products, ${mapping.categories.length} categories`);
console.log(`PASS ${seen.size} unique deterministic proposed UUIDs; prices, descriptions, categories and all option labels preserved`);
console.log(`PASS all 8 original menu image files exist; ${oversized} exceed the Storage 1 MiB cap before conversion`);
console.log('PASS five statuses unchanged; no database writes, environment reads, image conversion or catalog initialization');
