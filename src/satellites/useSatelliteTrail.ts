import {useEffect,useRef,useState} from 'react';
import type {CatalogEntry} from './orbits';
import type {TrailData} from './trail';
export function useSatelliteTrail(selected:CatalogEntry|null,enabled:boolean){
 const [days,setDays]=useState(1),[data,setData]=useState<TrailData|null>(null),[progress,setProgress]=useState<number|null>(null),[fraction,setFraction]=useState(0),[playing,setPlaying]=useState(false),[seconds,setSeconds]=useState(60),[error,setError]=useState('');
 const worker=useRef<Worker|null>(null);
 function cancel(){worker.current?.terminate();worker.current=null;setProgress(null);setPlaying(false);}
 function clear(){cancel();setData(null);setFraction(0);setError('');}
 const id=selected?.elements.NORAD_CAT_ID;
 useEffect(()=>{clear();return()=>{worker.current?.terminate();};},[id]); // selection owns the trace, never a projection
 useEffect(()=>{if(!enabled)cancel();},[enabled]);
 useEffect(()=>{if(!playing||!enabled||!data)return;let previous=performance.now();const timer=setInterval(()=>{const now=performance.now(),delta=now-previous;previous=now;if(document.hidden)return;setFraction(f=>Math.min(1,f+delta/(seconds*1000)));},200);return()=>clearInterval(timer);},[playing,enabled,data,seconds]);
 useEffect(()=>{if(fraction>=1)setPlaying(false);},[fraction]);
 function start(time:number){if(!selected)return;cancel();setData(null);setError('');setFraction(0);setProgress(0);const w=new Worker(new URL('./trail.worker.ts',import.meta.url),{type:'module'});worker.current=w;w.onmessage=({data:message})=>{if(message.type==='progress')setProgress(message.value);else if(message.type==='ready'){setData(message.value);setProgress(null);setPlaying(true);w.terminate();worker.current=null;}else{setError(message.value);cancel();}};w.onerror=()=>{setError('Spurberechnung fehlgeschlagen');cancel();};w.postMessage({elements:selected.elements,start:time,days});}
 return{days,setDays,data,progress,fraction,setFraction,playing,setPlaying,seconds,setSeconds,error,start,clear,cancel};
}
export type SatelliteTrailState=ReturnType<typeof useSatelliteTrail>;
