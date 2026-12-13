'use client';
import {useEffect,useCallback,useState} from 'react';
import Image from 'next/image';
import {adminRequest} from '@/lib/admin/client-request';
import {tableQrAssets,type TableMapping} from '@/lib/table-qr';
export function TableQrGallery(){
 const [tables,setTables]=useState<TableMapping[]>([]),[origin,setOrigin]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const load=useCallback(async()=>{setLoading(true);try{const data=await adminRequest('tables');if(!Array.isArray(data.tables)||typeof data.origin!=='string')throw Error('Table QR information is unavailable.');setTables(data.tables);setOrigin(data.origin);setError('');}catch(e){setError((e as Error).message);}finally{setLoading(false);}},[]);
 useEffect(()=>{queueMicrotask(()=>void load());},[load]);
 return <><div className="admin-title"><h1>Table &amp; QR Management</h1></div><p className="admin-info">Download an existing table QR for your printed design. Keep its white border clear and test the finished print before use. Table changes are handled by your website developer.</p>{loading&&<p role="status">Loading table QR codes…</p>}{error&&<div className="admin-error"><p role="alert">{error}</p><button className="admin-button secondary" onClick={()=>void load()}>Retry loading QR codes</button></div>}<div className="admin-grid table-qr-grid">{tables.map(t=><TableQrCard key={t.id+':'+t.qr_identifier+':'+origin} table={t} origin={origin}/>)}</div>{!loading&&!error&&!tables.length&&<p className="admin-empty">No table mappings are available yet. Ask your developer to complete authorized table setup.</p>}</>;
}
export function TableQrCard({table,origin}:{table:TableMapping;origin:string}){
 const [assets,setAssets]=useState<{url:string;png:string;svg:string}|null>(null),[error,setError]=useState('');
 useEffect(()=>{let stopped=false,blobUrl='';void tableQrAssets(origin,table).then(a=>{if(stopped)return;blobUrl=URL.createObjectURL(new Blob([a.svg],{type:'image/svg+xml'}));setAssets({url:a.url,png:a.png,svg:blobUrl});setError('');}).catch(()=>{if(!stopped)setError('QR code unavailable. Please reload or contact your developer.');});return()=>{stopped=true;if(blobUrl)URL.revokeObjectURL(blobUrl);};},[origin,table]);
 return <article className="admin-order-card table-qr-card" aria-label={`Table ${table.table_number}`}><h2>Table {table.table_number}</h2><p>{table.is_active?'Active':'Inactive — not accepting new orders'}</p><div className="qr-preview">{assets?<Image src={assets.png} alt={`QR code for Table ${table.table_number}`} width={192} height={192} unoptimized/>:<p role="status">{error||'Preparing QR download…'}</p>}</div>{assets&&<><div className="admin-actions"><a className="admin-button secondary" href={assets.svg} download={`earvins-table-${table.table_number}.svg`}>Download SVG</a><a className="admin-button secondary" href={assets.png} download={`earvins-table-${table.table_number}.png`}>Download PNG</a></div><a className="table-qr-link" href={assets.url} target="_blank" rel="noopener noreferrer">Open table menu</a></>}{error&&<p role="alert" className="admin-error">{error}</p>}</article>;
}
