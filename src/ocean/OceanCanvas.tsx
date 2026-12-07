import { useEffect,useRef } from 'react';
import type { EarthEngine } from '../engine/EarthEngine';
import type { ViewMode } from '../types';
import { INITIAL_WEATHER } from '../weather/fields';
import { WeatherRenderer } from '../weather/WeatherRenderer';
import { currentStep,oceanScalar,renderingFrame,sstColor,type OceanFrame,type OceanOptions } from './fields';
function Field({engine,frame,options,view}:{engine:EarthEngine;frame:OceanFrame;options:OceanOptions;view:ViewMode}){
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!host.current)return;const wind=frame.kind==='currents';const r=new WeatherRenderer(host.current,engine,renderingFrame(frame),{...INITIAL_WEATHER,density:Math.min(options.density,matchMedia('(max-width:650px)').matches?350:900),speed:options.speed,opacity:options.opacity},{scalar:oceanScalar,color:sstColor,step:(f,p,t)=>currentStep(f,p,Math.min(t,10000/Math.max(.001,oceanScalar(f,p.lon,p.lat)??1))),raster:!wind,animated:wind&&options.animated,acceleration:1,intensity:(f,p)=>Math.min(.95,.3+(oceanScalar(f,p.lon,p.lat)??0)*.45)});
 return()=>r.destroy();},[engine,frame,options,view]);
 return <div ref={host} className={`weather-canvas ocean-canvases ocean-${frame.kind}`} aria-hidden="true"/>;
}
export function OceanCanvas({engine,frames,options,view}:{engine:EarthEngine|null;frames:Partial<Record<'sst'|'currents',OceanFrame>>;options:OceanOptions;view:ViewMode}){if(!engine)return null;return <>{(['sst','currents'] as const).map(k=>options[k]&&frames[k]?<Field key={k} engine={engine} frame={frames[k]} options={options} view={view}/>:null)}</>;}
