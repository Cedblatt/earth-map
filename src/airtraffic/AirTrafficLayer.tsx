import {useEffect,useRef} from 'react';
import * as C from 'cesium';
import type {EarthEngine} from '../engine/EarthEngine';
import type {ViewMode} from '../types';
import type {AirTrafficState} from './useAirTraffic';
import {altitude,matches,positionStale,screenRotation,trackPoint,type Aircraft} from './data';
function symbol(plane:boolean){const canvas=document.createElement('canvas');canvas.width=canvas.height=40;const c=canvas.getContext('2d')!;c.fillStyle='#ffffff';c.strokeStyle='#122634';c.lineWidth=2;if(plane){c.beginPath();c.moveTo(20,3);c.lineTo(23,16);c.lineTo(36,24);c.lineTo(36,28);c.lineTo(23,24);c.lineTo(23,32);c.lineTo(28,36);c.lineTo(28,38);c.lineTo(20,35);c.lineTo(12,38);c.lineTo(12,36);c.lineTo(17,32);c.lineTo(17,24);c.lineTo(4,28);c.lineTo(4,24);c.lineTo(17,16);c.closePath();}else{c.beginPath();c.arc(20,20,8,0,2*Math.PI);}c.fill();c.stroke();return canvas;}
interface Props{engine:EarthEngine|null;state:AirTrafficState;mode:ViewMode;onSelect:(id:string)=>void}
export function AirTrafficLayer(props:Props){
 const host=useRef<HTMLDivElement>(null),force=useRef<(()=>void)|null>(null),latest=useRef(props);latest.current=props;
 useEffect(()=>{
  const engine=props.engine;if(!engine||!props.state.options.enabled)return;
  const scene=engine.viewer.scene,billboards=scene.primitives.add(new C.BillboardCollection({scene})),labels=scene.primitives.add(new C.LabelCollection({scene})),pool:C.Billboard[]=[];
  const label=labels.add({position:engine.aircraftPosition(0,0,0),show:false,font:'12px system-ui',fillColor:C.Color.WHITE,outlineColor:C.Color.BLACK,outlineWidth:3,style:C.LabelStyle.FILL_AND_OUTLINE,pixelOffset:new C.Cartesian2(15,-16)});
  const credit=new C.Credit('<a href="https://opensky-network.org/" target="_blank" rel="noopener noreferrer">OpenSky Network</a> · beobachteter Flugverkehr',true);engine.viewer.creditDisplay.addStaticCredit(credit);
  const occluder=new C.EllipsoidalOccluder(C.Ellipsoid.WGS84,C.Cartesian3.ZERO),plane=symbol(true),dot=symbol(false),world=new C.Cartesian3(),nextWorld=new C.Cartesian3();
  let last=0,lastFollow='',drawn:{id:string;lon:number;lat:number;height:number;rotation:number;screen:{x:number;y:number};position:{x:number;y:number;z:number}}[]=[];
  const project=(p:{lon:number;lat:number},height:number,target:C.Cartesian3)=>{if(engine.viewMode==='ae'&&p.lat<=-89.99)return null;C.Cartesian3.clone(engine.aircraftPosition(p.lon,p.lat,height),target);if(engine.viewMode==='globe'&&!occluder.isPointVisible(target))return null;return C.SceneTransforms.worldToWindowCoordinates(scene,target);}
  const update=()=>{
   if(performance.now()-last<160)return;last=performance.now();const {state}=latest.current,{options,selected}=state;
   if(selected&&options.follow&&!positionStale(selected)){const key=`${engine.viewMode}/${selected.id}/${selected.positionTime}`;if(key!==lastFollow){lastFollow=key;engine.followAircraft(selected.lon,selected.lat);}}else lastFollow='';
   occluder.cameraPosition=engine.viewer.camera.positionWC;
   const width=scene.canvas.clientWidth,height=scene.canvas.clientHeight,cell=width<650?38:30,limit=width<650?500:1600,occupied=new Set<string>();let count=0;drawn=[];label.show=false;
   const render=(p:Aircraft,chosen:boolean)=>{
    if(count>=limit&&!chosen)return;if(!chosen&&!matches(p,options))return;
    const h=Math.max(0,altitude(p)??0),screen=project(p,h,world);if(!screen||screen.x<0||screen.y<0||screen.x>width||screen.y>height)return;
    const key=`${Math.floor(screen.x/cell)}/${Math.floor(screen.y/cell)}`;if(!chosen&&occupied.has(key))return;occupied.add(key);
    const end=trackPoint(p,5000);let rotation:number|null=null;
    if(end&&!(engine.viewMode==='columbus'&&Math.abs(end.lon-p.lon)>180)){const target=project(end,h,nextWorld);if(target)rotation=screenRotation(screen,target);}
    let marker=pool[count];if(!marker){marker=billboards.add({position:C.Cartesian3.clone(world),width:22,height:22,verticalOrigin:C.VerticalOrigin.CENTER,horizontalOrigin:C.HorizontalOrigin.CENTER});pool.push(marker);}
    marker.id=`aircraft:${p.id}`;marker.position=C.Cartesian3.clone(world);marker.setImage(rotation===null?'airtraffic-dot':'airtraffic-plane',rotation===null?dot:plane);marker.rotation=rotation??0;marker.alignedAxis=C.Cartesian3.ZERO;marker.show=true;marker.width=marker.height=chosen?30:21;marker.color=chosen?C.Color.fromCssColorString('#ffe0a1'):positionStale(p)?C.Color.fromCssColorString('#8f9aab').withAlpha(.65):C.Color.fromCssColorString('#a6f1d6');
    if(chosen){label.show=true;label.position=C.Cartesian3.clone(world);label.text=p.callsign||p.id;label.id=marker.id;}
    drawn.push({id:p.id,lon:p.lon,lat:p.lat,height:h,rotation:marker.rotation,screen:{x:screen.x,y:screen.y},position:{x:world.x,y:world.y,z:world.z}});count++;
   };
   if(selected)render(selected,true);for(const p of state.aircraft)if(p.id!==selected?.id)render(p,false);
   for(let i=count;i<pool.length;i++)pool[i].show=false;
  };
  engine.aircraftPick=id=>latest.current.onSelect(id);
  const remove=scene.preRender.addEventListener(update);
  const removeMoveEnd=engine.viewer.camera.moveEnd.addEventListener(()=>{last=0;scene.requestRender();});
  const timer=setInterval(()=>{if(!document.hidden){last=0;scene.requestRender();}},30000);
  if(import.meta.env.DEV&&host.current)Object.defineProperty(host.current,'__airTrafficDiagnostics',{configurable:true,value:()=>({mode:engine.viewMode,count:drawn.length,total:latest.current.state.aircraft.length,selected:latest.current.state.selectedId,follow:latest.current.state.options.follow,markers:drawn})});
  force.current=()=>{last=0;update();scene.requestRender();};update();scene.requestRender();
  return()=>{force.current=null;clearInterval(timer);remove();removeMoveEnd();engine.aircraftPick=null;if(!engine.viewer.isDestroyed()){engine.viewer.creditDisplay.removeStaticCredit(credit);scene.primitives.remove(billboards);scene.primitives.remove(labels);scene.requestRender();}if(host.current)delete(host.current as unknown as Record<string,unknown>).__airTrafficDiagnostics;};
 },[props.engine,props.state.options.enabled]);
 useEffect(()=>{force.current?.();props.engine?.viewer.scene.requestRender();},[props.engine,props.state.aircraft,props.state.options,props.state.selectedId,props.mode]);
 return props.state.options.enabled?<div ref={host} data-testid="airtraffic-layer" aria-hidden="true"/>:null;
}
