'use client';
import {useEffect,useRef,useState} from 'react';
import Image from 'next/image';
import {money} from '@/lib/menu';
import {serializeSelectorPairs} from '@/lib/admin/selector-pairs';
export type EditableOption={id:string;label:string;price?:number;is_active:boolean};
type SelectorPairRow={size_option_id:string;kind:'flavor'|'temperature';flavor_option_id:string|null;temperature_option_id:string|null;is_active:boolean};
export type EditableProduct={product_flavor_options?:{id:string;label:string;is_active:boolean}[];product_temperature_options?:{id:string;label:string;is_active:boolean}[];product_size_selector_choices?:SelectorPairRow[];id:string;name:string;description:string;category_id:string;menu_section_id?:string|null;base_price:number;updated_at:string;is_available:boolean;is_archived:boolean;price_is_approved:boolean;price_is_test_placeholder:boolean;price_revision:number;product_sizes:EditableOption[];product_sweetness_options:EditableOption[]};
type Api=(path:string,body?:unknown)=>Promise<{product?:EditableProduct;products?:EditableProduct[]}>;
export function AtomicProductEditor({product,categories,sections,api,onSaved,onClose,canManageSelectors=false}:{product:EditableProduct;categories:{id:string;name:string}[];sections:{id:string;name:string;is_active?:boolean}[];api:Api;onSaved:()=>Promise<void>;onClose:()=>void;canManageSelectors?:boolean}){
 const [draft,setDraft]=useState(()=>structuredClone(product)),[confirmPrices,setConfirmPrices]=useState(false),[reason,setReason]=useState(''),[error,setError]=useState(''),[success,setSuccess]=useState(''),[busy,setBusy]=useState(false),[imageVersion,setImageVersion]=useState(0);
 const inFlight=useRef(false);
 const form=useRef<HTMLFormElement>(null),nameInput=useRef<HTMLInputElement>(null);
 useEffect(()=>{form.current?.scrollIntoView({block:'start',behavior:'instant'});nameInput.current?.focus({preventScroll:true});},[]);
 function change(next:EditableProduct){setDraft(next);setConfirmPrices(false);setSuccess('');}
 function option(kind:'product_sizes'|'product_sweetness_options',i:number,fields:Partial<EditableOption>){change({...draft,[kind]:draft[kind].map((o,n)=>n===i?{...o,...fields}:o)});}
 async function save(){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError('');setSuccess('');try{
  const data=await api('save-product',{id:draft.id,expectedUpdatedAt:draft.updated_at,details:{name:draft.name,description:draft.description,category_id:draft.category_id,base_price:Number(draft.base_price),is_available:draft.is_available,is_archived:draft.is_archived},
   ...(canManageSelectors&&(draft.product_size_selector_choices?.length||draft.product_flavor_options?.length||draft.product_temperature_options?.length)?{selectorPairs:serializeSelectorPairs(draft.product_size_selector_choices||[])}:{}),
   sizes:draft.product_sizes.map(s=>({id:s.id||null,label:s.label.trim(),price:Number(s.price),is_active:s.is_active})),sweetness:draft.product_sweetness_options.map(s=>({id:s.id||null,label:s.label.trim(),is_active:s.is_active})),
   sectionId:draft.menu_section_id??null,confirmPrices,confirmedPrices:confirmPrices?{base_price:Number(draft.base_price),sizes:Object.fromEntries(draft.product_sizes.filter(s=>s.is_active).map(s=>[s.label.trim(),Number(s.price)]))}:null,reason:confirmPrices?reason:null});
  if(!data.product)throw Error('Save response unavailable. Reload before retrying.');setDraft(data.product);setConfirmPrices(false);setReason('');setSuccess(confirmPrices?'Product saved. Selling prices confirmed.':'Product saved.');
  await onSaved().catch(()=>setError('Saved successfully, but the product list could not refresh. Use Refresh products.'));
 }catch(e){setError((e as Error).message);}finally{inFlight.current=false;setBusy(false);}}
 return <form ref={form} className="admin-editor" aria-label="Edit product" aria-busy={busy} onSubmit={e=>{e.preventDefault();if(!busy)void save();}} style={{scrollMarginTop:16}}>
 <h2>Edit Product</h2><fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
 <div className="admin-form-grid">
  <label>Product name<input ref={nameInput} required maxLength={160} value={draft.name} onChange={e=>change({...draft,name:e.target.value})}/></label>
  <label>Category<select value={draft.category_id} onChange={e=>change({...draft,category_id:e.target.value})}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
  <label>Menu section<select value={draft.menu_section_id??''} onChange={e=>change({...draft,menu_section_id:e.target.value||null})}><option value="">Unassigned</option>{sections.filter(s=>s.is_active!==false||s.id===draft.menu_section_id).map(s=><option key={s.id} value={s.id}>{s.name}{s.is_active===false?' (inactive)':''}</option>)}</select></label>
  <label className="wide">Description<textarea maxLength={2000} value={draft.description} onChange={e=>change({...draft,description:e.target.value})}/></label>
  <label>Price (₱)<input required type="number" min="0" max="1000000" step="0.01" value={draft.base_price} onChange={e=>change({...draft,base_price:e.target.valueAsNumber})}/></label>
  <label className="admin-check"><input type="checkbox" checked={draft.is_available} onChange={e=>change({...draft,is_available:e.target.checked})}/>Available</label>
  <label>Replace image (WebP, maximum 1 MiB)<input type="file" accept="image/webp" onChange={async e=>{
   const file=e.target.files?.[0];if(!file)return;setError('');setSuccess('');if(file.type!=='image/webp'||file.size>1048576){setError('Choose a WebP image no larger than 1 MiB.');return;}
   if(inFlight.current)return;inFlight.current=true;setBusy(true);try{const bytes=new Uint8Array(await file.arrayBuffer());let raw='';for(const byte of bytes)raw+=String.fromCharCode(byte);await api('image',{id:draft.id,bytes:btoa(raw)});setImageVersion(v=>v+1);setSuccess('Image replaced.');await onSaved();}catch(e){setError((e as Error).message);}finally{inFlight.current=false;setBusy(false);}
  }}/></label>
  <Image src={`/api/admin/image?id=${draft.id}&v=${imageVersion}`} alt="Product image preview" width={80} height={80} unoptimized/>
 </div>
 {draft.product_size_selector_choices&&<fieldset disabled={!canManageSelectors}><legend>Allowed size and selector combinations</legend><p>New sizes must first be saved inactive to obtain their database ID. Configure allowed choices before activation. Choices have no surcharge.</p>{draft.product_sizes.filter(s=>s.id).flatMap(size=>(['flavor','temperature'] as const).flatMap(kind=>(draft[kind==='flavor'?'product_flavor_options':'product_temperature_options']||[]).filter(c=>c.is_active).map(c=>{const key=kind==='flavor'?'flavor_option_id':'temperature_option_id';const pair=draft.product_size_selector_choices?.find(p=>p.size_option_id===size.id&&p.kind===kind&&p[key]===c.id);return <label key={size.id+kind+c.id}><input type="checkbox" checked={pair?.is_active===true} onChange={e=>{const next=(draft.product_size_selector_choices||[]).filter(p=>!(p.size_option_id===size.id&&p.kind===kind&&p[key]===c.id));change({...draft,product_size_selector_choices:[...next,{size_option_id:size.id,kind,flavor_option_id:kind==='flavor'?c.id:null,temperature_option_id:kind==='temperature'?c.id:null,is_active:e.target.checked}]});}}/>{size.label} · {kind}: {c.label}</label>})))}</fieldset>}
 {(['product_sizes','product_sweetness_options']as const).map(kind=><fieldset key={kind}><legend>{kind==='product_sizes'?'Size options':'Sweetness preferences'}</legend>
  {draft[kind].map((o,i)=><div className="size-editor" key={o.id||`new-${i}`}><label>Label<input required maxLength={80} value={o.label} onChange={e=>option(kind,i,{label:e.target.value})}/></label>
   {kind==='product_sizes'&&<label>Size price (₱)<input required type="number" min="0" max="1000000" step="0.01" value={o.price??0} onChange={e=>option(kind,i,{price:e.target.valueAsNumber})}/></label>}
   <label className="admin-check"><input type="checkbox" checked={o.is_active} onChange={e=>option(kind,i,{is_active:e.target.checked})}/>Active</label>
   {!o.id&&<button type="button" className="admin-button secondary" onClick={()=>change({...draft,[kind]:draft[kind].filter((_,n)=>n!==i)})}>Remove unsaved option</button>}
  </div>)}
  <button type="button" className="admin-button secondary" onClick={()=>change({...draft,[kind]:[...draft[kind],{id:'',label:'',is_active:!draft.product_size_selector_choices?.length,...(kind==='product_sizes'?{price:Number(draft.base_price)}:{})}]})}>Add {kind==='product_sizes'?'size':'sweetness'} option</button>
 </fieldset>)}
 <p className="admin-help">Product details and options save together. Size prices are full unit prices. Image replacements save separately.</p>
 <label className="admin-check"><input type="checkbox" checked={confirmPrices} onChange={e=>setConfirmPrices(e.target.checked)}/>I confirm the base price and every active size price below are actual selling prices.</label>
 <p className="admin-help">Base: {money(Number(draft.base_price))}{draft.product_sizes.filter(s=>s.is_active).map((s,i)=><span key={s.id||i}> · {s.label||'Unnamed size'}: {money(Number(s.price))}</span>)}</p>
 {confirmPrices&&<label>Price confirmation reason<input required minLength={10} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
 <div className="admin-actions"><button type="submit" className="admin-button">{busy?'Saving…':'Save product'}</button><button type="button" className="admin-button secondary" onClick={onClose}>Cancel editing</button>
 <button type="button" className="admin-button secondary" onClick={async()=>{if(inFlight.current)return;if(!window.confirm('Discard unsaved changes and reload this product?'))return;inFlight.current=true;setBusy(true);try{const data=await api('catalog'),fresh=data.products?.find(p=>p.id===draft.id);if(!fresh)throw Error('Product unavailable.');setDraft(fresh);setConfirmPrices(false);setError('');setSuccess('Product reloaded.');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>Reload product</button></div>
 </fieldset>{success&&<p className="admin-help" role="status">{success}</p>}{error&&<p className="admin-error" role="alert">{error}</p>}
 </form>;
}
