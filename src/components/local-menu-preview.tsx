'use client';
import {useState} from 'react';
import Image from 'next/image';
import type {PreviewProduct} from '@/lib/local-menu-preview';

export function LocalMenuPreview({categories,products}:{categories:string[];products:PreviewProduct[]}){
  const [category,setCategory]=useState(categories[0]);
  const visible=products.filter(p=>p.category===category);
  return <>
    <div className="menu-toolbar"><span className="table-indicator">Table 5 <small>(preview only)</small></span><button className="cart-link" disabled aria-label="Cart disabled in preview"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 3h3l3 13h11l3-10H6M9 20h.01M18 20h.01"/></svg><span className="cart-count">0</span></button></div>
    <nav className="categories" aria-label="Preview categories">{categories.map(c=><button key={c} aria-pressed={category===c} onFocus={e=>e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'})} onClick={e=>{setCategory(c);e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}}>{c}</button>)}</nav>
    <p className="demo-note" role="note">LOCAL TEST MENU · All prices ₱1.00, not approved selling prices.<br/>Ordering disabled · Names, images and availability await owner review.</p>
    <section className="menu-list" aria-label={`${category} preview`}><h1 className="sr-only">{category} local test menu</h1>{visible.map(p=><article className="product-row" key={p.id} data-product-id={p.id}>
      <Image className="product-photo" style={{objectFit:'contain',background:'#fff'}} src={`/api/local-menu-preview/images/${p.primaryImage}`} alt={p.name} width={100} height={100} unoptimized/>
      <div className="product-info"><h2>{p.name}</h2><p>{p.identityReview?'Identity / presentation needs review.':'Proposed identity · owner review pending.'}</p><strong>₱1.00</strong><p>Temporary local test price</p>{p.images.length>1&&<small>{p.images.length} source photos retained</small>}</div>
      <button className="add-circle" disabled aria-label={`Ordering disabled for ${p.name}`}>+</button>
    </article>)}{!visible.length&&<div className="category-empty"><p>No items are available in this category yet.</p></div>}</section>
    <p className="demo-note">{products.length} proposed review entries · No database import or image upload.<br/>One additional image remains unresolved; see the review report.</p>
  </>;
}
