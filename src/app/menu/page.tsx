'use client';
import {useState,useEffect} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {categories,money} from '@/lib/menu';
import {useCatalog,productImage} from '@/components/catalog-provider';
import {CartLink} from '@/components/ui';
import {SectionNavigation} from '@/components/section-navigation';
export default function Menu(){
 const {products,sections,table,tableActive,selectTable,live,presentationOnly,localDemo,ready,storageError,refresh}=useCatalog();
 useEffect(()=>{if(!live){const n=Number(new URLSearchParams(window.location.search).get('table'));if(Number.isInteger(n)&&n>0)selectTable(n);}},[selectTable,live]);
 const [category,setCategory]=useState<string>('All Products');const visible=products.filter(x=>!x.archived&&(category==='All Products'||(sections!==undefined?x.menuSectionId===category:x.category===category)));
 const filters=[{id:'All Products',label:'All Products'},...(sections!==undefined?(sections||[]).map(s=>({id:s.id,label:s.name})):categories.map(c=>({id:c,label:c})))];
 const categoryLabel=filters.find(f=>f.id===category)?.label||'Selected category';
 return <><div className="menu-toolbar"><span className="table-indicator">{localDemo?`LOCAL DEMO · Sample table ${table}`:presentationOnly?'Full menu · Local preview':`Table ${table||'—'}`}</span><CartLink/></div>{localDemo&&<label className="demo-note">Sample table <select aria-label="Sample table" value={table} onChange={e=>selectTable(Number(e.target.value))}>{[1,2,3,4,5,6,7,8].map(n=><option key={n} value={n}>{n}</option>)}</select></label>}<SectionNavigation options={filters} selected={category} onChange={setCategory} label="Menu categories" className="categories"/>
 {!ready?<p className="loading">Loading menu…</p>:storageError?<div className="content"><p role="alert">{storageError}</p><button className="button outline" onClick={()=>void refresh?.()}>Try again</button></div>:null}
 {ready&&!tableActive&&<p className={live?'demo-note':'admin-error'} role={live?'status':'alert'}>{live?'Please scan your table’s QR code to place an order.':'This table is inactive. Please speak to counter staff.'}</p>}
 <section className="menu-list" aria-label={`${categoryLabel} menu`}><h1 className="sr-only">{categoryLabel}</h1>{visible.map(p=><article className="product-row" key={p.id}><Image src={productImage(p)} alt={p.name} width={100} height={100} sizes="(max-width: 600px) 80px, 100px" className="product-photo" unoptimized={!!live||!!presentationOnly}/><div className="product-info"><h2>{p.name}</h2><p>{p.description}</p><strong>{presentationOnly&&p.sizes?.length?p.sizes.map(s=>`${s.label} ${money(s.price)}`).join(' · '):money(p.price)}</strong>{presentationOnly&&p.presentationNote&&<p>{p.presentationNote}</p>}{p.soldOut&&<span className="sold-out">Sold Out</span>}</div>{p.soldOut||!tableActive||(presentationOnly&&p.customizationBlocked)?<button className="add-circle" disabled aria-label={presentationOnly&&p.customizationBlocked?`${p.name} options need confirmation`:p.soldOut?`${p.name} sold out`:`Scan your table QR to add ${p.name}`}>+</button>:<Link href={`/product/${p.id}`} className="add-circle" aria-label={`Add ${p.name}`}>+</Link>}</article>)}{ready&&!storageError&&!visible.length&&<div className="category-empty"><p>No items are available in this category yet.</p></div>}</section>
 {!live&&<p className="demo-note">{localDemo?'LOCAL DEMO — NO REAL ORDERS · Submissions stay in laptop memory. No personal information.':presentationOnly?'Owner-reviewed full menu · Local cart preview only. Checkout is disabled; serving availability is not confirmed here.':'Demo menu · Prices and availability are for preview.'}</p>}</>;
}
