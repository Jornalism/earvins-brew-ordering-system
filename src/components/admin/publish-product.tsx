'use client';
import {useEffect,useRef,useState} from 'react';
import {adminRequest} from '@/lib/admin/client-request';
type Draft={id:string;name:string;updated_at:string;price_revision:number;price_is_approved:boolean;price_is_test_placeholder:boolean;is_archived:boolean};
export function PublishProduct({product,onPublished,onClose}:{product:Draft;onPublished:()=>Promise<void>;onClose:()=>void}){
 const [reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[committed,setCommitted]=useState(false),[error,setError]=useState('');
 const inFlight=useRef(false);
 const form=useRef<HTMLFormElement>(null);
 useEffect(()=>{form.current?.scrollIntoView({block:'start'});form.current?.querySelector('input')?.focus({preventScroll:true});},[product.id]);
 const eligible=product.price_is_approved&&!product.price_is_test_placeholder&&!product.is_archived;
 return <form ref={form} className="admin-editor" aria-label={`Publish ${product.name}`} onSubmit={async e=>{
  e.preventDefault();if(inFlight.current||committed||!eligible||!confirmed)return;inFlight.current=true;setBusy(true);setError('');
  try{await adminRequest('publish-product',{id:product.id,expectedUpdatedAt:product.updated_at,expectedPriceRevision:product.price_revision,reason,confirmPublication:true});setCommitted(true);try{await onPublished();}catch{throw Error('Publication succeeded, but refresh failed. Close and refresh products; do not submit again.');}}
  catch(e){setError((e as Error).message);}finally{inFlight.current=false;setBusy(false);}
 }}>
 <h2>Publish {product.name}</h2><p className="admin-help">Publication makes an approved draft eligible for the customer catalog. It does not approve prices, enable availability or activate checkout. A valid uploaded product image is required.</p>
 {!eligible&&<p role="alert">Confirm the complete selling-price set in Edit and save it before publication. Archived products cannot be published.</p>}
 <fieldset disabled={busy}><label>Publication reason<input required minLength={10} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <label className="admin-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed this product, its approved prices, options and image for publication.</label>
 <div className="admin-actions"><button className="admin-button" disabled={committed||!eligible||!confirmed}>Publish reviewed draft</button><button type="button" className="admin-button secondary" onClick={onClose}>{committed?'Close':'Cancel'}</button></div></fieldset>
 {error&&<p role="alert" className="admin-error">{error}</p>}
 </form>;
}
