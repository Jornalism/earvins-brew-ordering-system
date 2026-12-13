import {isDeepStrictEqual as equal} from 'node:util';
import type {Adapter,Packet} from '../../v07/src/types.ts';
import {TABLES,id,hash} from '../../v07/src/packet.ts';
import {requireBoundary,BoundaryStop} from './contracts.ts';
import type {Accounting,Call,Clock,Dispatch,Operation,Row,TransportDriver} from './contracts.ts';
import type {ProtectedApprovalAdapter} from './approval.ts';
import type {SessionBoundary} from './session.ts';
const object=(x:unknown):x is Row=>!!x&&typeof x==='object'&&!Array.isArray(x);
const keys=(x:Row,wanted:string[])=>requireBoundary(Object.keys(x).sort().join(',')===[...wanted].sort().join(','));
const stamp=(x:unknown)=>requireBoundary(typeof x==='string'&&Number.isFinite(Date.parse(x)));
export class BoundedTransport {
 private stopped=false;
 private busy=false;
 private readonly counts:Accounting={authorizedDispatches:0,readDispatches:0,writeDispatches:0,blockedDispatches:0,timeouts:0,uncertainWrites:0};
 private readonly driver:TransportDriver|null;
 private readonly port:ProtectedApprovalAdapter;
 private readonly session:SessionBoundary;
 private readonly packet:Packet;
 private readonly packetHash:string;
 private readonly clock:Clock;
 private readonly timeoutMs:number;
 constructor(driver:TransportDriver|null,port:ProtectedApprovalAdapter,session:SessionBoundary,packet:Packet,packetHash:string,clock:Clock,timeoutMs=8000){
  this.driver=driver;this.port=port;this.session=session;this.packet=packet;this.packetHash=packetHash;this.clock=clock;this.timeoutMs=timeoutMs;
  requireBoundary(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=8000);
  if(driver)requireBoundary(equal(driver.boundary,{projectRef:packet.projectRef,databaseRole:'authenticated',credentialClass:'PINNED_DEVELOPER_AAL2',automaticRetries:0,automaticRefresh:false,automaticReauthentication:false}));
 }
 accounting(){return {...this.counts};}
 private checkDriver(){requireBoundary(this.driver&&equal(this.driver.boundary,{projectRef:this.packet.projectRef,databaseRole:'authenticated',credentialClass:'PINNED_DEVELOPER_AAL2',automaticRetries:0,automaticRefresh:false,automaticReauthentication:false}));}
 private contract(operation:Operation,args:unknown[]):Call{
  const mutating=['insert','upload','rpc','setAvailabilityVersioned'].includes(operation);
  requireBoundary(['inventory','list','get','getRule','getPair','insert','image','upload','rpc','setAvailabilityVersioned','tableRows'].includes(operation));
  if(mutating){
   const phase=this.port.request().phase;
   requireBoundary(operation==='insert'?(args[0]==='cafe_tables'?phase==='INITIALIZE_8_DB_GENERATED_TABLES':phase==='STAGE_88_DRAFTS_IMAGES_INSERT_ONLY'):operation==='upload'?phase==='STAGE_88_DRAFTS_IMAGES_INSERT_ONLY':operation==='setAvailabilityVersioned'?phase==='SET_88_OWNER_AVAILABILITY':args[0]==='approve_product_prices'?phase==='APPROVE_88_OWNER_PRICES':args[0]==='publish_product'&&phase==='PUBLISH_88_STILL_UNAVAILABLE');
  }
  const tables=[...TABLES,'cafe_tables'];
  if(['inventory','list','get'].includes(operation))requireBoundary(typeof args[0]==='string'&&tables.includes(args[0]));
  if(operation==='inventory')requireBoundary(args.length===1&&args[0]!=='cafe_tables');
  if(operation==='list'){requireBoundary(args.length===2&&!['categories','menu_sections','products','cafe_tables'].includes(String(args[0])));id(args[1]);}
  if(operation==='get'){requireBoundary(args.length===2&&!['product_selection_rules','product_size_selector_choices'].includes(String(args[0])));id(args[1]);}
  if(operation==='getRule'){requireBoundary(args.length===1);id(args[0]);}
  if(operation==='getPair'){
   requireBoundary(args.length===1&&object(args[0]));const k=args[0];keys(k,['product_id','size_option_id','kind','flavor_option_id','temperature_option_id']);id(k.product_id);id(k.size_option_id);
   requireBoundary((k.kind==='flavor'&&k.temperature_option_id===null&&!!id(k.flavor_option_id))||(k.kind==='temperature'&&k.flavor_option_id===null&&!!id(k.temperature_option_id)));
  }
  if(operation==='insert'){
   requireBoundary(args.length===2&&typeof args[0]==='string'&&tables.includes(args[0])&&object(args[1]));const [table,row]=args as [string,Row];
   if(table==='cafe_tables'){keys(row,['table_number','is_active']);requireBoundary(this.packet.tables.some(r=>equal(r,row)));}
   else requireBoundary(this.packet.insertOnlyRows[table].some(r=>equal(r,row)));
  }
  if(operation==='image'||operation==='upload'){
   const image=this.packet.images.find(i=>i.storagePath===args[0]);requireBoundary(image&&args.length===(operation==='image'?1:2));
   if(operation==='upload')requireBoundary(Buffer.isBuffer(args[1])&&args[1].length===image.bytes&&hash(args[1])===image.sha256);
  }
  if(operation==='rpc'){
   requireBoundary(args.length===2&&object(args[1]));const a=args[1];id(a.p_product_id);const p=this.packet.insertOnlyRows.products.find(p=>p.id===a.p_product_id);requireBoundary(p);
   if(args[0]==='approve_product_prices'){
    keys(a,['p_product_id','p_expected_revision','p_expected_base_price','p_confirm_owner_prices','p_reason']);
    requireBoundary(Number.isSafeInteger(a.p_expected_revision)&&Number(a.p_expected_revision)>=0&&a.p_expected_base_price===Number(p.base_price)&&a.p_confirm_owner_prices===true&&a.p_reason==='Owner-approved full88 packet '+this.packetHash);
   }else{
    requireBoundary(args[0]==='publish_product');keys(a,['p_product_id','p_expected_updated_at','p_expected_price_revision','p_reason']);stamp(a.p_expected_updated_at);
    requireBoundary(Number.isSafeInteger(a.p_expected_price_revision)&&Number(a.p_expected_price_revision)>=0&&a.p_reason==='Owner-approved full88 publication '+this.packetHash);
   }
  }
  if(operation==='setAvailabilityVersioned'){
   requireBoundary(args.length===3);id(args[0]);stamp(args[1]);requireBoundary(this.packet.ownerDecisions.some(d=>d.productId===args[0]&&typeof args[2]==='boolean'&&d.available===args[2]));
  }
  if(operation==='tableRows')requireBoundary(args.length===0);
  return{operation,args:args.map(a=>Buffer.isBuffer(a)?Buffer.from(a):structuredClone(a)),mutating};
 }
 private expectedWire(call:Call):Dispatch {
  const origin='https://'+this.packet.projectRef+'.supabase.co',a=call.args;
  if(call.operation==='image'||call.operation==='upload')return{method:call.mutating?'POST':'GET',origin,path:'/storage/v1/object/'+(call.mutating?'':'authenticated/')+'earvins-product-images/'+a[0]};
  if(call.operation==='rpc')return{method:'POST',origin,path:'/rest/v1/rpc/'+a[0]};
  const table=call.operation==='tableRows'?'cafe_tables':call.operation==='getRule'?'product_selection_rules':call.operation==='getPair'?'product_size_selector_choices':call.operation==='setAvailabilityVersioned'?'products':String(a[0]);
  return{method:call.operation==='setAvailabilityVersioned'?'PATCH':call.mutating?'POST':'GET',origin,path:'/rest/v1/'+table};
 }
 private validateReply(call:Call,value:unknown){
  if(call.mutating){requireBoundary(value===null);return null;} // Driver must confirm SDK success, never infer success from null alone.
  if(['inventory','list','tableRows'].includes(call.operation)){requireBoundary(Array.isArray(value)&&value.length<=1001&&value.every(object));return structuredClone(value);}
  if(call.operation==='image'){requireBoundary(value===null||Buffer.isBuffer(value)&&value.length<=1048576);return value===null?null:Buffer.from(value);}
  requireBoundary(value===null||object(value));return structuredClone(value);
 }
 async execute(operation:Operation,args:unknown[]):Promise<unknown>{
  requireBoundary(!this.stopped&&!this.busy&&this.driver);this.busy=true;let live=true,dispatches=0,attemptedWrite=false;let timer:ReturnType<typeof setTimeout>|undefined;const abort=new AbortController();
  try{
   this.checkDriver();const call=this.contract(operation,args),request=this.port.request();await this.port.guard();this.session.assertCurrent(request);
   if(call.mutating)await this.session.verify(request,'revalidate');await this.port.guard();
   const until=Math.min(this.timeoutMs,this.port.deadline()-this.clock(),this.session.deadline(request)-this.clock());requireBoundary(until>0);
   const wire=this.expectedWire(call);
   const expiry=async()=>new Promise<never>((_,reject)=>{timer=setTimeout(()=>{this.counts.timeouts++;abort.abort();reject(new BoundaryStop());},until);});
   const work=this.driver.execute(call,{signal:abort.signal,beforeDispatch:event=>{
    try{this.checkDriver();requireBoundary(!this.stopped&&live&&!abort.signal.aborted&&dispatches===0&&equal(event,wire));this.session.assertCurrent(request);requireBoundary(this.clock()<this.session.deadline(request)&&this.clock()<this.port.deadline());
     dispatches++;this.counts.authorizedDispatches++;if(call.mutating){this.counts.writeDispatches++;attemptedWrite=true;}else this.counts.readDispatches++;
    }catch{this.stopped=true;this.counts.blockedDispatches++;throw new BoundaryStop();}
   }});
   const reply=await Promise.race([work,expiry()]);requireBoundary(!this.stopped&&live&&dispatches===1&&reply?.operation===operation);await this.port.guard();this.session.assertCurrent(request);
   return this.validateReply(call,reply.data);
  }catch{this.stopped=true;if(attemptedWrite)this.counts.uncertainWrites++;throw new BoundaryStop();}
  finally{live=false;if(timer)clearTimeout(timer);abort.abort();this.busy=false;}
 }
 adapter():Adapter {
  return{
   authorizeDeveloperMfa:async()=>{requireBoundary(!this.stopped);await this.port.guard();await this.session.verify(this.port.request(),'revalidate');await this.port.guard();},
   inventory:async t=>await this.execute('inventory',[t]) as Row[],list:async(t,id)=>await this.execute('list',[t,id]) as Row[],get:async(t,id)=>await this.execute('get',[t,id]) as Row|null,
   getRule:async id=>await this.execute('getRule',[id]) as Row|null,getPair:async k=>await this.execute('getPair',[k]) as Row|null,
   insert:async(t,r)=>{await this.execute('insert',[t,r]);},image:async p=>await this.execute('image',[p]) as Buffer|null,upload:async(p,b)=>{await this.execute('upload',[p,b]);},
   rpc:async(n,a)=>this.execute('rpc',[n,a]),setAvailabilityVersioned:async(id,v,b)=>{await this.execute('setAvailabilityVersioned',[id,v,b]);},tableRows:async()=>await this.execute('tableRows',[]) as Row[]
  };
 }
}
