'use client';
import {useCallback,useRef,useState} from 'react';
// Admission is synchronous; React render timing is never the lock.
export function useActionGuard(){
 const held=useRef(new Set<string>()),[keys,setKeys]=useState<ReadonlySet<string>>(new Set());
 const run=useCallback(async<T,>(key:string,work:()=>Promise<T>):Promise<T|undefined>=>{
  if(held.current.has(key))return;
  held.current.add(key);setKeys(new Set(held.current));
  try{return await work();}finally{held.current.delete(key);setKeys(new Set(held.current));}
 },[]);
 return {run,isBusy:(key:string)=>keys.has(key)};
}
