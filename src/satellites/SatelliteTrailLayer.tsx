import {useEffect,useRef} from 'react';
import * as C from 'cesium';
import type {EarthEngine} from '../engine/EarthEngine';
import type {ViewMode} from '../types';
import {splitPath,type Position} from './orbits';
import type {SatelliteTrailState} from './useSatelliteTrail';
export function SatelliteTrailLayer({engine,mode,enabled,trail}:{engine:EarthEngine|null;mode:ViewMode;enabled:boolean;trail:SatelliteTrailState}){
 const state=useRef<{lines:C.PolylineCollection;points:C.PointPrimitiveCollection;cursor:C.PointPrimitive;chunks:{line:C.Polyline;positions:C.Cartesian3[];samples:Position[];count:number}[]}|null>(null);
 useEffect(()=>{if(!engine||!enabled||!trail.data)return;const scene=engine.viewer.scene,lines=scene.primitives.add(new C.PolylineCollection()),points=scene.primitives.add(new C.PointPrimitiveCollection());
 const cursor=points.add({position:engine.satellitePosition(0,0,0,true),pixelSize:10,color:C.Color.WHITE,outlineColor:C.Color.fromCssColorString('#ed95fa'),outlineWidth:3,show:false});
 const chunks:{line:C.Polyline;positions:C.Cartesian3[];samples:Position[];count:number}[]=[];
 for(const source of trail.data.segments)for(const segment of splitPath(source,mode))for(let i=0;i<segment.length-1;i+=999){const samples=segment.slice(i,i+1000),positions=samples.map(p=>engine.satellitePosition(p.lon,p.lat,p.altitude,true));chunks.push({line:lines.add({positions,width:1.3,material:C.Material.fromType('Color',{color:C.Color.fromCssColorString('#e19cf3').withAlpha(.55)}),show:false}),positions,samples,count:-1});}
 state.current={lines,points,cursor,chunks};scene.requestRender();return()=>{state.current=null;if(!engine.viewer.isDestroyed()){scene.primitives.remove(lines);scene.primitives.remove(points);scene.requestRender();}};
 },[engine,mode,enabled,trail.data]);
 useEffect(()=>{const value=state.current,data=trail.data;if(!value||!engine||!data)return;const time=data.start+(data.end-data.start)*trail.fraction;let last:Position|undefined;let count=0;
 for(const chunk of value.chunks){let lo=0,hi=chunk.samples.length;while(lo<hi){const mid=(lo+hi)>>>1;if(chunk.samples[mid].time<=time)lo=mid+1;else hi=mid;}if(lo){last=chunk.samples[lo-1];count+=lo;}chunk.line.show=lo>=2;if(chunk.count!==lo&&lo>=2)chunk.line.positions=lo===chunk.positions.length?chunk.positions:chunk.positions.slice(0,lo);chunk.count=lo;}
 value.cursor.show=!!last;if(last)value.cursor.position=engine.satellitePosition(last.lon,last.lat,last.altitude,true);engine.viewer.scene.requestRender();
 if(import.meta.env.DEV){const host=document.querySelector('[data-testid="satellite-trail"]');if(host)Object.defineProperty(host,'__trailDiagnostics',{configurable:true,value:()=>({count,chunks:value.chunks.length,time,mode,cursor:last})});}
 },[trail.fraction,trail.data,engine,mode,enabled]);
 return <div data-testid="satellite-trail" style={{display:'none'}}/>;
}
