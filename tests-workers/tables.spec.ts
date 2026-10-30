import {test,expect} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import QRCode from 'qrcode';
import {createRequire} from 'node:module';
import {guardLocal,adminSql,run,q} from '../scripts/local-guest-db-tools.mjs';
const base='http://127.0.0.1:3110';
const {PNG}=createRequire(import.meta.url)('pngjs') as {PNG:{sync:{read:(b:Buffer)=>{width:number;height:number;data:Buffer}}}};
function totp(secret:string){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';for(const c of secret)bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');const key=Buffer.from((bits.match(/.{8}/g)||[]).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const digest=createHmac('sha1',key).update(counter).digest(),offset=digest[digest.length-1]&15;return((digest.readUInt32BE(offset)&0x7fffffff)%1000000).toString().padStart(6,'0');}
test('LOCAL workerd MFA table additions, DB QR, download, print, deactivation and rotation',async({page})=>{
 await guardLocal();const text=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),s=JSON.parse(text.slice(text.indexOf('{')));expect(s.API_URL).toBe('http://127.0.0.1:54321');
 const service=createClient(s.API_URL,s.SERVICE_ROLE_KEY,{auth:{persistSession:false}}),client=createClient(s.API_URL,s.ANON_KEY,{auth:{persistSession:false}});
 const email=`worker-tables-${randomUUID()}@example.test`,password=randomBytes(30).toString('base64url'),started=new Date().toISOString();let user='',tableId='';
 const number=Number(await adminSql('select n from generate_series(9000,9999)n where not exists(select 1 from public.cafe_tables where table_number=n)limit 1;'));
 expect(number>=9000&&number<=9999).toBe(true);
 const headers={Origin:base,'x-earvins-admin':'1'};
 try{
  const account=await service.auth.admin.createUser({email,password,email_confirm:true});if(account.error)throw Error('LOCAL fixture creation failed');user=account.data.user!.id;
  await adminSql(`insert into public.user_roles(user_id,role)values(${q(user)},'cafe_admin');`);
  if((await client.auth.signInWithPassword({email,password})).error)throw Error('LOCAL fixture login failed');
  const enrollment=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable Workers QR test'});if(enrollment.error)throw Error('LOCAL fixture MFA failed');
  const secret=enrollment.data.totp.secret;if((await client.auth.mfa.challengeAndVerify({factorId:enrollment.data.id,code:totp(secret)})).error)throw Error('LOCAL fixture MFA verification failed');
  expect((await page.request.post('/api/admin/table',{headers,data:{number}})).status()).toBe(401);
  await page.waitForTimeout(30500-Date.now()%30000);await page.goto('/admin/tables');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByLabel('Authenticator code').fill(totp(secret));await page.getByRole('button',{name:'Verify MFA'}).click();await expect(page.getByRole('heading',{name:'Table QR Management'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Table 5',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'+ Add Table',exact:true}).click();await page.getByLabel('Table number',{exact:true}).fill(String(number));const saved=page.waitForResponse(r=>r.url().endsWith('/api/admin/table')&&r.request().method()==='POST');await page.getByRole('button',{name:'Save table',exact:true}).click();expect((await saved).status()).toBe(200);
  const list=await(await page.request.get('/api/admin/tables')).json();const t=list.tables.find((x:{table_number:number})=>x.table_number===number);expect(t).toBeTruthy();tableId=t.id;expect(t.qr_identifier).toMatch(/^[\da-f-]{36}$/);expect(t.qr_identifier).not.toBe(tableId);
  const card=page.locator('article').filter({has:page.getByRole('heading',{name:`Table ${number}`,exact:true})});await expect(card).toBeVisible();
  const expected=await QRCode.toDataURL(`${base}/menu?qr=${t.qr_identifier}`,{width:192,margin:2});await expect(card.getByRole('img')).toBeVisible();const actual=await card.getByRole('img').getAttribute('src');expect(actual?.startsWith('data:image/png;base64,')).toBe(true);
  // Canvas and pngjs legitimately encode identical pixels into different PNGs.
  // Compare decoded pixels, never put QR data/identifiers in assertion output.
  const decode=(value:string)=>PNG.sync.read(Buffer.from(value.split(',')[1],'base64'));
  const actualPixels=decode(actual!),expectedPixels=decode(expected);expect(actualPixels.width).toBe(192);expect(actualPixels.height).toBe(192);expect(actualPixels.data.equals(expectedPixels.data)).toBe(true);
  const download=page.waitForEvent('download');await card.getByRole('link',{name:'Download',exact:true}).click();expect((await download).suggestedFilename()).toBe(`local-table-${number}.png`);
  await page.evaluate(()=>{const original=window.open.bind(window);window.open=(url?:string|URL,target?:string,features?:string)=>{const w=original(url,target,features);if(w)w.print=()=>{w.document.documentElement.dataset.printRequested='true';};return w;};});
  const popupPromise=page.waitForEvent('popup');await card.getByRole('button',{name:'Print',exact:true}).click();const popup=await popupPromise;expect(await popup.locator('img').getAttribute('src')===actual).toBe(true);await expect(popup.locator('html')).toHaveAttribute('data-print-requested','true');await popup.close();
  expect((await page.request.post('/api/table',{headers:{Origin:base,'X-Earvins-Checkout':'1'},data:{tableQr:t.qr_identifier}})).status()).toBe(200);
  expect((await client.from('cafe_tables').update({qr_identifier:randomUUID()}).eq('id',tableId)).error?.code).toBe('42501');
  page.on('dialog',d=>void d.accept());await card.getByRole('button',{name:'Deactivate',exact:true}).click();await expect(card.getByText('Inactive',{exact:true})).toBeVisible();
  expect((await page.request.post('/api/table',{headers:{Origin:base,'X-Earvins-Checkout':'1'},data:{tableQr:t.qr_identifier}})).status()).toBe(422);
  await card.getByRole('button',{name:'Activate',exact:true}).click();await expect(card.getByText('Active',{exact:true})).toBeVisible();await card.getByRole('button',{name:'Rotate QR',exact:true}).click();
  await expect.poll(async()=>{const d=await(await page.request.get('/api/admin/tables')).json();return d.tables.find((x:{id:string})=>x.id===tableId).qr_identifier!==t.qr_identifier;}).toBe(true);
  expect((await page.request.post('/api/table',{headers:{Origin:base,'X-Earvins-Checkout':'1'},data:{tableQr:t.qr_identifier}})).status()).toBe(422);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }finally{
  // Exact, unused LOCAL fixture only; no order or queue deletion/reset.
  if(tableId)await adminSql(`begin;select id from public.cafe_tables where id=${q(tableId)} for update;do $$begin if not exists(select 1 from public.cafe_tables where id=${q(tableId)} and table_number=${number} and created_at>=${q(started)}::timestamptz) or exists(select 1 from public.orders where table_id=${q(tableId)}) or exists(select 1 from private.request_events where table_id=${q(tableId)}) then raise exception 'QR fixture provenance conflict; retain for review';end if;end$$;set local session_replication_role=replica;delete from public.cafe_tables where id=${q(tableId)};set local session_replication_role=origin;commit;`);
  await client.auth.signOut();if(user){await adminSql(`delete from public.user_roles where user_id=${q(user)};`);if((await service.auth.admin.deleteUser(user)).error)throw Error('LOCAL fixture account cleanup failed');}
 }
});
