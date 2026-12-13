// Offline SDK-shaped facade over the disposable in-memory database model.
import assert from 'node:assert/strict';
export function sdkFacade(f){
 const identity={id:'11111111-1111-4111-8111-111111111111',email:'synthetic@example.invalid',email_confirmed_at:'2026-10-30',is_anonymous:false};
 const expected={projectRef:'yzcyhxokibfyprpbkrkv',origin:'https://yzcyhxokibfyprpbkrkv.supabase.co',developerId:identity.id,email:identity.email};
 let authChecks=0;
 const client={
  auth:{getUser:async()=>{authChecks++;return{data:{user:structuredClone(identity)}};},mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:f.auth.aal}}),listFactors:async()=>({data:{all:[{factor_type:'totp',status:'verified'}]}})}},
  from(table){
   const filters=[];let action='read',row=null,limit=10000;
   const execute=async()=>{
    if(table==='user_roles')return{data:[{role:f.auth.role,is_active:f.auth.active}]};
    const all=table==='cafe_tables'?f.tables:f.rows[table];assert(all,'UNEXPECTED_RELATION');
    const matched=()=>all.filter(r=>filters.every(([k,v])=>r[k]===v));
    if(action==='insert'){await f.adapter.insert(table,row);return{data:null};}
    if(action==='update'){const current=matched();if(current.length!==1)return{data:[]};await f.adapter.setAvailabilityVersioned(current[0].id,current[0].updated_at,row.is_available);return{data:[{id:current[0].id}]};}
    return{data:structuredClone(matched().slice(0,limit))};
   };
   const q={select(){return q;},eq(k,v){filters.push([k,v]);return q;},is(k,v){assert.equal(v,null);filters.push([k,v]);return q;},limit(n){limit=n;return q;},order(){return q;},insert(value){action='insert';row=value;return q;},update(value){action='update';row=value;return q;},async maybeSingle(){const r=await execute();assert(r.data.length<=1);return{data:r.data[0]??null};},then(resolve,reject){return execute().then(resolve,reject);}};
   return q;
  },
  storage:{from(bucket){assert.equal(bucket,'earvins-product-images');return{async download(p){const b=await f.adapter.image(p);return b?{data:new Blob([b])}:{error:{statusCode:'404'}};},async upload(p,b,options){assert.equal(options.upsert,false);await f.adapter.upload(p,b);return{data:null};}};}},
  async rpc(name,args){await f.adapter.rpc(name,args);return{data:{ok:true}};}
 };
 return{client,expected,get authChecks(){return authChecks;}};
}
