import { useEffect, useRef } from 'react';
import * as C from 'cesium';
import type { EarthEngine } from '../engine/EarthEngine';
import type { ViewMode } from '../types';
import { solarPosition } from './astronomy';
import { solarAnalemma, solarDayTrack, utcDay, type SolarTrackPoint } from './observer';
import type { SolarState } from './useSolar';
import { ae } from '../geo/AzimuthalEquidistant';
export function splitSolarTrack(path: SolarTrackPoint[], mode: ViewMode) {
  const result: SolarTrackPoint[][] = []; let current: SolarTrackPoint[] = [];
  for (const p of path) {
    const prev = current.at(-1);
    if ((mode === 'ae' && p.lat < -88) || (mode === 'columbus' && prev && Math.abs(p.lon-prev.lon)>180)) {
      if(current.length>1)result.push(current);current=[];
      if(mode==='ae'&&p.lat < -88)continue;
    }
    current.push(p);
  }
  if(current.length>1)result.push(current);return result;
}
class SolarGeometryRenderer {
  points: C.PointPrimitiveCollection; lines: C.PolylineCollection;
  sun: C.PointPrimitive; observer: C.PointPrimitive;
  private dayKey = ''; private yearKey = ''; private dayLines: C.Polyline[] = []; private yearLines: C.Polyline[] = [];
  constructor(private engine: EarthEngine) {
    const scene = engine.viewer.scene;
    this.points = scene.primitives.add(new C.PointPrimitiveCollection());
    this.lines = scene.primitives.add(new C.PolylineCollection());
    this.sun = this.points.add({position:this.position(0,0),pixelSize:12,color:C.Color.fromCssColorString('#ffe3a0'),outlineColor:C.Color.fromCssColorString('#8f652d'),outlineWidth:2,show:false});
    this.observer = this.points.add({position:this.position(0,0),pixelSize:9,color:C.Color.fromCssColorString('#65dfcb'),outlineColor:C.Color.BLACK,outlineWidth:2,show:false});
  }
  private position(lon:number,lat:number) { return this.engine.viewMode==='ae'?ae.forward(lon,lat,.18):C.Cartesian3.fromDegrees(lon,lat,1600); }
  private replace(old:C.Polyline[],path:SolarTrackPoint[],color:string) {
    old.forEach(line=>this.lines.remove(line));
    return splitSolarTrack(path,this.engine.viewMode).map(segment=>this.lines.add({positions:segment.map(p=>this.position(p.lon,p.lat)),width:2,material:C.Material.fromType('Color',{color:C.Color.fromCssColorString(color)})}));
  }
  update(s:SolarState,mode:ViewMode) {
    const sun=solarPosition(s.time);
    this.sun.show=s.dayTrack||s.analemma;
    this.sun.position=this.position(sun.subsolarLon,sun.subsolarLat);
    this.observer.show=!!s.observer && !(mode==='ae'&&s.observer.lat < -88);
    if(s.observer)this.observer.position=this.position(s.observer.lon,s.observer.lat);
    const dayKey=`${mode}:${s.dayTrack}:${utcDay(s.time)}`;
    if(dayKey!==this.dayKey){this.dayKey=dayKey;this.dayLines=this.replace(this.dayLines,s.dayTrack?solarDayTrack(s.time):[],'#f4d28a');}
    const date=new Date(s.time), minute=date.getUTCHours()*60+date.getUTCMinutes();
    const yearKey=`${mode}:${s.analemma}:${date.getUTCFullYear()}:${minute}`;
    if(yearKey!==this.yearKey){this.yearKey=yearKey;this.yearLines=this.replace(this.yearLines,s.analemma?solarAnalemma(Math.floor(s.time/60000)*60000):[],'#65dfcb');}
    this.engine.viewer.scene.requestRender();
  }
  diagnostics(){return{mode:this.engine.viewMode,lines:this.lines.length,dayLines:this.dayLines.length,yearLines:this.yearLines.length,sun:{...this.sun.position},observer:{...this.observer.position},sunVisible:this.sun.show,observerVisible:this.observer.show};}
  destroy(){if(this.engine.viewer.isDestroyed())return;this.engine.viewer.scene.primitives.remove(this.points);this.engine.viewer.scene.primitives.remove(this.lines);this.engine.viewer.scene.requestRender();}
}
export function SolarGeometry({engine,state,mode}:{engine:EarthEngine|null;state:SolarState;mode:ViewMode}) {
  const renderer=useRef<SolarGeometryRenderer|null>(null), host=useRef<HTMLDivElement>(null);
  const active=state.enabled&&(state.dayTrack||state.analemma||!!state.observer);
  useEffect(()=>{if(!active||!engine)return;const r=new SolarGeometryRenderer(engine);renderer.current=r;
    if(import.meta.env.DEV&&host.current)Object.defineProperty(host.current,'__solarGeometry',{configurable:true,value:()=>r.diagnostics()});
    return()=>{renderer.current=null;r.destroy();};
  },[engine,active]);
  useEffect(()=>{renderer.current?.update(state,mode);},[state.time,state.dayTrack,state.analemma,state.observer,mode,active]);
  return active?<div ref={host} data-testid="solar-geometry" className="solar-geometry" aria-hidden="true"/>:null;
}
