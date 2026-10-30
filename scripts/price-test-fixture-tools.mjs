// SQL operator fixture setup ONLY. Never import into application code. These
// synthetic local Auth rows have no password/JWT and are removed with fixtures.
import {q} from './local-guest-db-tools.mjs';
export function approveFixturePricesSQL(ids,actor){return `begin;
insert into auth.users(id,is_anonymous) values(${q(actor)},false);
insert into public.user_roles(user_id,role) values(${q(actor)},'developer');
select set_config('request.jwt.claim.sub',${q(actor)},true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
set local role authenticated;
${ids.map(id=>`select public.approve_product_prices(id,price_revision,base_price,true,'Synthetic local regression fixture selling-price review') from public.products where id=${q(id)};`).join('\n')}
reset role;commit;`;}
export function cleanupPriceActorSQL(actor){return `delete from public.user_roles where user_id=${q(actor)};delete from auth.users where id=${q(actor)};`;}
