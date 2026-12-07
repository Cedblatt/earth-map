import { useEffect,useMemo,useRef,useState } from 'react';
import * as C from 'cesium';
import type { EarthEngine } from '../engine/EarthEngine';
import type { ViewMode } from '../types';
import type { SolarState } from './useSolar';
import { moonPoint,sunPoint,type BodyPoint,type CelestialBody } from './celestial';
import { splitSolarTrack } from './SolarGeometry';
function useTrack(body:CelestialBody,enabled:boolean,s:SolarState){
 const [path,setPath]=useState<BodyPoint[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const hour=Math.floor(s.time/3600000),workerRef=useRef<Worker|null>(null),requestId=useRef(0);
 type Job={id:number;body:CelestialBody;time:number;days:number;direction:'past'|'future'};
 const busy=useRef(false),pending=useRef<Job|null>(null);
 useEffect(()=>{if(!enabled){setPath([]);setError('');setLoading(false);return;}
 const worker=new Worker(new URL('./celestial.worker.ts',import.meta.url),{type:'module'});workerRef.current=worker;
 worker.onmessage=e=>{busy.current=false;if(e.data.id===requestId.current){setPath(e.data.path??[]);setError(e.data.error??'');setLoading(false);}if(pending.current){busy.current=true;worker.postMessage(pending.current);pending.current=null;}};
 worker.onerror=()=>{setError('Bodenspur konnte nicht berechnet werden.');setLoading(false);};
 return()=>{worker.terminate();workerRef.current=null;busy.current=false;pending.current=null;};
 },[body,enabled]);
 useEffect(()=>{if(!enabled)return;setLoading(true);setError('');setPath([]);const job={id:++requestId.current,body,time:hour*3600000,days:s.trackDays,direction:s.trackDirection};if(busy.current)pending.current=job;else{busy.current=true;workerRef.current?.postMessage(job);}},[body,enabled,hour,s.trackDays,s.trackDirection]);return {path,error,loading};
}
export function CelestialLayer({engine,state:s,mode,onSelect}:{engine:EarthEngine|null;state:SolarState;mode:ViewMode;onSelect:(body:CelestialBody)=>void}){
 const sun=useTrack('sun',s.sunTrail,s),moon=useTrack('moon',s.moonTrail,s),host=useRef<HTMLDivElement>(null);
 const snapshot=useRef<unknown>(null);const markerInfo=useRef<Record<string,unknown>>({});
 const points=useMemo(()=>({sun:sunPoint(s.time),moon:s.celestialActive?moonPoint(s.time):sunPoint(s.time)}),[s.time,s.celestialActive]);
 useEffect(()=>{if(!engine||!s.celestialActive)return;engine.celestialPick=onSelect;return()=>{engine.celestialPick=null;};},[engine,s.celestialActive,onSelect]);
 useEffect(()=>{if(!engine||!s.celestialActive)return;const scene=engine.viewer.scene;
 const labels=scene.primitives.add(new C.LabelCollection());
 const list=(['sun','moon'] as const).map(body=>labels.add({id:`celestial:${body}`,text:body==='sun'?'☀ Sonnenpunkt':'☾ Mondpunkt',position:engine.satellitePosition(0,0,0,true),font:'bold 14px sans-serif',fillColor:C.Color.fromCssColorString(body==='sun'?'#ffce65':'#c7ddff'),showBackground:true,backgroundColor:new C.Color(.015,.035,.07,.88),pixelOffset:new C.Cartesian2(0,-12),horizontalOrigin:C.HorizontalOrigin.CENTER,show:false}));
 const update=()=>{for(const [i,body]of (['sun','moon'] as const).entries()){const p=current.current.points[body];list[i].show=(body==='sun'?current.current.s.sunMarker:current.current.s.moonMarker)&&!(engine.viewMode==='ae'&&p.lat < -88);list[i].position=engine.satellitePosition(p.lon,p.lat,0,true);markerInfo.current[body]={position:{...list[i].position},screen:engine.weatherScreen(p),visible:list[i].show};}};
 markerUpdate.current=update;const cameraUpdate=scene.preRender.addEventListener(update);update();return()=>{cameraUpdate();markerUpdate.current=null;if(!engine.viewer.isDestroyed()){scene.primitives.remove(labels);scene.requestRender();}};
 },[engine,s.celestialActive,mode]);
 const current=useRef({s,points});current.current={s,points};
 const markerUpdate=useRef<(()=>void)|null>(null);
 useEffect(()=>{markerUpdate.current?.();engine?.viewer.scene.requestRender();},[points,s.sunMarker,s.moonMarker]);
 useEffect(()=>{if(!engine||!s.celestialActive)return;const scene=engine.viewer.scene,lines=scene.primitives.add(new C.PolylineCollection());let segments=0;
 for(const [body,path]of [['sun',sun.path],['moon',moon.path]] as const){for(const part of splitSolarTrack(path,mode)){segments++;lines.add({positions:part.map(p=>engine.satellitePosition(p.lon,p.lat,0,true)),width:2,material:C.Material.fromType('Color',{color:C.Color.fromCssColorString(body==='sun'?'#f5b94f':'#9ebeff')})});}}
 snapshot.current={mode,sunSamples:sun.path.length,moonSamples:moon.path.length,segments};scene.requestRender();
 return()=>{if(!engine.viewer.isDestroyed()){scene.primitives.remove(lines);scene.requestRender();}};
 },[engine,mode,s.celestialActive,sun.path,moon.path]);
 useEffect(()=>{if(import.meta.env.DEV&&host.current)Object.defineProperty(host.current,'__celestial',{configurable:true,value:()=>({...snapshot.current as object,markers:markerInfo.current,points:current.current.points,time:current.current.s.time,sunVisible:current.current.s.sunMarker,moonVisible:current.current.s.moonMarker})});});
 return s.celestialActive?<div ref={host} data-testid="celestial-layer" aria-hidden="true">{(sun.loading||moon.loading)&&<span className="celestial-loading">Sonnen-/Mondspur wird berechnet …</span>}{(sun.error||moon.error)&&<span className="celestial-loading">{sun.error||moon.error}</span>}</div>:null;
}
