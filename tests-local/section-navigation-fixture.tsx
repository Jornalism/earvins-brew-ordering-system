// Isolated UI fixture only: no API, storage, authentication or database access.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {SectionNavigation} from '../src/components/section-navigation';
const initial=[{id:'all',label:'All Products'},{id:'pasta',label:'Pasta'},{id:'cakes',label:'Cakes'}];
function Fixture(){
 const [options,setOptions]=useState(initial),[selected,setSelected]=useState('all'),[zoom,setZoom]=useState(false);
 return <main style={{padding:16,maxWidth:1200,width:'100%',margin:'auto'}}>
  <h1>Isolated navigation regression fixture</h1>
  <p>No database or application session is used.</p>
  <button onClick={()=>setOptions(initial)}>Few categories</button>
  <button onClick={()=>setOptions([...initial,...Array.from({length:16},(_,i)=>({id:`fixture-${i}`,label:`Fixture section ${i+1}`}))])}>Many categories</button>
  <button onClick={()=>setOptions(items=>[...items,{id:'dynamic',label:'New dynamic category'}])}>Append category</button>
  <button onClick={()=>setOptions(items=>items.map(o=>o.id===selected?{...o,label:'Renamed selection'}:o))}>Rename selection</button>
  <button onClick={()=>setZoom(value=>!value)}>Toggle 200% layout zoom</button>
  <div style={{zoom:zoom?2:1}}><SectionNavigation options={options} selected={selected} onChange={setSelected} label="Fixture categories" className="categories"/></div>
  <output aria-label="Selected identifier">{selected}</output>
 </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
