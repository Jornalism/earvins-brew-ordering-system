import {test,expect} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {guardLocal,adminSql,run,q} from '../scripts/local-guest-db-tools.mjs';
import {enrollmentQrSource} from '../src/lib/admin/enrollment-qr';
const base='http://127.0.0.1:3106';
function totp(secret:string){let bits='';for(const c of secret)bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0');const key=Buffer.from((bits.match(/.{8}/g)||[]).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const digest=createHmac('sha1',key).update(counter).digest(),offset=digest[digest.length-1]&15;return ((digest.readUInt32BE(offset)&0x7fffffff)%1000000).toString().padStart(6,'0');}
test('SVG QR format normalization without double encoding or remote URLs',()=>{
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><title>Test café</title><path fill="#073A2B" d="M0 0h200v200H0z"/></svg>';
 const bytes=new TextEncoder().encode(svg);let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
 for(const value of [svg,`data:image/svg+xml;utf-8,${svg}`,`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,`data:image/svg+xml;base64,${btoa(binary)}`]){
  const normalized=enrollmentQrSource(value);expect(Boolean(normalized)).toBe(true);expect(decodeURIComponent(normalized!.split(',').slice(1).join(','))===svg).toBe(true);
 }
 const preamble='<?xml version="1.0" encoding="UTF-8"?>\n<!-- Synthetic generator comment -->\n';
 const withPreamble=enrollmentQrSource('data:image/svg+xml;utf-8,'+preamble+svg);
 expect(Boolean(withPreamble)&&decodeURIComponent(withPreamble!.slice(withPreamble!.indexOf(',')+1))===svg).toBe(true);
 for(const value of ['https://example.invalid/qr.svg','javascript:alert(1)','data:text/html,<svg></svg>','data:image/svg+xml;base64,%%%','not SVG'])expect(enrollmentQrSource(value)===null).toBe(true);
});
test('real local enrollment QR renders privately and MFA remains required',async({page})=>{
 await guardLocal();const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);const s=JSON.parse(raw.slice(raw.indexOf('{')));expect(s.API_URL=== 'http://127.0.0.1:54321').toBe(true);
 const service=createClient(s.API_URL,s.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const email=`qr-render-${randomUUID()}@example.test`,password=randomBytes(30).toString('base64url');let user='';
 try{
  const created=await service.auth.admin.createUser({email,password,email_confirm:true});if(created.error)throw Error('Disposable local account setup failed');user=created.data.user!.id;await adminSql(`insert into public.user_roles(user_id,role)values(${q(user)},'developer');`);
  await page.goto(base+'/admin/orders');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('heading',{name:'Verify authenticator'})).toBeVisible();
  const enrollmentResponse=page.waitForResponse(r=>r.url().endsWith('/api/admin/enroll')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Set up authenticator',exact:true}).click();const response=await enrollmentResponse;
  // Only booleans enter assertion output; never log the response or image URI.
  expect(response.ok()).toBe(true);const enrollment=await response.json();expect(typeof enrollment.qr==='string'&&enrollment.qr.startsWith('data:image/svg+xml;utf-8,')).toBe(true);
  const image=page.getByRole('img',{name:'Authenticator enrollment QR',exact:true});
  await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0&&img.naturalHeight>0)).toBe(true);
  expect(await image.evaluate((img:HTMLImageElement)=>img.src.startsWith('data:image/svg+xml;charset=utf-8,')&&decodeURIComponent(img.src.slice(img.src.indexOf(',')+1)).trimStart().startsWith('<svg'))).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const headers=await response.allHeaders();expect(headers['cache-control']?.includes('no-store')).toBe(true);
  expect((await page.request.get(base+'/api/admin/catalog')).status()).toBe(403);
  expect((await page.request.get(base+'/api/admin/orders')).status()).toBe(403);
  const bad=await page.request.post(base+'/api/admin/verify',{headers:{Origin:base,'x-earvins-admin':'1'},data:{factorId:enrollment.id,code:'bad'}});expect(bad.status()).toBe(400);
  expect((await page.request.get(base+'/api/admin/orders')).status()).toBe(403);
  // Separate disposable factor tests real verification without decoding, saving
  // or printing the rendered enrollment QR. It is not a claim of scanner testing.
  const auth=createClient(s.API_URL,s.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const signed=await auth.auth.signInWithPassword({email,password});expect(!signed.error).toBe(true);
  const factor=await auth.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable verification factor'});expect(!factor.error).toBe(true);
  const verified=await page.request.post(base+'/api/admin/verify',{headers:{Origin:base,'x-earvins-admin':'1'},data:{factorId:factor.data!.id,code:totp(factor.data!.totp.secret)}});expect(verified.ok()).toBe(true);
  await page.reload();await expect(page.getByRole('heading',{name:'Order Queue',exact:true})).toBeVisible();
  expect((await page.request.get(base+'/api/admin/orders')).status()).toBe(200);
 }finally{
  if(user){await adminSql(`delete from public.user_roles where user_id=${q(user)};`);const removed=await service.auth.admin.deleteUser(user);if(removed.error)throw Error('Disposable QR test account cleanup failed');}
 }
});
