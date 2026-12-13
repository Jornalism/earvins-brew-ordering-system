import 'server-only';
import {createServerClient} from '@supabase/ssr';
import {adminUpstreamFailure} from './upstream-error';
import {mfaFactorState,MfaSafetyError} from './mfa-factor-state';
import {requireMfaIdentity,enrollMfaOnce,verifyMfaOnce} from './mfa-safety';
import {randomUUID} from 'node:crypto';
import {productDraftRoute} from './product-draft-routes';
import {publishExistingDraft} from './publication';
import {prepareDraftImage,DraftImageError} from './product-image';
import {NextRequest,NextResponse} from 'next/server';
import {guestConfig,GuestError} from '@/lib/guest/config';
import {jsonBody,response,uuid} from '@/lib/guest/security';
import {productionRequest} from '@/lib/deployment/request-context';
import {signalResponse} from '@/lib/order-signals';
import {orderCommitted} from '@/lib/server-order-signals';
const attempts=new Map<string,{count:number;until:number}>();
function allowed(key:string,max:number){const now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);const v=attempts.get(key)||{count:0,until:now+60000};attempts.set(key,v);if(++v.count>max)throw new GuestError(429,'TRY_AGAIN_LATER');}
export async function adminRoute(req:NextRequest,path:string[]){
 const pending:{name:string;value:string;options:Parameters<NextResponse['cookies']['set']>[2]}[]=[];
 const finish=(value:NextResponse)=>{for(const c of pending)value.cookies.set(c.name,c.value,c.options);return value;};
 try{
  const cfg=guestConfig(),preview=productionRequest();if(!cfg.localTest&&!cfg.production)throw new GuestError(404,'NOT_FOUND');
  // Public customer context never authorizes even an Auth SDK call or login.
  if(cfg.production&&!preview?.identity)throw new GuestError(403,'DEVELOPER_REQUIRED');
  if(req.headers.get('host')!==cfg.host||req.headers.get('sec-fetch-site')==='cross-site'||(req.headers.get('origin')&&req.headers.get('origin')!==cfg.origin))throw new GuestError(403,'REQUEST_REJECTED');
  const write=req.method==='POST',action=path.join('/');if(write&&(req.headers.get('origin')!==cfg.origin||req.headers.get('x-earvins-admin')!=='1'))throw new GuestError(403,'REQUEST_REJECTED');
  allowed('all',240);if(action==='login')allowed('login',12);
  const key=cfg.production?preview?.config.publishableKey:process.env.EARVINS_LOCAL_ANON_KEY;if(!key)throw new GuestError(503,'UNAVAILABLE');
  const client=createServerClient(cfg.production?preview!.config.apiUrl:'http://127.0.0.1:54321',key,{cookieOptions:{name:cfg.secure?'__Host-earvins_staff':'earvins_staff_local',path:'/',httpOnly:true,secure:cfg.secure,sameSite:'strict',maxAge:28800},cookies:{getAll:()=>req.cookies.getAll(),setAll:values=>{for(const c of values){req.cookies.set(c.name,c.value);pending.push({...c,options:{...c.options,path:'/',httpOnly:true,secure:cfg.secure,sameSite:'strict',maxAge:c.options.maxAge===0?0:28800}});}}}});
  const body=write?await jsonBody(req,['image','product-initial-image'].includes(action)?1450000:32768):{};
  if(!body||typeof body!=='object'||Array.isArray(body))throw new GuestError(400,'INVALID_REQUEST');
  const b=body as Record<string,unknown>;
  function check(e:unknown){if(e){const failure=adminUpstreamFailure(e);throw new GuestError(failure.status,failure.code);}}
  const str=(v:unknown,max=500)=>{if(typeof v!=='string'||v.length>max)throw new GuestError(400,'INVALID_REQUEST');return v;};
  const id=(v:unknown)=>{const s=str(v,36);if(!uuid.test(s))throw new GuestError(400,'INVALID_REQUEST');return s;};
  const price=(v:unknown)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1000000||Math.abs(v*100-Math.round(v*100))>0.00001)throw new GuestError(400,'INVALID_PRICE');return v;};
  if(action==='login'&&write){check((await client.auth.signInWithPassword({email:str(b.email,254),password:str(b.password,256)})).error);if(!cfg.production)return finish(response({ok:true}));}
  if(action==='logout'&&write){check((await client.auth.signOut({scope:'local'})).error);return finish(response({ok:true}));}
  const {data:auth,error:authError}=await client.auth.getUser();
  if(authError){if(authError.status===429)throw new GuestError(429,'TRY_AGAIN_LATER');if(!authError.status||authError.status>=500||authError.name==='AuthRetryableFetchError')throw new GuestError(503,'AUTH_UNAVAILABLE');throw new GuestError(401,'LOGIN_REQUIRED');}
  if(!auth.user)throw new GuestError(401,'LOGIN_REQUIRED');
  requireMfaIdentity(auth.user,cfg.production?{id:preview!.config.developerId,email:preview!.identity!.email}:undefined);
  const roleResult=await client.from('user_roles').select('role,is_active,can_cancel_paid,can_record_refund').eq('user_id',auth.user.id).eq('is_active',true).maybeSingle();
  if(roleResult.error){if(roleResult.error.code==='42501')throw new GuestError(403,'STAFF_REQUIRED');throw new GuestError(503,'AUTHORIZATION_UNAVAILABLE');}if(!roleResult.data)throw new GuestError(403,'STAFF_REQUIRED');
  const role=roleResult.data;if(role.is_active!==true)throw new GuestError(403,'STAFF_REQUIRED');
  if(cfg.production&&(role.role!=='developer'||auth.user.id!==preview!.config.developerId||auth.user.email!==preview!.identity!.email))throw new GuestError(403,'DEVELOPER_REQUIRED');
  if(action==='login'&&write)return finish(response({ok:true}));
  const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();check(assurance.error);
  const aal=assurance.data?.currentLevel??null;if(aal!=='aal1'&&aal!=='aal2')throw new MfaSafetyError(503,'MFA_STATE_UNAVAILABLE');
  const verified=aal==='aal2';const factors=await client.auth.mfa.listFactors();check(factors.error);const state=mfaFactorState(factors.data?.all);
  if(verified&&(state.state.total!==1||state.state.verifiedTotp!==1||state.state.unexpected!==0))throw new MfaSafetyError(409,'MFA_STATE_CHANGED');
  if(action==='session'&&!write){
   let staffAccessReady=false;if(verified){const probe=await client.from('cafe_tables').select('id').limit(1);check(probe.error);staffAccessReady=!!probe.data?.length;}
   return finish(response({user:{email:auth.user.email,role:role.role,verified,canCancelPaid:role.role==='developer'||role.can_cancel_paid,canRefund:role.role==='developer'||role.can_record_refund},factors:state.verified,factorState:state.state,staffAccessReady}));
  }
  if(action==='enroll'&&write){if(Object.keys(b).length!==1||!Object.hasOwn(b,'confirmation'))throw new MfaSafetyError(400,'MFA_APPROVAL_CONFIRMATION_REQUIRED');return finish(response(await enrollMfaOnce(client,state.state,aal,b.confirmation)));}
  if(action==='verify'&&write){if(Object.keys(b).length!==3||!['factorId','code','confirmation'].every(k=>Object.hasOwn(b,k)))throw new MfaSafetyError(400,'MFA_APPROVAL_CONFIRMATION_REQUIRED');const code=str(b.code,6);if(!/^\d{6}$/.test(code))throw new GuestError(400,'INVALID_CODE');return finish(response(await verifyMfaOnce(client,state,aal,{id:auth.user.id,email:auth.user.email,role:role.role},id(b.factorId),code,b.confirmation)));}
  if(!verified)throw new GuestError(403,'MFA_REQUIRED');
  // Auth AAL2 is distinct from business readiness. Every business action still
  // performs the original live RLS-protected table check and fails closed.
  const probe=await client.from('cafe_tables').select('id').limit(1);check(probe.error);if(!probe.data?.length)throw new GuestError(403,'STAFF_ACCESS_REVOKED');
  if(action==='order-events'&&req.method!=='GET')throw new GuestError(405,'METHOD_NOT_ALLOWED');
  if(action==='order-events'&&!write){const stream=await signalResponse(preview?.orderSignals,req,'staff');return finish(new NextResponse(stream.body,{status:stream.status,headers:stream.headers}));}
  if(action==='publish-product'){
   if(!write)throw new GuestError(405,'METHOD_NOT_ALLOWED');
   return finish(response(await publishExistingDraft(client,role.role,b)));
  }
  if(['section','create-product','product-creation','product-initial-image','delete-product','delete-section'].includes(action)&&role.role!=='developer')throw new GuestError(403,'DEVELOPER_REQUIRED');
  // No deletion/manifest grants are introduced by this UI phase. Fail closed.
  if(action==='delete-product')throw new GuestError(409,'SECURITY_APPROVAL_REQUIRED');
  if(['create-product','product-creation','product-initial-image'].includes(action)){if(write)allowed('draft:'+auth.user.id,20);return finish(await productDraftRoute(client,action,write,b,req.nextUrl.searchParams));}
  if(action==='delete-section'&&write){
   if(Object.keys(b).some(k=>!['id','expectedUpdatedAt','confirmName'].includes(k)))throw new GuestError(400,'INVALID_SECTION');
   const r=await client.rpc('remove_unused_menu_section',{p_id:id(b.id),p_expected_updated_at:str(b.expectedUpdatedAt,50),p_confirm_name:str(b.confirmName,80)});
   if(r.error){if(['55000','23503'].includes(r.error.code))throw new GuestError(422,'CATEGORY_HAS_DEPENDENCIES');if(r.error.code==='40001')throw new GuestError(409,'RELOAD_SECTION');if(r.error.code==='22023')throw new GuestError(422,'EXACT_NAME_REQUIRED');if(r.error.code==='42501')throw new GuestError(403,'STAFF_ACCESS_REVOKED');if(r.error.code==='55P03')throw new GuestError(409,'CATEGORY_BUSY');throw new GuestError(503,'UNAVAILABLE');}
   return finish(response(r.data));
  }
  if(action==='section'&&write){
   if(Object.keys(b).some(k=>!['id','name','sortOrder','expectedUpdatedAt'].includes(k)))throw new GuestError(400,'INVALID_SECTION');
   const name=str(b.name,80).trim();if(!name||!Number.isSafeInteger(b.sortOrder)||Number(b.sortOrder)<0||Number(b.sortOrder)>10000)throw new GuestError(422,'INVALID_SECTION');
   let active=true;const sectionId=b.id?id(b.id):randomUUID();
   const names=await client.from('menu_sections').select('id,name').limit(1001);check(names.error);
   if(!names.data||names.data.length>1000)throw new GuestError(503,'UNAVAILABLE');
   if(names.data.some(s=>s.id!==sectionId&&s.name.trim().toLowerCase()===name.toLowerCase()))throw new GuestError(409,'RELOAD_SECTION');
   if(b.id){const current=await client.from('menu_sections').select('is_active').eq('id',sectionId).maybeSingle();check(current.error);if(!current.data)throw new GuestError(409,'RELOAD_SECTION');active=current.data.is_active;}
   const r=await client.rpc('manage_menu_section',{p_id:sectionId,p_name:name,p_sort_order:b.sortOrder,p_active:active,p_expected_updated_at:b.id?str(b.expectedUpdatedAt,50):null});
   if(r.error){if(['40001','23505'].includes(r.error.code))throw new GuestError(409,'RELOAD_SECTION');if(r.error.code==='42501')throw new GuestError(403,'STAFF_ACCESS_REVOKED');if(['22023','22P02','23514'].includes(r.error.code))throw new GuestError(422,'INVALID_SECTION');throw new GuestError(503,'UNAVAILABLE');}
   return finish(response({section:r.data}));
  }
  if(action==='catalog'&&!write){const r=await client.from('products').select('*,product_sizes(*),product_sweetness_options(*),product_images(*),product_flavor_options(*),product_temperature_options(*),product_size_selector_choices(*)').order('name');check(r.error);const c=await client.from('categories').select('*').order('sort_order');check(c.error);const s=await client.from('menu_sections').select('*').order('sort_order');check(s.error);return finish(response({products:r.data,categories:c.data,sections:s.data}));}
  if(action==='save-product'&&write){
   if(typeof b.confirmPrices!=='boolean'||!Array.isArray(b.sizes)||!Array.isArray(b.sweetness))throw new GuestError(400,'INVALID_PRODUCT');
   const r=await client.rpc(b.selectorPairs===undefined?'save_existing_product_section':'save_existing_product_selector_section',{...(b.selectorPairs===undefined?{}:{p_selector_pairs:b.selectorPairs}),p_product_id:id(b.id),p_expected_updated_at:str(b.expectedUpdatedAt,50),p_details:b.details,p_sizes:b.sizes,p_sweetness:b.sweetness,p_section_id:b.sectionId===null?null:id(b.sectionId),p_confirm_prices:b.confirmPrices,p_confirmed_prices:b.confirmedPrices??null,p_confirmation_reason:b.reason??null});
   if(r.error){const code=r.error.code;if(['40001','23505'].includes(code))throw new GuestError(409,'RELOAD_PRODUCT');if(['42501'].includes(code))throw new GuestError(403,'STAFF_ACCESS_REVOKED');if(['22023','22P02','23514','23503'].includes(code))throw new GuestError(422,'INVALID_PRODUCT');throw new GuestError(503,'UNAVAILABLE');}
   return finish(response({product:r.data}));
  }
  if(action==='product'&&write){const productId=id(b.id);const fields=b.fields;if(!fields||typeof fields!=='object'||Array.isArray(fields))throw new GuestError(400,'INVALID_REQUEST');const f=fields as Record<string,unknown>,update:Record<string,unknown>={};
   for(const k of Object.keys(f)){if(['name','description'].includes(k))update[k]=str(f[k],k==='name'?160:2000);else if(k==='category_id')update[k]=id(f[k]);else if(k==='base_price')update[k]=price(f[k]);else if(['is_available','is_archived'].includes(k)&&typeof f[k]==='boolean')update[k]=f[k];else throw new GuestError(400,'INVALID_FIELD');}
   const expected=str(b.expectedUpdatedAt,50);if(!expected)throw new GuestError(400,'VERSION_REQUIRED');const query=client.from('products').update(update).eq('id',productId).eq('updated_at',expected);const r=await query.select('id');check(r.error);if(r.data?.length!==1)throw new GuestError(409,'RELOAD_PRODUCT');return finish(response({ok:true}));}
  if(action==='option'&&write){const table=b.kind==='size'?'product_sizes':b.kind==='sweetness'?'product_sweetness_options':null;if(!table)throw new GuestError(400,'INVALID_REQUEST');const fields:Record<string,unknown>={label:str(b.label,80),is_active:b.active===true};if(table==='product_sizes')fields.price=price(b.price);const r=b.id?await client.from(table).update(fields).eq('id',id(b.id)).eq('product_id',id(b.productId)).select('id'):await client.from(table).insert({...fields,product_id:id(b.productId)}).select('id');check(r.error);if(r.data?.length!==1)throw new GuestError(409,'RELOAD_PRODUCT');return finish(response({ok:true}));}
  if(action==='approve'&&write){check((await client.rpc('approve_product_prices',{p_product_id:id(b.id),p_expected_revision:b.revision,p_expected_base_price:price(b.price),p_confirm_owner_prices:b.confirm===true,p_reason:str(b.reason)})).error);return finish(response({ok:true}));}
  if(action==='orders'&&!write){const offset=Number(req.nextUrl.searchParams.get('offset')||0),date=req.nextUrl.searchParams.get('date'),history=req.nextUrl.searchParams.get('history');if(!Number.isSafeInteger(offset)||offset<0||offset>1000000||(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date)))throw new GuestError(400,'INVALID_REQUEST');let query=client.from('orders').select('id,queue_number,business_date,table_number_snapshot,status,total_amount,created_at,payment_confirmed_at,order_items(*,order_item_customizations(*)),order_refunds(*),order_status_history(*)').order('created_at',{ascending:false}).order('id',{ascending:false});if(date)query=query.eq('business_date',date);if(history==='1')query=query.in('status',['Completed','Cancelled']);else if(history==='0')query=query.in('status',['Pending Payment','Preparing','Ready for Pickup']);const r=await query.range(offset,offset+499);check(r.error);return finish(response({orders:r.data?.map(o=>({...o,order_refunds:o.order_refunds?[o.order_refunds]:[]}))}));}
  if(action==='transition'&&write){check((await client.rpc('transition_order',{p_order_id:id(b.id),p_expected_status:str(b.expected,30),p_next_status:str(b.next,30),p_reason:b.reason?str(b.reason):null})).error);await orderCommitted(id(b.id));return finish(response({ok:true}));}
  if(action==='refund'&&write){check((await client.rpc('record_manual_refund',{p_order_id:id(b.id),p_amount:price(b.amount),p_reason:str(b.reason),p_waive:false})).error);return finish(response({ok:true}));}
  if(action==='hold'&&write){check((await client.rpc('hold_counter_payment',{p_order_id:id(b.id),p_minutes:10})).error);return finish(response({ok:true}));}
  if(action==='tables'&&!write){const r=await client.from('cafe_tables').select('*').order('table_number');check(r.error);return finish(response({tables:r.data,origin:cfg.origin}));}
  if(action==='table')throw new GuestError(403,'TABLE_MAINTENANCE_REQUIRED');
  if(action==='image'&&!write){const r=await client.storage.from('earvins-product-images').download(`products/${id(req.nextUrl.searchParams.get('id'))}/main.webp`);check(r.error);return finish(new NextResponse(await r.data!.arrayBuffer(),{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}}));}
  if(action==='image'&&write){
   if(Object.keys(b).some(k=>!['id','bytes'].includes(k)))throw new GuestError(400,'INVALID_REQUEST');
   const productId=id(b.id),encoded=str(b.bytes,1398104),bytes=Buffer.from(encoded,'base64');if(bytes.toString('base64')!==encoded)throw new GuestError(422,'WEBP_REQUIRED');
   const target=await client.from('products').select('id').eq('id',productId).maybeSingle();if(target.error||!target.data)throw new GuestError(403,'STAFF_ACCESS_REVOKED');
   let image;try{image=await prepareDraftImage(bytes);}catch(error){throw new GuestError(error instanceof DraftImageError&&error.message==='IMAGE_BUSY'?429:error instanceof DraftImageError&&error.message==='IMAGE_UNAVAILABLE'?503:422,'IMAGE_REJECTED');}
   check((await client.storage.from('earvins-product-images').update(`products/${productId}/main.webp`,image.bytes,{contentType:'image/webp',cacheControl:'0'})).error);return finish(response({ok:true}));
  }
  throw new GuestError(404,'NOT_FOUND');
 }catch(e){const error=e instanceof GuestError||e instanceof MfaSafetyError?e:new GuestError(503,'UNAVAILABLE');const res=response({error:error.code,...(e instanceof MfaSafetyError?{mfaMutationPossible:e.mutationPossible}:{})},error.status);if([429,503].includes(error.status))res.headers.set('Retry-After',error.status===429?'60':'3');return finish(res);}
}
