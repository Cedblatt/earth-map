import { apiUrl } from '../network/api';
import { useEffect, useState } from 'react';
import { loadOceanMask } from './mask';
import { INITIAL_OCEAN, validateOcean, type OceanFrame, type OceanKind } from './fields';
const cache=new Map<OceanKind,OceanFrame>();
export function useOcean(){
 const[options,setOptions]=useState(INITIAL_OCEAN),[frames,setFrames]=useState<Partial<Record<OceanKind,OceanFrame>>>({}),[errors,setErrors]=useState<Partial<Record<OceanKind,string>>>({}),[loading,setLoading]=useState<Partial<Record<OceanKind,boolean>>>({}),[retry,setRetry]=useState(0);
 useEffect(()=>{const controller=new AbortController();
 for(const kind of ['currents','sst'] as const){if(!options[kind])continue;const old=cache.get(kind);if(old)setFrames(s=>({...s,[kind]:old}));if(old&&!old.stale&&retry===0&&Date.now()-Date.parse(old.retrievedAt)<15*60000){setLoading(s=>({...s,[kind]:false}));continue;}
 setLoading(s=>({...s,[kind]:true}));setErrors(s=>({...s,[kind]:''}));
 void(async()=>{try{await loadOceanMask();const r=await fetch(apiUrl('/api/ocean?layer=')+kind,{signal:controller.signal});const f=await r.json();if(!r.ok)throw Error(f.error??'Ozeandaten nicht verfügbar.');validateOcean(f);if(f.kind!==kind)throw Error('Falsche Ozeanebene.');cache.set(kind,f);if(!controller.signal.aborted)setFrames(s=>({...s,[kind]:f}));}catch(e){if(!controller.signal.aborted)setErrors(s=>({...s,[kind]:e instanceof Error?e.message:'Ozeandaten nicht verfügbar.'}));}finally{if(!controller.signal.aborted)setLoading(s=>({...s,[kind]:false}));}})();}
 return()=>controller.abort();
 },[options.currents,options.sst,retry]);
 useEffect(()=>{if(!options.currents&&!options.sst)return;const timer=setInterval(()=>{if(!document.hidden)setRetry(v=>v+1);},30*60000);return()=>clearInterval(timer);},[options.currents,options.sst]);
 return{options,setOptions,frames,errors,loading,reload:()=>setRetry(v=>v+1)};
}
export type OceanState=ReturnType<typeof useOcean>;
