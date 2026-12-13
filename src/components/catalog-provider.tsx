'use client';
import {createContext,useContext,useState,useEffect,useCallback,useRef,type ReactNode} from 'react';
import {products as originals,type Product} from '@/lib/menu';
import {useLocalDemo} from '@/lib/use-local-demo';
import {useLiveCustomer} from './customer-mode';
import {customerRequest} from '@/lib/live-customer';
import {usePathname,useSearchParams} from 'next/navigation';
import type {CatalogSection} from '@/lib/menu-sections';
export type CafeTable={number:number;seats:number;location:string;active:boolean};
type Catalog={products:Product[];tables:CafeTable[]};
const initial:Catalog={products:originals,tables:[1,2,3,4,5].map(number=>({number,seats:number%2?4:2,location:number<4?'Indoor':'Outdoor',active:true}))};
const valid=(v:unknown):v is Catalog=>!!v&&typeof v==='object'&&Array.isArray((v as Catalog).products)&&Array.isArray((v as Catalog).tables);
type Store=Catalog & {sections?:CatalogSection[];ready:boolean;storageError:string;table:number;tableActive:boolean;tablePending?:boolean;selectTable:(n:number)=>void;updateProduct:(p:Product)=>void;saveTable:(t:CafeTable)=>void;live?:boolean;presentationOnly?:boolean;localDemo?:{csrf:string;epoch:string};tableQr?:string;refresh?:()=>Promise<void>};
const Context=createContext<Store|null>(null);
export function CatalogProvider({children}:{children:ReactNode}){const live=useLiveCustomer(),pathname=usePathname();return live?<LiveCatalogProvider>{children}</LiveCatalogProvider>:pathname.startsWith('/admin')?<DemoCatalogProvider>{children}</DemoCatalogProvider>:<LocalFullMenuProvider>{children}</LocalFullMenuProvider>;}
// Fixed owner-reviewed customer presentation; historical editable demo storage is untouched.
function LocalFullMenuProvider({children}:{children:ReactNode}){
 const [catalog,setCatalog]=useState<{products:Product[];sections:CatalogSection[]}>({products:[],sections:[]});
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[table,setTable]=useState(1),[localDemo,setLocalDemo]=useState<{csrf:string;epoch:string}|undefined>();
 const selectDemoTable=useCallback((n:number)=>{if(Number.isInteger(n)&&n>=1&&n<=8)setTable(n);},[]);
 useEffect(()=>{const controller=new AbortController();let active=true;void (async()=>{try{
  const response=await fetch('/api/local-full-menu',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
  if(!response.ok)throw Error();const data=await response.json();
  if(data.scope!=='OWNER_APPROVED_LOCAL_PRESENTATION_ONLY'||data.checkoutEnabled!==false||data.products?.length!==88||data.sections?.length!==14)throw Error();
  if(active){setCatalog({products:data.products,sections:data.sections});if(data.localDemo?.csrf&&data.localDemo?.epoch){setLocalDemo(data.localDemo);const requested=Number(new URLSearchParams(location.search).get('table'));if(Number.isInteger(requested)&&requested>=1&&requested<=8)setTable(requested);}setReady(true);}
 }catch{if(active){setError('Local approved menu is unavailable. Checkout remains disabled.');setReady(true);}}})();return()=>{active=false;controller.abort();};},[]);
 return <Context.Provider value={{...catalog,tables:[],ready,storageError:error,table:localDemo?table:0,tableActive:true,presentationOnly:true,localDemo,selectTable:localDemo?selectDemoTable:()=>{},updateProduct:()=>{},saveTable:()=>{}}}>{localDemo&&<p role="note" className="demo-note" style={{background:'#471013',color:'white',fontWeight:600}}>LOCAL DEMO — NO REAL ORDERS · Sample data only</p>}{children}</Context.Provider>;
}
function DemoCatalogProvider({children}:{children:ReactNode}){const {state,ready,update,storageError}=useLocalDemo('earvins-catalog-demo-v1',initial,valid);const [table,setTable]=useState(5);useEffect(()=>{let saved=5;try{saved=Number(new URLSearchParams(window.location.search).get('table')||sessionStorage.getItem('earvins-demo-table')||5)}catch{}if(Number.isInteger(saved)&&saved>0)queueMicrotask(()=>setTable(saved))},[]);const selectTable=useCallback((number:number)=>{setTable(number);try{sessionStorage.setItem('earvins-demo-table',String(number))}catch{}},[]);const updateProduct=(p:Product)=>update(s=>({...s,products:s.products.map(x=>x.id===p.id?p:x)}));const saveTable=(t:CafeTable)=>update(s=>({...s,tables:s.tables.some(x=>x.number===t.number)?s.tables.map(x=>x.number===t.number?t:x):[...s.tables,t]}));return <Context.Provider value={{...state,ready,storageError,table,tableActive:state.tables.some(t=>t.number===table&&t.active),selectTable,updateProduct,saveTable}}>{children}</Context.Provider>}
function LiveCatalogProvider({children}:{children:ReactNode}){
 const [sections,setSections]=useState<CatalogSection[]>([]);
 const requestedQr=useSearchParams().get('qr');
 const [products,setProducts]=useState<Product[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(''),[table,setTable]=useState(0),[tableQr,setQr]=useState(''),[tableActive,setActive]=useState(false);
 const [validating,setValidating]=useState(true);
 const snapshot=useRef({etag:'',checked:0,retryAt:0}),pending=useRef<Promise<void>|null>(null);
 const refresh=useCallback(async(force=true)=>{
  if(pending.current)return pending.current;
  if(Date.now()<snapshot.current.retryAt)return;
  if(!force&&Date.now()-snapshot.current.checked<10000)return;
  const task=(async()=>{try{
   const r=await fetch('/api/catalog',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000),headers:snapshot.current.etag?{'If-None-Match':snapshot.current.etag}:{}});
   if(r.status!==304){if(!r.ok){snapshot.current.retryAt=Date.now()+Math.max(5000,Math.min(300000,(Number(r.headers.get('retry-after'))||0)*1000));throw Error();}const data=await r.json();if(!Array.isArray(data.products)||!Array.isArray(data.sections))throw Error();setProducts(data.products);setSections(data.sections);snapshot.current.etag=r.headers.get('etag')||'';}
   else if(!snapshot.current.etag)throw Error();
   snapshot.current.checked=Date.now();snapshot.current.retryAt=0;setError('');
  }catch{snapshot.current.retryAt=Math.max(snapshot.current.retryAt,Date.now()+5000);setError('Unable to load the menu. Please reconnect and try again.');}finally{setReady(true);}})();
  pending.current=task;try{await task;}finally{pending.current=null;}
 },[]);
 useEffect(()=>{
  let stopped=false,tablePending=false,lastTable=0,lastQr='',tableRetryAt=0;
  const readQr=()=>{try{return new URLSearchParams(location.search).get('qr')||sessionStorage.getItem('earvins-live-table-qr')||'';}catch{return '';}};
  const load=async(force=false)=>{
   if(document.hidden||!navigator.onLine){if(!stopped){setActive(false);setValidating(false);if(!navigator.onLine){setReady(true);setError('You are offline. Reconnect to load the menu and check current availability.');}}return;}
   await refresh(force);const qr=readQr();
   if(stopped)return;
   if(!qr){setActive(false);setValidating(false);return;}
   if(tablePending||Date.now()<tableRetryAt||(!force&&qr===lastQr&&Date.now()-lastTable<30000))return;
   tablePending=true;setValidating(true);setActive(false);
   try{const t=await customerRequest('/api/table',{method:'POST',signal:AbortSignal.timeout(8000),body:JSON.stringify({tableQr:qr})});if(!stopped&&navigator.onLine&&readQr()===qr){setTable(t.number);setQr(qr);setActive(true);lastTable=Date.now();lastQr=qr;tableRetryAt=0;try{sessionStorage.setItem('earvins-live-table-qr',qr);}catch{}}}catch(e){tableRetryAt=Date.now()+Math.max(5000,(e as {retryAfter?:number}).retryAfter||0);if(!stopped)setActive(false);}finally{tablePending=false;if(!stopped){setValidating(false);if(navigator.onLine&&readQr()!==qr)void load(true);}}
  };
  const focus=()=>void load(),online=()=>void load(true),offline=()=>{setActive(false);setValidating(false);},visible=()=>{if(!document.hidden)void load();};
  void load();const timer=setInterval(()=>{const browsing=location.pathname==='/menu'||location.pathname==='/cart'||location.pathname.startsWith('/product/');if(browsing&&!document.hidden&&navigator.onLine)void load();},30000);
  window.addEventListener('online',online);window.addEventListener('offline',offline);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',visible);
  return()=>{stopped=true;clearInterval(timer);window.removeEventListener('online',online);window.removeEventListener('offline',offline);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',visible);};
 },[refresh,requestedQr]);
 // A client-side URL change must fail closed in the render before the effect
 // starts; never let the previous table authorize an Add for a different QR.
 const active=tableActive&&(!requestedQr||requestedQr===tableQr);
 return <Context.Provider value={{products,sections,tables:active?[{number:table,seats:0,location:'',active:true}]:[],ready,storageError:error,table,tableQr,tableActive:active,tablePending:validating,live:true,refresh,selectTable:()=>{},updateProduct:()=>{},saveTable:()=>{}}}>{children}</Context.Provider>;
}
export function useCatalog(){const v=useContext(Context);if(!v)throw new Error('CatalogProvider missing');return v;}
export const productImage=(p:Product)=>p.image.startsWith('data:image/')||p.image.startsWith('/')?p.image:`/images/products/${p.image}`;
