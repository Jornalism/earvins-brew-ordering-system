// Offline lifecycle fault injection. No database/network/credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../src/lib/guest/database.ts',import.meta.url),'utf8');
async function fixture(mode='ok',overrides={}){
 const pools=[];let pending;
 class Pool{
  constructor(config){this.config=config;this.releases=0;this.ended=false;pools.push(this);}
  on(){}
  async connect(){if(mode==='connect')throw Error('unavailable');return this.db={on(){},removeListener(){},query:async sql=>{
   if(sql.startsWith('select session_user'))return {rows:[{login:'earvins_guest_login_local',login_enabled:true,elevated:false,extra_roles:0,table_grants:0,functions:['private.create_guest_session','private.place_order','private.read_guest_order'],...overrides}]};
   if(sql==='FAIL')throw Error('query failure');
   if(sql==='WAIT')return new Promise((resolve,reject)=>{pending={resolve,reject};});
   return {rows:[]};
  },release:destroy=>{this.releases++;if(destroy)pending?.reject(Error('connection closed'));}};}
  async end(){this.ended=true;}
 }
 globalThis.__earvinsMockPool=Pool;
 const code=source.replace("import 'server-only';",'').replace(/import \{ Pool, type PoolClient \} from 'pg';/, 'const Pool=globalThis.__earvinsMockPool;').replace(/import \{ GuestError, type GuestConfig \} from '.\/config';/,"class GuestError extends Error { constructor(status,code){super(code);this.status=status;} }");
 const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const {guestTransaction}=await import('data:text/javascript;base64,'+Buffer.from(js+'\n//'+Math.random()).toString('base64'));
 delete globalThis.__earvinsMockPool;
 return {pools,tx:fn=>guestTransaction({},fn),guestTransaction};
}
test('success releases and ends request pool',async()=>{const f=await fixture();assert.equal(await f.tx(async()=>42),42);assert.equal(f.pools[0].releases,1);assert.equal(f.pools[0].ended,true);});
test('connection and query failures end the pool and admission recovers',async()=>{for(const mode of ['connect','ok']){const f=await fixture(mode);for(let i=0;i<6;i++)await assert.rejects(f.tx(db=>db.query('FAIL')));assert.ok(f.pools.every(p=>p.ended));}});
test('four simultaneous transactions admitted, fifth rejected without opening connection',async()=>{const f=await fixture();const releases=[];const jobs=Array.from({length:4},()=>f.tx(()=>new Promise(resolve=>releases.push(resolve))));while(releases.length<4)await new Promise(r=>setTimeout(r,1));await assert.rejects(f.tx(async()=>0),e=>e.status===503);assert.equal(f.pools.length,4);releases.forEach(r=>r(1));await Promise.all(jobs);await f.tx(async()=>2);assert.ok(f.pools.every(p=>p.ended&&p.releases===1));});
test('abort destroys in-flight connection, ends pool and releases admission',async()=>{const f=await fixture();const abort=new AbortController();const job=f.guestTransaction({},db=>db.query('WAIT'),abort.signal);await new Promise(r=>setTimeout(r,10));abort.abort();await assert.rejects(job);assert.equal(f.pools[0].releases,1);assert.equal(f.pools[0].ended,true);await f.tx(async()=>1);});
test('already aborted request never opens a pool',async()=>{const f=await fixture();const abort=new AbortController();abort.abort();await assert.rejects(f.guestTransaction({},async()=>0,abort.signal));assert.equal(f.pools.length,0);});
test('unexpected executables, table grants, role membership, disabled and privileged logins remain denied',async()=>{for(const overrides of [{functions:['private.create_guest_session','private.place_order','private.read_guest_order','public.unexpected']},{table_grants:1},{extra_roles:1},{login_enabled:false},{elevated:true}]){const f=await fixture('ok',overrides);await assert.rejects(f.tx(async()=>{throw Error('must not reach workflow');}),e=>e.status===503);assert(f.pools[0].ended);}});
test('ten-second request deadline destroys stalled query and recovers admission',{timeout:15000},async()=>{const f=await fixture();await assert.rejects(f.tx(db=>db.query('WAIT')));assert.equal(f.pools[0].releases,1);assert.equal(f.pools[0].ended,true);await f.tx(async()=>1);});
