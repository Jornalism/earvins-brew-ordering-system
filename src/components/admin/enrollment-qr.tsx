'use client';
import Image from 'next/image';
import {useEffect,useRef,useState} from 'react';
import {enrollmentQrSource} from '@/lib/admin/enrollment-qr';
export function EnrollmentQr({value,onReady,onFailure}:{value:string;onReady?:()=>void;onFailure?:()=>void}){
 const [failed,setFailed]=useState(false);
 const reported=useRef(false);
 const src=enrollmentQrSource(value);
 useEffect(()=>{if((!src||failed)&&!reported.current){reported.current=true;onFailure?.();}},[src,failed,onFailure]);
 if(!src||failed)return <p className="admin-error" role="alert">STOP. QR delivery was not confirmed. A factor may exist. Do not retry enrollment; obtain separately approved read-only reconciliation.</p>;
 return <Image src={src} alt="Private authenticator enrollment QR" width={200} height={200} unoptimized onLoad={()=>onReady?.()} onError={()=>setFailed(true)}/>;
}
