import { apiUrl } from '../network/api';
import {useSatelliteTrail} from './useSatelliteTrail';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {matchesCategory,searchCatalog,type CatalogEntry,type Category,type Elements,type Snapshot} from './orbits';
interface Dataset{records:Elements[];retrievedAt:string;stale:boolean;group:string}
const datasets=new Map<string,Dataset>(),requests=new Map<string,Promise<Dataset>>();
async function load(key:string){
 const cached=datasets.get(key);if(cached&&Date.now()-Date.parse(cached.retrievedAt)<7200000)return cached;
 if(requests.has(key))return requests.get(key)!;
 const promise=(async()=>{const response=await fetch(apiUrl('/api/satellites?')+(key.startsWith('id:')?'id='+key.slice(3):'group='+key),{signal:AbortSignal.timeout(120000)});const body=await response.json();if(!response.ok)throw Error(body.error||'Satellitendaten nicht verfügbar.');if(!Array.isArray(body.records))throw Error('Ungültige Satellitendaten.');datasets.set(key,body);return body as Dataset;})();
 requests.set(key,promise);try{return await promise;}finally{requests.delete(key);}
}
export function useSatellites(){
 const [enabled,setEnabled]=useState(false),[groups,setGroups]=useState<Category[]>(['stations']);
 const [catalog,setCatalog]=useState<CatalogEntry[]>([]),[selectedId,setSelectedId]=useState<number|null>(null);
 const [query,setQuery]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [orbit,setOrbit]=useState(true),[ground,setGround]=useState(true),[hours,setHours]=useState(2),[limit,setLimit]=useState(1500),[labels,setLabels]=useState(false);
 const [playing,setPlaying]=useState(true),[speed,setSpeed]=useState(1),[time,setTime]=useState(Date.now()),[revision,setRevision]=useState(0);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const clock=useRef({time:Date.now(),real:performance.now(),playing:true,speed:1});
 const worker=useRef<Worker|null>(null),pending=useRef(false),enabledRef=useRef(enabled);enabledRef.current=enabled;
 const merge=useCallback((values:Dataset[])=>setCatalog(previous=>{const map=new Map(previous.map(e=>[Number(e.elements.NORAD_CAT_ID),e]));for(const value of values)for(const elements of value.records){const id=Number(elements.NORAD_CAT_ID),old=map.get(id);map.set(id,{elements:!old||Date.parse(elements.EPOCH)>=Date.parse(old.elements.EPOCH)?elements:old.elements,groups:[...new Set([...(old?.groups??[]),value.group])],retrievedAt:value.retrievedAt,stale:value.stale});}return [...map.values()].sort((a,b)=>Number(a.elements.NORAD_CAT_ID)-Number(b.elements.NORAD_CAT_ID));}),[]);
 const retrieve=useCallback(async(keys:string[])=>{setLoading(true);setError('');try{const settled=await Promise.allSettled(keys.map(load));merge(settled.flatMap(r=>r.status==='fulfilled'?[r.value]:[]));const failed=settled.find(r=>r.status==='rejected');if(failed?.status==='rejected')throw failed.reason;}catch(e){setError(e instanceof Error?e.message:'Abruf fehlgeschlagen.');}finally{setLoading(false);}},[merge]);
 useEffect(()=>{if(!enabled)return;void retrieve([...new Set(groups.map(g=>g==='iss'?'stations':g))]);const id=setInterval(()=>setRevision(r=>r+1),7200000);return()=>clearInterval(id);},[enabled,groups,revision,retrieve]);
 const visible=useMemo(()=>catalog.filter(e=>matchesCategory(e,groups)),[catalog,groups]);
 const ids=useMemo(()=>{const result=visible.slice(0,limit).map(e=>Number(e.elements.NORAD_CAT_ID));if(selectedId&&!result.includes(selectedId))result.push(selectedId);return result;},[visible,limit,selectedId]);
 const tickState=useRef({ids,selectedId,hours,orbit,ground});tickState.current={ids,selectedId,hours,orbit,ground};
 useEffect(()=>{if(!enabled){setSnapshot(null);return;}const w=new Worker(new URL('./propagation.worker.ts',import.meta.url),{type:'module'});worker.current=w;pending.current=false;
 w.onmessage=event=>{pending.current=false;if(event.data.type==='snapshot')setSnapshot(event.data.value);};w.onerror=()=>{pending.current=false;setError('Satellitenberechnung fehlgeschlagen. Ebene aus- und wieder einschalten.');};
 const tick=()=>{if(pending.current||document.hidden)return;const c=clock.current,now=c.time+(c.playing?(performance.now()-c.real)*c.speed:0);const bounded=Math.max(Date.now()-14*86400000,Math.min(Date.now()+14*86400000,now));setTime(bounded);pending.current=true;const s=tickState.current;w.postMessage({type:'tick',ids:s.ids,selected:s.selectedId,hours:s.hours,paths:s.orbit||s.ground,time:bounded});};
 const timer=setInterval(tick,250);return()=>{clearInterval(timer);w.terminate();worker.current=null;pending.current=false;};},[enabled]);
 useEffect(()=>{worker.current?.postMessage({type:'catalog',entries:catalog});},[catalog,enabled]);
 const changeClock=(value:number,nextPlaying=playing,nextSpeed=speed)=>{if(!Number.isFinite(value))return;const bounded=Math.max(Date.now()-14*86400000,Math.min(Date.now()+14*86400000,value));clock.current={time:bounded,real:performance.now(),playing:nextPlaying,speed:nextSpeed};setTime(bounded);setPlaying(nextPlaying);setSpeed(nextSpeed);};
 const current=()=>{const c=clock.current;return c.time+(c.playing?(performance.now()-c.real)*c.speed:0);};
 const selected=catalog.find(e=>Number(e.elements.NORAD_CAT_ID)===selectedId)??null;
 const trail=useSatelliteTrail(selected,enabled);
 const results=useMemo(()=>searchCatalog(catalog,query),[catalog,query]);
 async function searchRemote(){if(loading)return;const q=query.trim();if(/^\d+$/.test(q))await retrieve(['id:'+q]);else await retrieve(['active']);}
 return{trail,enabled,setEnabled,groups,setGroups,catalog,selectedId,select:setSelectedId,selected,query,setQuery,results,searchRemote,loading,error,refresh:()=>setRevision(r=>r+1),orbit,setOrbit,ground,setGround,hours,setHours,limit,setLimit,labels,setLabels,playing,speed,time,snapshot,visibleCount:visible.length,changeTime:(t:number)=>changeClock(t,false),togglePlay:()=>changeClock(current(),!playing),changeSpeed:(n:number)=>changeClock(current(),playing,n),step:(minutes:number)=>changeClock(current()+minutes*60000,false),now:()=>changeClock(Date.now(),true,1)};
}
export type SatellitesState=ReturnType<typeof useSatellites>;
