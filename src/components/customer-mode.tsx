'use client';
import {createContext,useContext,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
const Context=createContext(false);
export function CustomerMode({enabled,children}:{enabled:boolean;children:ReactNode}){const path=usePathname();return <Context.Provider value={enabled&&!path.startsWith('/admin')}>{children}</Context.Provider>;}
export const useLiveCustomer=()=>useContext(Context);
