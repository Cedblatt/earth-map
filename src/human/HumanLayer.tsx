import {useEffect,useRef} from 'react';
import * as C from 'cesium';
import type {EarthEngine} from '../engine/EarthEngine';
import {HumanRenderer,type HumanStatus} from './HumanRenderer';
import type {City,HumanOptions} from './data';
import type {ViewMode} from '../types';
import './human.css';
export function HumanLayer({engine,options,onStatus}:{engine:EarthEngine|null;options:HumanOptions;onStatus:(s:HumanStatus)=>void}){
 const host=useRef<HTMLDivElement>(null),renderer=useRef<HumanRenderer|null>(null),latest=useRef(options);latest.current=options;
 const active=options.population||options.urban||options.lights;
 useEffect(()=>{if(!engine||!active)return;const names=[options.population?'CIESIN GPWv4 Rev.11 (2020)':null,options.urban?'NASA MODIS MCD12Q1 (2024)':null,options.lights?'NASA VIIRS Black Marble (2016)':null].filter(Boolean).join(' · ');const credit=new C.Credit(`${names} · NASA GIBS`,true);engine.viewer.creditDisplay.addStaticCredit(credit);engine.viewer.scene.requestRender();return()=>{if(!engine.viewer.isDestroyed())engine.viewer.creditDisplay.removeStaticCredit(credit);};},[engine,active,options.population,options.urban,options.lights]);
 useEffect(()=>{if(!engine||!host.current||!active)return;const r=new HumanRenderer(host.current,engine,latest.current,onStatus);renderer.current=r;return()=>{r.destroy();renderer.current=null;};},[engine,active,onStatus]);
 useEffect(()=>renderer.current?.set(options),[options]);
 return active?<div className="human-canvas" data-testid="human-layer" ref={host} aria-hidden="true"/>:null;
}
export function HumanCities({engine,enabled,cities,mode,selected,onSelect}:{engine:EarthEngine|null;enabled:boolean;cities:City[];mode:ViewMode;selected:City|null;onSelect:(city:City)=>void}){
 const host=useRef<HTMLDivElement>(null),latest=useRef({cities,selected,onSelect,mode});latest.current={cities,selected,onSelect,mode};
 useEffect(()=>{if(!engine||!enabled||!cities.length)return;const scene=engine.viewer.scene,points=scene.primitives.add(new C.PointPrimitiveCollection()),labels=scene.primitives.add(new C.LabelCollection({scene})),lines=scene.primitives.add(new C.PolylineCollection());
 const credit=new C.Credit('JRC GHSL UCDB R2024A · urbane Zentren / Bevölkerung 2025',true);engine.viewer.creditDisplay.addStaticCredit(credit);
 let key='',last=0,drawn=0;const update=()=>{if(performance.now()-last<140)return;last=performance.now();const {cities,selected,mode}=latest.current;const distance=mode==='ae'?engine.viewer.camera.position.z:Math.abs(engine.viewer.camera.positionCartographic.height),threshold=distance>8e6?1e7:distance>2e6?3e6:1e6;
 const next=`${mode}/${threshold}/${selected?.id}/${distance<3e6}`;if(next===key)return;key=next;points.removeAll();labels.removeAll();lines.removeAll();drawn=0;
 for(const city of cities){if(city.population<threshold&&city.id!==selected?.id)continue;drawn++;const position=engine.satellitePosition(city.lon,city.lat,1800,true),id=`human-city:${city.id}`,chosen=selected?.id===city.id;
 points.add({position,id,pixelSize:chosen?10:city.population>=1e7?6:4,color:C.Color.fromCssColorString(chosen?'#ffffff':'#ffbc7b'),outlineColor:C.Color.BLACK,outlineWidth:1});
 if(city.population>=1e7||chosen)labels.add({position,id,text:city.name,font:'11px system-ui',fillColor:C.Color.fromCssColorString('#ffe2bd'),outlineColor:C.Color.BLACK,outlineWidth:2,style:C.LabelStyle.FILL_AND_OUTLINE,pixelOffset:new C.Cartesian2(7,-8),scaleByDistance:new C.NearFarScalar(1e5,1,3e7,.7)});
 const screen=engine.weatherScreen(city);const inView=!!screen&&screen.x>=-40&&screen.y>=-40&&screen.x<=engine.viewer.canvas.clientWidth+40&&screen.y<=engine.viewer.canvas.clientHeight+40;
 if(chosen||(distance<3e6&&inView&&drawn<=100)){for(const polygon of city.polygons)for(const ring of polygon){let segment:C.Cartesian3[]=[];const flush=()=>{if(segment.length>1)lines.add({positions:segment,width:chosen?2:1,material:C.Material.fromType('Color',{color:C.Color.fromCssColorString('#ffad70').withAlpha(.8)})});segment=[];};for(let i=0;i<ring.length;i++){const p=ring[i];if((mode==='ae'&&p[1]<-88)||(mode==='columbus'&&i>0&&Math.abs(p[0]-ring[i-1][0])>180)){flush();continue;}segment.push(engine.satellitePosition(p[0],p[1],1200,true));}flush();}}
 }
 scene.requestRender();};
 const removeMove=engine.viewer.camera.moveEnd.addEventListener(()=>{key='';update();});
 const remove=scene.postRender.addEventListener(update);engine.humanPick=id=>{const city=latest.current.cities.find(c=>c.id===id);if(city)latest.current.onSelect(city);};
 if(import.meta.env.DEV&&host.current)(host.current as HTMLDivElement&{__humanCities?:()=>unknown}).__humanCities=()=>({count:drawn,mode:latest.current.mode,selected:latest.current.selected?.id});update();
 return()=>{engine.humanPick=null;remove();removeMove();if(!engine.viewer.isDestroyed()){engine.viewer.creditDisplay.removeStaticCredit(credit);scene.primitives.remove(points);scene.primitives.remove(labels);scene.primitives.remove(lines);scene.requestRender();}if(host.current)delete(host.current as HTMLDivElement&{__humanCities?:unknown}).__humanCities;};
 },[engine,enabled,cities,mode,selected?.id]);
 useEffect(()=>{engine?.viewer.scene.requestRender();},[engine,mode,selected]);
 return <div ref={host} data-testid="human-cities"/>;
}
