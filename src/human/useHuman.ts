import {useCallback,useEffect,useState} from 'react';
import {initialHuman,type City,type HumanOptions} from './data';
import type {HumanStatus} from './HumanRenderer';
export function useHuman(){
 const [options,setOptions]=useState<HumanOptions>(initialHuman),[cities,setCities]=useState<City[]>([]),[selectedCity,setSelectedCity]=useState<City|null>(null),[cityError,setCityError]=useState(''),[status,setStatus]=useState<HumanStatus>({loading:false,loaded:0,total:0,local:0,error:'',level:0}),[retry,setRetry]=useState(0);
 useEffect(()=>{if(!options.cities||cities.length)return;const controller=new AbortController();setCityError('');fetch('/data/human/cities.json',{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('GHSL-Stadtkatalog nicht verfügbar.');return r.json();}).then(j=>setCities(j.cities)).catch(e=>{if(!controller.signal.aborted)setCityError(e.message);});return()=>controller.abort();},[options.cities,cities.length,retry]);
 const update=useCallback((patch:Partial<HumanOptions>)=>setOptions(o=>({...o,...patch})),[]);
 const report=useCallback((s:HumanStatus)=>setStatus(s),[]);
 return{options,update,cities,selectedCity,setSelectedCity,cityError,status,report,retry:()=>setRetry(r=>r+1),revision:retry};
}
export type HumanState=ReturnType<typeof useHuman>;
