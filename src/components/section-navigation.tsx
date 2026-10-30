'use client';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
export type NavigationOption={id:string;label:string};
/** Stable-ID filtering; scrolling never changes the selected category. */
export function SectionNavigation({options,selected,onChange,label,className=''}:{options:readonly NavigationOption[];selected:string;onChange:(id:string)=>void;label:string;className?:string}){
 const listId=useId(),root=useRef<HTMLElement>(null),rail=useRef<HTMLDivElement>(null),track=useRef<HTMLDivElement>(null);
 const target=useRef<number|null>(null),frame=useRef<number|null>(null);
 const [edges,setEdges]=useState({overflow:false,previous:false,next:false});
 const optionKey=JSON.stringify(options);
 const behavior=():ScrollBehavior=>window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
 const measure=useCallback(()=>{
  const container=root.current,scroller=rail.current,content=track.current;
  if(!container||!scroller||!content)return;
  const style=getComputedStyle(container),available=container.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  // Compare intrinsic content with the full strip, not the narrower arrow layout.
  // This prevents arrows from keeping themselves visible after a resize.
  const overflow=content.scrollWidth>available+1,max=scroller.scrollWidth-scroller.clientWidth;
  const next={overflow,previous:overflow&&scroller.scrollLeft>1,next:overflow&&scroller.scrollLeft<max-1};
  setEdges(old=>old.overflow===next.overflow&&old.previous===next.previous&&old.next===next.next?old:next);
 },[]);
 const reveal=useCallback((button:HTMLButtonElement|null)=>{
  const scroller=rail.current;if(!button||!scroller)return;
  const box=scroller.getBoundingClientRect(),item=button.getBoundingClientRect();
  const delta=item.left<box.left?item.left-box.left:item.right>box.right?item.right-box.right:0;
  // Selection/focus must settle immediately so the next click cannot hit a
  // moving label. Only the explicit paging arrows animate.
  if(delta){const scale=box.width/scroller.clientWidth||1;target.current=null;scroller.scrollTo({left:scroller.scrollLeft+delta/scale,behavior:'instant'});}
 },[]);
 useEffect(()=>{
  const scroller=rail.current,content=track.current,container=root.current;
  if(!scroller||!content||!container)return;
  const resize=()=>{measure();if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=requestAnimationFrame(()=>{target.current=null;reveal(content.querySelector<HTMLButtonElement>('[aria-pressed="true"]'));measure();});};
  const observer=new ResizeObserver(resize);observer.observe(container);observer.observe(content);observer.observe(scroller);
  let active=true;void document.fonts.ready.then(()=>{if(active)resize();});resize();
  const end=()=>{target.current=null;measure();};scroller.addEventListener('scrollend',end);
  return()=>{active=false;observer.disconnect();scroller.removeEventListener('scrollend',end);if(frame.current!==null)cancelAnimationFrame(frame.current);};
 },[measure,reveal,optionKey,selected]);
 const move=(direction:number)=>{
  const scroller=rail.current;if(!scroller)return;
  const max=scroller.scrollWidth-scroller.clientWidth,current=target.current??scroller.scrollLeft;
  const desired=Math.max(0,Math.min(max,current+direction*scroller.clientWidth*.8));
  const box=scroller.getBoundingClientRect(),scale=box.width/scroller.clientWidth||1;
  const positions=Array.from(track.current?.querySelectorAll<HTMLButtonElement>('button')??[]).map(b=>(b.getBoundingClientRect().left-box.left)/scale+scroller.scrollLeft);
  // Snap to a real category boundary, with a final exact endpoint for Nachos.
  const candidates=positions.filter(x=>direction>0?x>current+1&&x<=desired:x<current-1&&x>=desired);
  const aligned=direction>0?candidates.at(-1):candidates[0];
  const left=desired===0||desired===max?desired:aligned??desired;
  target.current=left;scroller.scrollTo({left,behavior:behavior()});
 };
 return <nav ref={root} className={`section-navigation ${className}`} aria-label={label} data-overflow={edges.overflow}>
  <button className="category-arrow" type="button" aria-label="Previous categories" title="Previous categories" aria-controls={listId} disabled={!edges.previous} hidden={!edges.overflow} onClick={()=>move(-1)}><span aria-hidden="true">‹</span></button>
  <div ref={rail} className="category-viewport" id={listId} onScroll={measure} onPointerDown={()=>{target.current=null;}} onWheel={()=>{target.current=null;}}>
   <div ref={track} className="category-options">{options.map((option,index)=><button key={option.id} type="button" aria-pressed={selected===option.id} onMouseDown={event=>{if(event.button===0)event.preventDefault();}} onClick={event=>{event.currentTarget.focus({preventScroll:true});onChange(option.id);}} onFocus={event=>{if(event.currentTarget.matches(':focus-visible'))reveal(event.currentTarget);}} onKeyDown={event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();const buttons=track.current?.querySelectorAll<HTMLButtonElement>('button');
    const next=event.key==='Home'?0:event.key==='End'?options.length-1:Math.max(0,Math.min(options.length-1,index+(event.key==='ArrowRight'?1:-1)));
    buttons?.[next]?.focus({preventScroll:true});
   }}>{option.label}</button>)}</div>
  </div>
  <button className="category-arrow" type="button" aria-label="Next categories" title="Next categories" aria-controls={listId} disabled={!edges.next} hidden={!edges.overflow} onClick={()=>move(1)}><span aria-hidden="true">›</span></button>
 </nav>;
}
