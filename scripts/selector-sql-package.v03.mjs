// Pure package admission only: no network, database, process, env or credential IO.
import fs from'node:fs';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import{SELECTOR_SQL_PINS_V03}from'./selector-sql-pins.v03.mjs';
const paths={proposal:'supabase/proposals/product-selectors.v03.proposed.sql',foundation:'supabase/local-only/customer-ordering.sql',catalog:'supabase/local-only/product-selectors.v03.sql'};
export function readSelectorSqlPackage(){
 const result={};for(const key of Object.keys(paths)){
  const pin=SELECTOR_SQL_PINS_V03[key];assert.equal(pin.file,paths[key],'SELECTOR_SQL_PATH_MISMATCH');
  let bytes;try{bytes=fs.readFileSync(new URL('../'+paths[key],import.meta.url));}catch{throw Error('SELECTOR_SQL_MISSING_OR_CHANGED');}
  assert.equal(createHash('sha256').update(bytes).digest('hex'),pin.sha256,'SELECTOR_SQL_MISSING_OR_CHANGED');result[key]=bytes.toString('utf8');
 }
 return Object.freeze(result);
}
