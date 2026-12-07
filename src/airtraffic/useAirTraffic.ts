import { apiUrl } from '../network/api';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {decodeAircraft,defaults,searchAircraft,type Aircraft,type TrafficOptions,type TrafficResponse} from './data';
export function useAirTraffic(){
 const[options,setOptions]=useState<TrafficOptions>(defaults),[data,setData]=useState<TrafficResponse|null>(null),[aircraft,setAircraft]=useState<Aircraft[]>([]),[selectedId,setSelectedId]=useState<string|null>(null),[query,setQuery]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const latest=useRef({options,data}),controller=useRef<AbortController|null>(null),lastAttempt=useRef(0),alive=useRef(true),retained=useRef<Aircraft|null>(null);latest.current={options,data};
 const refresh=useCallback(async()=>{
  if(!latest.current.options.enabled||controller.current)return;
  const next=Date.parse(latest.current.data?.nextRequestAt??'');if(Number.isFinite(next)&&Date.now()<next)return;
  if(Date.now()-lastAttempt.current<10000)return;lastAttempt.current=Date.now();
  const request=new AbortController();controller.current=request;setLoading(true);setError('');
  try{const response=await fetch(apiUrl('/api/airtraffic'),{signal:request.signal});if(!response.ok)throw Error(`Flugverkehrsdienst nicht verfügbar (HTTP ${response.status}).`);const value=await response.json() as TrafficResponse;
   if(value.source!=='OpenSky Network'||!Number.isFinite(value.minimumInterval)||!Number.isFinite(Date.parse(value.nextRequestAt))||value.minimumInterval<60||!(value.snapshot===null||(Number.isFinite(value.snapshot?.time)&&Array.isArray(value.snapshot?.states))))throw Error('Ungültige Flugverkehrsantwort.');
   if(!request.signal.aborted&&alive.current){setData(value);latest.current.data=value;setError(value.error??'');if(value.snapshot)setAircraft(decodeAircraft(value.snapshot.states,value.snapshot.time));}
  }catch(e){if(!request.signal.aborted&&alive.current)setError(e instanceof Error?e.message:'Flugverkehrsdaten nicht verfügbar.');}
  finally{if(controller.current===request){controller.current=null;if(alive.current)setLoading(false);}}
 },[]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;controller.current?.abort();controller.current=null;};},[]);
 useEffect(()=>{if(!options.enabled){controller.current?.abort();controller.current=null;setLoading(false);return;}
  let timer:ReturnType<typeof setTimeout>;const tick=()=>{clearTimeout(timer);if(!document.hidden){const latestData=latest.current.data,retrieved=Date.parse(latestData?.snapshot?.retrievedAt??'');if(!latestData||!Number.isFinite(retrieved)||Date.now()-retrieved>=Math.max(latest.current.options.interval,latestData.minimumInterval)*1000)void refresh();}timer=setTimeout(tick,15000);};
  const visibility=()=>{if(!document.hidden)tick();};tick();document.addEventListener('visibilitychange',visibility);return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);};
 },[options.enabled,options.interval,refresh]);
 const current=aircraft.find(p=>p.id===selectedId)??null;if(current)retained.current=current;
 const selected=current??(retained.current?.id===selectedId?retained.current:null);
 const select=(id:string|null)=>{setSelectedId(id);if(id===null){retained.current=null;setOptions(p=>({...p,follow:false}));}};
 const patch=(value:Partial<TrafficOptions>)=>setOptions(previous=>({...previous,...value}));
 const results=useMemo(()=>searchAircraft(aircraft,query),[aircraft,query]);
 return{options,patch,data,aircraft,selected,selectedId,select,query,setQuery,results,loading,error,refresh};
}
export type AirTrafficState=ReturnType<typeof useAirTraffic>;
