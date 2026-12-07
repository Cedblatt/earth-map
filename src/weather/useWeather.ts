import { useEffect, useRef, useState } from 'react';
import { WeatherClient } from './client';
import { INITIAL_WEATHER, type WeatherFrame, type WeatherOptions, type WeatherRun } from './fields';
export function useWeather() {
  const [options,setOptions]=useState<WeatherOptions>(INITIAL_WEATHER);
  const [run,setRun]=useState<WeatherRun|null>(null),[frame,setFrame]=useState<WeatherFrame|null>(null);
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const client=useRef(new WeatherClient()),knownRun=useRef('');
  const active=options.enabled;
  useEffect(()=>{
    if(!active)return;
    const controller=new AbortController();let first=true;
    const update=async()=>{
      if(first)setLoading(true);
      try{
        const result=await client.current.runs(controller.signal);
        if(controller.signal.aborted)return;
        if(knownRun.current!==result.run){
          knownRun.current=result.run;
          const nearest=Math.min(72,Math.max(0,Math.round((Date.now()-Date.parse(result.runTime))/10800000)*3));
          setOptions(o=>({...o,hour:nearest}));
        }
        setRun(previous=>{
          if(previous?.run===result.run)return previous;
          return result;
        });
        setError('');
      }catch(e){if(!controller.signal.aborted){setError(e instanceof Error?e.message:'Wetterdaten nicht erreichbar.');setOptions(o=>({...o,playing:false}));}}
      finally{if(!controller.signal.aborted&&first){setLoading(false);first=false;}}
    };
    void update();const timer=setInterval(update,15*60000);
    return()=>{controller.abort();clearInterval(timer);};
  },[active,retry]);
  useEffect(()=>{
    if(!active||!run)return;
    const controller=new AbortController();setLoading(true);setError('');
    void client.current.frame(run.run,options.hour,options.layer,options.level,controller.signal).then(value=>{
      if(!controller.signal.aborted)setFrame(value);
    }).catch(e=>{
      if(!controller.signal.aborted){setError(e instanceof Error?e.message:'Wetterabruf fehlgeschlagen.');setOptions(o=>({...o,playing:false}));}
    }).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[active,run,options.hour,options.layer,options.level,retry]);
  const level=['pressure','precipitation'].includes(options.layer)?'surface':options.level;
  const current=frame?.run===run?.run&&frame?.hour===options.hour&&frame?.layer===options.layer&&frame?.level===level?frame:null;
  useEffect(()=>{
    if(!active||!options.playing||!run||loading||!current||error)return;
    const timer=setTimeout(()=>setOptions(o=>({...o,hour:o.hour>=72?0:o.hour+3})),options.interval);
    return()=>clearTimeout(timer);
  },[active,options.playing,options.interval,run,loading,current,error]);
  function update(patch: Partial<WeatherOptions>){setOptions(o=>({...o,...patch,...(patch.enabled===false?{playing:false}:{})}));}
  function step(direction: number){setOptions(o=>({...o,playing:false,hour:Math.max(0,Math.min(72,o.hour+direction*3))}));}
  const displayed=frame?.run===run?.run&&frame?.layer===options.layer&&frame?.level===level?frame:null;
  return {options,update,run,frame:displayed,loading,error,active,retry:()=>setRetry(n=>n+1),step};
}
export type WeatherController=ReturnType<typeof useWeather>;
