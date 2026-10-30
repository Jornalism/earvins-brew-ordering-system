// Production manifest only; no database or deployment capability.
import{readFile,readdir}from'node:fs/promises';import{createHash}from'node:crypto';import assert from'node:assert/strict';
import{production011Proposal}from'./production-011-proposal.mjs';
export async function productionBaseline(){
 const root=new URL('../',import.meta.url),files=(await readdir(new URL('supabase/migrations/',root))).filter(f=>f.endsWith('.sql')).sort();
 assert.equal(files.length,13,'Migration inventory changed: review required');
 const entries=[];
 for(let i=0;i<files.length;i++){
  const file=files[i];assert.equal(Number(file.match(/(\d{4})00_/)[1]),i+1,'Migration sequence changed');
  let sql=await readFile(new URL('supabase/migrations/'+file,root),'utf8');
  if(i===10){const fixed=await readFile(new URL('deployment/workers/migration-011-production.proposed.sql',root),'utf8');assert.equal(production011Proposal(sql).replaceAll('\r\n','\n').trim(),fixed.replaceAll('\r\n','\n').trim());sql=fixed;}
  entries.push({version:file.split('_')[0],source:i===10?'deployment/workers/migration-011-production.proposed.sql':'supabase/migrations/'+file,sql});
 }
 entries.push({version:'20261021001400',source:'deployment/workers/security-014.proposed.sql',sql:await readFile(new URL('deployment/workers/security-014.proposed.sql',root),'utf8')});
 return entries.map(e=>{
  assert(!/create\s+(?:or\s+replace\s+)?(?:role|function|schema)\s+(?:private\.)?(?:earvins_)?local_/i.test(e.sql),'LOCAL capability in baseline');
  assert(!/local_place_order|local_order_capability|is_local_test|grant[^;]*earvins_local/i.test(e.sql),'LOCAL bypass/grant in baseline');
  return{...e,sha256:createHash('sha256').update(e.sql.replaceAll('\r\n','\n')).digest('hex')};
 });
}
// Only an operator-maintained migration ledger can authorize a real apply.
// Here a disposable in-memory ledger prevents duplicate execution and detects
// changed content for a previously applied version during a rehearsal.
export async function applyRehearsalEntry(entry,ledger,execute){
 if(ledger.has(entry.version)){assert.equal(ledger.get(entry.version),entry.sha256,'Applied migration checksum changed');return false;}
 await execute(entry.sql);ledger.set(entry.version,entry.sha256);return true;
}
