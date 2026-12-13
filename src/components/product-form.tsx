'use client';
import {initialSelector,selectorError,selectionValidationMessage} from '@/lib/product-selectors';
import {useState,useEffect,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {money,type Product} from '@/lib/menu';
import {useOrder,type CartItem} from './order-provider';
import {PageBar,Quantity,EmptyState} from './ui';
import {instructionExamples} from '@/lib/special-instructions';
import {useCatalog} from './catalog-provider';
import {localDemoId} from '@/lib/local-demo-id';
export function ProductForm({product}:{product:Product}){const {cart,ready}=useOrder();const [editId,setEditId]=useState<string|null|undefined>(undefined);useEffect(()=>{queueMicrotask(()=>setEditId(new URLSearchParams(window.location.search).get('edit')))},[]);if(!ready||editId===undefined)return <p className="loading">Loading your selections…</p>;const item=editId?cart.find(x=>x.id===editId&&x.productId===product.id):undefined;if(editId&&!item)return <EmptyState title="Item no longer in your cart">Choose a product from the menu to add it again.</EmptyState>;return <Customization key={item?.id||product.id} product={product} item={item}/>}
function Customization({product,item}:{product:Product;item?:CartItem}){
 const router=useRouter();const {saveItem,pending,storageError}=useOrder();const catalog=useCatalog();const submitted=useRef(false);
 const customizationBlocked=!!catalog.presentationOnly&&!!product.customizationBlocked;
 const tableBlocked=!!catalog.live&&(!!catalog.tablePending||!catalog.tableActive);
 const [flavorOptionId,setFlavor]=useState(item?.flavorOptionId||initialSelector(product,'flavor'));
 const [temperatureOptionId,setTemperature]=useState(item?.temperatureOptionId||initialSelector(product,'temperature'));
 const flavor=product.flavorOptions?.find(x=>x.id===flavorOptionId)?.label||'',temperature=product.temperatureOptions?.find(x=>x.id===temperatureOptionId)?.label||'';
 const [size,setSize]=useState(item?.size||product.sizes?.[0]?.label||'');
 const choices=product.sweetnessOptions?.map(s=>s.label)||(product.sweetness?['Original','Less Sweet','Sweeter']:[]);
 const [sweetness,setSweetness]=useState(item?.sweetness||choices[0]||'');const [note,setNote]=useState(item?.note||'');const [quantity,setQuantity]=useState(item?.quantity||1);
 const price=product.sizes?.find(s=>s.label===size)?.price??product.price;
 const selectedSizeId=product.sizes?.find(s=>s.label===size)?.id;
 const selectorIssue=selectorError(product,{sizeOptionId:selectedSizeId,flavorOptionId:flavorOptionId||undefined,temperatureOptionId:temperatureOptionId||undefined,flavor,temperature,optionRevision:product.optionRevision});
 const validationMessage=selectionValidationMessage(selectorIssue,!product.sizes?.length||product.sizes.some(s=>s.label===size),!choices.length||choices.includes(sweetness));
 const validSelections=!validationMessage;
 return <><PageBar title={product.name} back={item?'/cart':'/menu'}/><form className="content customization" onSubmit={e=>{e.preventDefault();if(submitted.current||customizationBlocked||tableBlocked||product.soldOut||product.archived||pending||!validSelections)return;submitted.current=true;const saved=saveItem({id:item?.id||(catalog.localDemo?localDemoId():crypto.randomUUID()),productId:product.id,name:product.name,size,sweetness,note:catalog.localDemo?'':note.trim(),quantity,price,flavor,temperature,flavorOptionId:flavorOptionId||undefined,temperatureOptionId:temperatureOptionId||undefined,optionRevision:product.optionRevision,sizeOptionId:product.sizes?.find(s=>s.label===size)?.id,sweetnessOptionId:product.sweetnessOptions?.find(s=>s.label===sweetness)?.id});if(saved)router.push('/cart');else submitted.current=false;}}>
 {catalog.presentationOnly&&product.presentationNote&&<p role="status">{product.presentationNote}</p>}
 {!!product.sizes?.length&&<fieldset><legend>Size</legend>{product.sizes.map(s=><label className="radio-row" key={s.label}><span><input type="radio" required name="size" checked={size===s.label} onChange={()=>setSize(s.label)}/>{s.label}</span><span>{money(s.price)}</span></label>)}</fieldset>}
 {(['flavor','temperature'] as const).map(kind=>product.selectionRules?.[`${kind}Required`]&&<fieldset key={kind}><legend>{kind==='flavor'?'Flavor':'Temperature'} (required)</legend>{(product[`${kind}Options`]||[]).filter(o=>o.isActive!==false).map(o=><label className="radio-row" key={o.id}><span><input type="radio" required name={kind} checked={(kind==='flavor'?flavorOptionId:temperatureOptionId)===o.id} onChange={()=>kind==='flavor'?setFlavor(o.id):setTemperature(o.id)}/>{o.label}</span><span>No extra charge</span></label>)}</fieldset>)}
 {!!choices.length&&<fieldset><legend>Sweetness preference:</legend>{choices.map(s=><label className="radio-row" key={s}><span><input type="radio" required name="sweetness" checked={sweetness===s} onChange={()=>setSweetness(s)}/>{s}</span></label>)}</fieldset>}
 {validationMessage&&<p role="alert">{validationMessage}</p>}
 {tableBlocked&&<p role="status">{catalog.tablePending?'Validating your table…':'Please reconnect or scan an active table QR to add items. Your cart is preserved.'}</p>}
 {storageError&&<p role="alert">{storageError}</p>}
 <div className="form-section"><label htmlFor="note">{catalog.localDemo?'Local demo: no personal information or free-text notes':'Special instructions (optional)'}</label><textarea id="note" disabled={!!catalog.localDemo} maxLength={250} value={note} onChange={e=>setNote(e.target.value)} placeholder={instructionExamples[product.category]} rows={3}/></div><div className="quantity-row"><span>Quantity</span><Quantity value={quantity} onChange={setQuantity}/></div><div className="form-bottom"><div className="total"><span>Total:</span><strong>{money(price*quantity)}</strong></div><button className="button neutral" disabled={customizationBlocked||tableBlocked||product.soldOut||product.archived||pending||!validSelections} type="submit">{product.soldOut?'Sold Out':item?'Save changes':'Add to cart'}</button></div></form></>;
}
