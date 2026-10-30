import {readFile,writeFile} from 'node:fs/promises';
import {createHash,randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {ROOT,guardLocal,adminSql,run,q,assert,audit,readConfig,loginSql} from './local-guest-db-tools.mjs';
await guardLocal();await audit();
const m=JSON.parse(await readFile(new URL('docs/local-test-catalog.json',ROOT),'utf8')),ids=m.products.map(p=>q(p.id)).join(',');
const state=JSON.parse(await adminSql(`select jsonb_build_object(
 'products',(select count(*) from public.products where id in(${ids})),
 'placeholders',(select count(*) from public.products where id in(${ids}) and base_price=1 and price_is_test_placeholder and not price_is_approved and not is_available and price_approved_by is null),
 'identityReviews',(select count(*) from public.products where id in(${ids}) and (catalog_review->>'identityReview')::boolean),
 'sizes',(select count(*) from public.product_sizes where product_id in(${ids})),
 'sweetness',(select count(*) from public.product_sweetness_options where product_id in(${ids})),
 'images',(select count(*) from public.product_images where product_id in(${ids})),
 'catalogOrders',(select count(*) from public.order_items where product_id in(${ids})),
 'tables',(select count(*) from public.cafe_tables where table_number between 1 and 8),
 'uniqueQr',(select count(distinct qr_identifier) from public.cafe_tables where table_number between 1 and 8),
 'secureQrDefault',(select column_default like '%gen_random_uuid%' from information_schema.columns where table_schema='public' and table_name='cafe_tables' and column_name='qr_identifier'),
 'retainedOwners',(select count(*) from auth.users where email like 'catalog-local-%@example.test'),
 'activeUploaderRoles',(select count(*) from public.user_roles where user_id in(select id from auth.users where email like 'catalog-local-%@example.test')),
 'unbannedUploaders',(select count(*) from auth.users where email like 'catalog-local-%@example.test' and (banned_until is null or banned_until<=clock_timestamp())),
 'uploaderSessions',(select count(*) from auth.sessions where user_id in(select id from auth.users where email like 'catalog-local-%@example.test')));`));
assert(state.products===108&&state.placeholders===108&&state.identityReviews===42,'Catalog safety state mismatch');
assert(state.sizes===0&&state.sweetness===0&&state.images===108&&state.catalogOrders===0,'Catalog/options/order mapping mismatch');
assert(state.tables===8&&state.uniqueQr===8&&state.secureQrDefault,'Eight secure DB QR tables required');
assert(state.activeUploaderRoles===0&&state.unbannedUploaders===0&&state.uploaderSessions===0,'Uploader not fully disabled');
console.log('PASS persisted 108 PHP 1 test placeholders: all unavailable/unapproved, 42 review flags, no invented options or customer orders');
console.log('PASS 8 table records with unique database-default QR identifiers; no seat assumptions or production printouts');
// Test every imported row with availability temporarily true inside an invisible,
// rollback-only transaction. This proves approval, not availability, blocks it.
const hash=randomBytes(32).toString('hex'),ip=randomBytes(32).toString('hex');
const qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5;');
await adminSql(`begin;update public.products set is_available=true where id in(${ids});set local role earvins_guest_server;
 select private.create_guest_session(decode(${q(hash)},'hex'),decode(${q(ip)},'hex'));
 do $$declare product uuid;begin foreach product in array array[${ids}]::uuid[] loop
   begin perform private.place_order(decode(${q(hash)},'hex'),${q(qr)}::uuid,gen_random_uuid(),jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1)),decode(${q(ip)},'hex'));
   exception when sqlstate '22023' then if sqlerrm='Product prices require owner approval' then continue;end if;raise;end;
   raise exception 'Unapproved imported product unexpectedly ordered';
 end loop;end $$;reset role;rollback;`);
console.log('PASS all 108 imported products rejected by protected checkout approval gate even with availability=true (rollback-only; no new orders/counter changes)');
const cfg=await readConfig();
try{await loginSql(`begin;set local role earvins_guest_server;select private.approve_product_prices(null,0,1,true,'Unauthorized guest approval');rollback;`,cfg.password);throw Error('Guest login gained price approval');}
catch(e){assert(e.code==='42501','Unexpected restricted-login result');}
const text=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),status=JSON.parse(text.slice(text.indexOf('{')));
assert(status.API_URL==='http://127.0.0.1:54321','Nonlocal API rejected');
const anon=createClient(status.API_URL,status.ANON_KEY||status.PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
let verified=0;
for(const p of m.products){const r=await anon.storage.from('earvins-product-images').download(`products/${p.id}/main.webp`);assert(!r.error,'Intended policy-controlled read denied');const bytes=Buffer.from(await r.data.arrayBuffer()),i=p.images.find(i=>i.reviewId===p.primaryImage);assert(bytes.length<=1048576&&createHash('sha256').update(bytes).digest('hex')===i.webpSha256,'Stored image mismatch');verified++;}
const pub=await fetch(`${status.API_URL}/storage/v1/object/public/earvins-product-images/products/${m.products[0].id}/main.webp`,{signal:AbortSignal.timeout(10000)});
assert(!pub.ok,'Private bucket exposed via public URL');
assert(await adminSql(`select count(*) from public.products where id in(${ids}) and is_available;`)==='0','Availability rollback failed');
console.log('PASS 108 policy-readable private WebPs match original optimized hashes; public bucket URL denied; retained uploader banned/role-less/session-less');
await writeFile(new URL('docs/local-catalog-initialization-verification.json',ROOT),JSON.stringify({...state,storedImagesVerified:verified,all108ApprovalGateRejected:true,publicImageHttpStatus:pub.status,localOnly:true},null,2)+'\n');
