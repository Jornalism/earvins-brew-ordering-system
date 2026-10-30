// Pure preparation helpers. Never connects or changes server settings.
import assert from'node:assert/strict';import{createHash}from'node:crypto';
// Mask quoted strings/identifiers, dollar bodies and nested comments, retaining
// top-level SQL punctuation. Conservative admission, not a general SQL parser.
export function topLevelSql(sql){
 let out='',i=0;
 while(i<sql.length){
  const start=i,c=sql[i];
  if(sql.startsWith('--',i)){i=sql.indexOf('\n',i);if(i<0)i=sql.length;}
  else if(sql.startsWith('/*',i)){let depth=1;i+=2;while(i<sql.length&&depth){if(sql.startsWith('/*',i)){depth++;i+=2;}else if(sql.startsWith('*/',i)){depth--;i+=2;}else i++;}assert.equal(depth,0,'Unclosed SQL comment');}
  else if(c==="'"||c==='"'){const escaped=c==="'"&&/[eE]/.test(sql[i-1]||'')&&!/[a-z0-9_]/i.test(sql[i-2]||'');i++;let closed=false;while(i<sql.length){if(escaped&&sql[i]==='\\'){i+=2;continue;}if(sql[i]===c){if(sql[i+1]===c){i+=2;continue;}i++;closed=true;break;}i++;}assert(closed,'Unclosed SQL quote');}
  else if(c==='$'&&/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.test(sql.slice(i))){const tag=sql.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/)[0];i=sql.indexOf(tag,i+tag.length);assert(i>=0,'Unclosed dollar body');i+=tag.length;}
  else{out+=c;i++;continue;}
  out+=' '.repeat(i-start);
 }
 return out;
}
export function transactionalBody(entry){
 const canonical=entry.sql.replaceAll('\r\n','\n');assert.equal(createHash('sha256').update(canonical).digest('hex'),entry.sha256,'Migration checksum changed');
 const source=canonical.trimEnd(),mask=topLevelSql(source),first=mask.match(/^\s*begin\s*;/i),last=mask.match(/\bcommit\s*;\s*$/i);
 assert(first&&last,'Expected outer BEGIN/COMMIT only');const body=source.slice(first[0].length,last.index),top=topLevelSql(body);
 assert(!top.includes('\\'),'psql meta-command forbidden');
 for(const stmt of top.split(';')){
  const s=stmt.trim();assert(!/^(?:begin|start\s+transaction|commit|end|rollback|abort|savepoint|release|prepare\s+transaction)\b/i.test(s),'Nested transaction control forbidden');
  assert(!/^(?:vacuum|alter\s+system|(?:create|drop)\s+(?:database|tablespace|subscription))\b/i.test(s)&&!/\bconcurrently\b/i.test(s),'Transaction-incompatible SQL requires separate review');
 }
 return{...entry,canonical,body};
}
export const legacyStorageGuard="if not pg_catalog.pg_has_role(current_user,(select relowner from pg_catalog.pg_class where oid='storage.objects'::regclass),'USAGE')then raise exception 'Storage policy ownership unconfirmed: STOP for operator review';end if;";
// Accept existing, documented provider delegation ONLY when the loaded module
// registers its protected setting and explicitly lists this actor/table. Never
// SET/GRANT/LOAD anything to make it pass. Malformed config aborts the transaction.
export const storagePolicyGuard=`if not pg_catalog.pg_has_role(current_user,(select relowner from pg_catalog.pg_class where oid='storage.objects'::regclass),'USAGE')and not(
 exists(select 1 from pg_catalog.pg_settings where name='supautils.policy_grants'and context='sighup')
 and coalesce((pg_catalog.current_setting('supautils.policy_grants',true)::jsonb->current_user)?'storage.objects',false)
 )then raise exception 'Storage policy authorization unconfirmed: STOP for operator review';end if;`;
