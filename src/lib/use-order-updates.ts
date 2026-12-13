'use client';
import {useEffect,useRef,useState} from 'react';
export type UpdatePhase='connecting'|'live'|'polling'|'reconnecting'|'delayed'|'offline'|'paused'|'complete';
export const updateTiming={fallback:3000,validation:15000,maxFailures:5,maxConnections:3} as const;
export function useOrderUpdates({enabled,events,read,interval=updateTiming.fallback}:{enabled:boolean;events?:string;read:()=>Promise<boolean|void>;interval?:number}){
 const [state,setState]=useState<{phase:UpdatePhase;lastConfirmed:number|null}>({phase:'connecting',lastConfirmed:null});
 const retryRef=useRef<()=>void>(()=>{});
 useEffect(()=>{
  if(!enabled)return;
  let stopped=false,busy=false,dirty=false,terminal=false,failures=0,connections=0,blocked=false,live=false,unavailable=!events,lastRead=0,notBefore=0,signalNotBefore=0;
  let timer:ReturnType<typeof setTimeout>|undefined,connectTimer:ReturnType<typeof setTimeout>|undefined,watchdog:ReturnType<typeof setTimeout>|undefined,stream:EventSource|undefined,probe:AbortController|undefined;
  const active=()=>!stopped&&!document.hidden&&navigator.onLine&&!terminal;
  const phase=(value:UpdatePhase)=>{if(!stopped)setState(s=>({...s,phase:value}));};
  const disconnect=()=>{clearTimeout(connectTimer);clearTimeout(watchdog);stream?.close();stream=undefined;probe?.abort();probe=undefined;live=false;};
  const schedule=(delay:number)=>{clearTimeout(timer);if(active()&&!blocked)timer=setTimeout(()=>void load(),Math.max(delay,notBefore-Date.now(),0));};
  const connect=async()=>{
   if(!active()||blocked||unavailable||!events||stream||probe||connections>=updateTiming.maxConnections)return;
   if(Date.now()<signalNotBefore){connectTimer=setTimeout(()=>void connect(),signalNotBefore-Date.now());return;}
   connections++;const controller=new AbortController();probe=controller;const timeout=setTimeout(()=>controller.abort(),5000);
   try{
    const r=await fetch(events,{headers:{Accept:'application/json'},credentials:'same-origin',cache:'no-store',signal:controller.signal});
    if(stopped||!active())return;
    if(r.status===501){unavailable=true;phase('polling');return;}
    if([401,403,404].includes(r.status)){blocked=true;phase('paused');return;}
    if([429,503].includes(r.status))signalNotBefore=Date.now()+Math.min(300000,Math.max(0,Number(r.headers.get('retry-after'))||0)*1000);
    if(!r.ok)throw Error('SIGNALS_UNAVAILABLE');
    const s=new EventSource(events,{withCredentials:true});stream=s;
    const heartbeat=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>s.onerror?.(new Event('error')),25000);};
    s.addEventListener('heartbeat',heartbeat);
    s.addEventListener('ready',()=>{if(stream!==s||!active())return;live=true;heartbeat();phase(failures?'delayed':'live');void load();});
    s.addEventListener('changed',()=>{if(stream===s)void load();});
    s.addEventListener('renew',()=>{if(stream!==s)return;disconnect();connections=0;phase('reconnecting');void load();void connect();});
    s.onerror=()=>{if(stream!==s)return;disconnect();phase('reconnecting');schedule(interval);if(active()&&connections<updateTiming.maxConnections)connectTimer=setTimeout(()=>void connect(),Math.max(signalNotBefore-Date.now(),Math.min(10000,1000*2**connections)));};
   }catch{if(active()&&!blocked){phase('polling');if(connections<updateTiming.maxConnections)connectTimer=setTimeout(()=>void connect(),Math.max(signalNotBefore-Date.now(),Math.min(10000,1000*2**connections)));}}
   finally{clearTimeout(timeout);if(probe===controller)probe=undefined;}
  };
  const load=async()=>{
   if(!active()||blocked)return;
   if(busy){dirty=true;return;}
   const wait=Math.max(Math.max(notBefore,signalNotBefore)-Date.now(),750-(Date.now()-lastRead));if(wait>0){schedule(wait);return;}
   clearTimeout(timer);busy=true;dirty=false;lastRead=Date.now();
   try{
    terminal=(await read())===true;failures=0;notBefore=0;
    if(!stopped)setState({phase:blocked?'paused':terminal?'complete':!navigator.onLine?'offline':live?'live':unavailable?'polling':'reconnecting',lastConfirmed:Date.now()});
    if(terminal)disconnect();
   }catch(e){
    const error=e as {status?:number;retryAfter?:number};failures++;
    notBefore=Date.now()+Math.max(Math.min(120000,interval*2**failures),Math.min(300000,error.retryAfter||0));
    if([401,403,404].includes(error.status||0)||failures>=updateTiming.maxFailures){blocked=true;disconnect();phase('paused');}else phase(navigator.onLine?'delayed':'offline');
   }finally{busy=false;if(!terminal&&!blocked)schedule(dirty&&failures===0?750:live?updateTiming.validation:interval);}
  };
  const wake=()=>{
   if(!active()){clearTimeout(timer);disconnect();if(!navigator.onLine)phase('offline');return;}
   if(blocked)return;
   if(!stream){connections=0;phase(failures?'delayed':unavailable?'polling':'reconnecting');void connect();}void load();
  };
  retryRef.current=()=>{if(Date.now()<notBefore)return;blocked=false;failures=0;connections=0;wake();};
  queueMicrotask(()=>{if(stopped)return;setState({phase:'connecting',lastConfirmed:null});if(!navigator.onLine)phase('offline');else{phase('connecting');void load();void connect();}});
  window.addEventListener('online',wake);window.addEventListener('offline',wake);window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
  return()=>{stopped=true;clearTimeout(timer);disconnect();retryRef.current=()=>{};window.removeEventListener('online',wake);window.removeEventListener('offline',wake);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);};
 },[enabled,events,read,interval]);
 return {...state,retry:()=>retryRef.current()};
}
export function updateMessage(phase:UpdatePhase,lastConfirmed:number|null){
 const labels:Record<UpdatePhase,string>={connecting:'Connecting to order updates',live:'Live updates connected',polling:'Live connection unavailable — checking for updates',reconnecting:'Reconnecting to order updates',delayed:'Updates delayed — showing last confirmed status',offline:'Offline — showing last confirmed status',paused:'Updates paused — reconnect or retry; ask staff if needed',complete:'Final status confirmed'};
 return labels[phase]+(lastConfirmed?' · Last confirmed '+new Date(lastConfirmed).toLocaleTimeString():'. No status confirmed yet.');
}
