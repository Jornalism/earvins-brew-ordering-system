'use client';
import {useEffect,useRef,useState} from 'react';
import Image from 'next/image';
import {adminRequest as api} from '@/lib/admin/client-request';
import type {CatalogSection} from '@/lib/menu-sections';
type Size={label:string;price:string;active:boolean};
type Sweetness={label:string;active:boolean};
type Payload={name:string;description:string;categoryId:string;sectionId:string;basePrice:number;imageAlt:string;sizes:{label:string;price:number;active:boolean}[];sweetness:Sweetness[]};
const pendingKey='earvins-local-product-creation-request';
export function CreateProductDraft({categories,sections,onCreated,onClose}:{categories:{id:string;name:string;is_active?:boolean}[];sections:CatalogSection[];onCreated:(name:string)=>Promise<void>;onClose:()=>void}){
 const root=useRef<HTMLFormElement>(null),key=useRef(''),inFlight=useRef(false);
 const [name,setName]=useState(''),[description,setDescription]=useState(''),[categoryId,setCategory]=useState(''),[sectionId,setSection]=useState(''),[price,setPrice]=useState(''),[sizes,setSizes]=useState<Size[]>([]),[sweetness,setSweetness]=useState<Sweetness[]>([]),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(''),[busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[created,setCreated]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{root.current?.scrollIntoView({block:'start',behavior:'instant'});root.current?.querySelector<HTMLInputElement>('input')?.focus({preventScroll:true});},[]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 async function resume(id:string){
  if(inFlight.current)return;inFlight.current=true;key.current=id;setLocked(true);setBusy(true);setError('');try{
   const result=await api('product-creation?requestId='+encodeURIComponent(id))as{payload:Payload};const p=result.payload;
   key.current=id;setName(p.name);setDescription(p.description);setCategory(p.categoryId);setSection(p.sectionId);setPrice(String(p.basePrice));setSizes(p.sizes.map(s=>({...s,price:String(s.price)})));setSweetness(p.sweetness);setLocked(true);setCreated(true);setNotice('Draft recovered. Choose the same photo to finish or retry its upload. It is not published.');
  }catch{setError('Could not verify the previous save. Refresh Product Management before starting another draft. No new product was requested.');}finally{inFlight.current=false;setBusy(false);}
 }
 useEffect(()=>{let id:string|null=null;try{id=sessionStorage.getItem(pendingKey);}catch{}if(id)queueMicrotask(()=>void resume(id));
 // Recover only an opaque ID; private product metadata/files never enter browser storage.
 },[]);
 async function save(){
  if(inFlight.current)return;
  if(!file){setError('Choose a WebP image, maximum 1 MiB.');return;}
  if(file.type!=='image/webp'||file.size>1048576||!file.size){setError('Choose a valid WebP image, maximum 1 MiB.');return;}
  const payload:Payload={name:name.trim(),description,categoryId,sectionId,basePrice:Number(price),imageAlt:name.trim(),sizes:sizes.map(s=>({...s,label:s.label.trim(),price:Number(s.price)})),sweetness:sweetness.map(s=>({...s,label:s.label.trim()}))};
  const labels=[payload.sizes,payload.sweetness];if(labels.some(rows=>new Set(rows.map(o=>o.label.toLowerCase())).size!==rows.length)){setError('Option labels must be unique.');return;}
  inFlight.current=true;setBusy(true);setError('');setLocked(true);setNotice('Saving private draft…');
  try{
   if(!key.current)key.current=crypto.randomUUID();try{sessionStorage.setItem(pendingKey,key.current);}catch{}
   if(!created){await api('create-product',{requestId:key.current,payload});setCreated(true);}
   setNotice('Draft saved. Validating and uploading its private photo…');
   const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
   await api('product-initial-image',{requestId:key.current,bytes:btoa(binary)});
   await onCreated(payload.name);
   try{sessionStorage.removeItem(pendingKey);}catch{}
  }catch(e){setError((e as Error).message+' Retry with the same form; a saved draft is retained privately, not duplicated.');setNotice('Creation does not publish or approve prices.');}finally{inFlight.current=false;setBusy(false);}
 }
 return <form ref={root} className="admin-editor admin-create-draft" aria-label="Add product draft" onSubmit={e=>{e.preventDefault();void save();}}>
  <h2>Add Product</h2><p className="admin-help">Developer-only draft. It stays unpublished, unavailable and price-unapproved. Publication requires separate review.</p>
  <fieldset disabled={busy||locked}><legend className="sr-only">New product details</legend><div className="draft-fields">
   <label>Product name<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
   <label>Main category<select required value={categoryId} onChange={e=>setCategory(e.target.value)}><option value="">Choose category</option>{categories.filter(c=>c.is_active!==false).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>Menu section<select required value={sectionId} onChange={e=>setSection(e.target.value)}><option value="">Choose menu section</option>{sections.filter(s=>s.is_active).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label>Base price (₱)<input required type="number" min="0" max="1000000" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
  </div><label>Description<textarea maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
  <fieldset><legend>Size options</legend>{sizes.map((s,i)=><div className="draft-option" key={i}><label>Size label<input required maxLength={80} value={s.label} onChange={e=>setSizes(rows=>rows.map((r,n)=>n===i?{...r,label:e.target.value}:r))}/></label><label>Size price (₱)<input required type="number" min="0" max="1000000" step="0.01" value={s.price} onChange={e=>setSizes(rows=>rows.map((r,n)=>n===i?{...r,price:e.target.value}:r))}/></label><label className="admin-check"><input type="checkbox" checked={s.active} onChange={e=>setSizes(rows=>rows.map((r,n)=>n===i?{...r,active:e.target.checked}:r))}/>Active</label><button type="button" className="admin-button secondary" onClick={()=>setSizes(rows=>rows.filter((_,n)=>n!==i))}>Remove size {i+1}</button></div>)}<button type="button" className="admin-button secondary" disabled={sizes.length>=50} onClick={()=>setSizes(rows=>[...rows,{label:'',price:'',active:true}])}>Add size option</button></fieldset>
  <fieldset><legend>Sweetness options</legend>{sweetness.map((s,i)=><div className="draft-option" key={i}><label>Sweetness label<input required maxLength={80} value={s.label} onChange={e=>setSweetness(rows=>rows.map((r,n)=>n===i?{...r,label:e.target.value}:r))}/></label><label className="admin-check"><input type="checkbox" checked={s.active} onChange={e=>setSweetness(rows=>rows.map((r,n)=>n===i?{...r,active:e.target.checked}:r))}/>Active</label><button type="button" className="admin-button secondary" onClick={()=>setSweetness(rows=>rows.filter((_,n)=>n!==i))}>Remove sweetness {i+1}</button></div>)}<button type="button" className="admin-button secondary" disabled={sweetness.length>=50} onClick={()=>setSweetness(rows=>[...rows,{label:'',active:true}])}>Add sweetness option</button></fieldset>
  </fieldset>
  <label>Product image (WebP, maximum 1 MiB)<input required disabled={busy} type="file" accept="image/webp" onChange={e=>{const chosen=e.target.files?.[0]||null;setFile(chosen);setPreview(chosen?URL.createObjectURL(chosen):'');setError('');}}/></label>
  {preview&&<Image className="draft-image-preview" src={preview} width={120} height={120} unoptimized alt="New product photo preview"/>}
  {notice&&<p role="status" className="admin-help">{notice}</p>}{error&&<p role="alert" className="admin-error">{error}</p>}
  <div className="admin-actions"><button disabled={busy} type="submit" className="admin-button">{busy?'Saving…':created?'Retry image upload':'Save Draft'}</button><button disabled={busy} type="button" className="admin-button secondary" onClick={onClose}>Cancel</button>{locked&&!busy&&<><button type="button" className="admin-button secondary" onClick={()=>void resume(key.current)}>Check saved request</button><button type="button" className="admin-button secondary" onClick={()=>{if(!confirm('Any saved draft remains private. Check Product Management first. Start a separate draft request without deleting the previous record?'))return;try{sessionStorage.removeItem(pendingKey);}catch{}key.current='';setCreated(false);setLocked(false);setError('');setNotice('Separate draft request. Existing drafts are not deleted.');}}>Start separate draft</button></>}</div>
  {locked&&<p className="admin-help">Details are locked to this retry key. Any saved record remains a private draft if you cancel. Edit it later in Product Management.</p>}
 </form>;
}
