import {readFile} from 'node:fs/promises';
import {guardLocal,adminSql,audit} from './local-guest-db-tools.mjs';
await guardLocal();await audit();
await adminSql(await readFile(new URL('../supabase/tests/price_approval.sql',import.meta.url),'utf8'));
await audit();
console.log('PASS price approval: direct SQL gate, staff/guest denials, explicit MFA approval, base/size invalidation, history/idempotency, developer INSERT guard and rollback-only cleanup');
