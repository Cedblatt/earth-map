import {useEffect,useRef} from 'react';
import * as C from 'cesium';
import type {EarthEngine} from '../engine/EarthEngine';import type {ViewMode} from '../types';
import {ae,DISC_RADIUS,type LonLat} from '../geo/AzimuthalEquidistant';
import {modelBodies,domePoint,spherePoint,localPoint,observerDirection,bezierRay,geographic,MODEL_STARS,type NativeModelOptions,type V3} from './modelMath';
class NativeRenderer{
 lines:C.PolylineCollection;points:C.PointPrimitiveCollection;labels:C.LabelCollection;hits:C.PointPrimitiveCollection;observerHit:C.PointPrimitive;private li=0;private pi=0;private stats={lines:0,points:0,mode:'ae',sun:{lon:0,lat:0},moon:{lon:0,lat:0},time:0,observer:{lon:0,lat:0},visibility:{sphere:false,sunTrack:false,moonTrack:false,dome:false}};
 constructor(private engine:EarthEngine){this.lines=engine.viewer.scene.primitives.add(new C.PolylineCollection());this.points=engine.viewer.scene.primitives.add(new C.PointPrimitiveCollection());this.labels=engine.viewer.scene.primitives.add(new C.LabelCollection());this.hits=engine.viewer.scene.primitives.add(new C.PointPrimitiveCollection());this.observerHit=this.hits.add({position:C.Cartesian3.fromDegrees(0,0),pixelSize:30,color:new C.Color(1,1,1,.01),id:'model-observer',show:false,disableDepthTestDistance:Number.POSITIVE_INFINITY});}
 update(options:NativeModelOptions,time:number,observerOrNull:LonLat|null,mode:ViewMode){
 this.li=0;this.pi=0;
 const observer=observerOrNull??{lon:15,lat:0},observerPlaced=!!observerOrNull;
 const bodies=modelBodies(time),dome=(v:V3)=>domePoint(geographic(v),options);
 const position=(p:V3):C.Cartesian3|null=>{if(!p.every(Number.isFinite))return null;if(mode==='ae')return new C.Cartesian3(p[0]||1e-7,p[1],Math.max(.35,p[2]));if(Math.hypot(p[0],p[1])>=DISC_RADIUS-1)return null;const g=ae.inverse(p[0],p[1]);return C.Cartesian3.fromDegrees(g.lon,g.lat,Math.max(1200,p[2]));};
 const line=(path:(V3|null)[],color:string,width=1)=>{let segment:C.Cartesian3[]=[],last:LonLat|null=null;const flush=()=>{if(segment.length<2){segment=[];return;}let l=this.lines.get(this.li++);if(!l)l=this.lines.add({positions:segment,width,material:C.Material.fromType('Color',{color:C.Color.fromCssColorString(color)})});else{l.positions=segment;l.width=width;l.material.uniforms.color=C.Color.fromCssColorString(color);l.show=true;}segment=[];};for(const p of path){const v=p&&position(p);let g:LonLat|null=null;if(p&&mode==='columbus'&&v)g=ae.inverse(p[0],p[1]);if(!v||(g&&last&&Math.abs(g.lon-last.lon)>180)){flush();}if(v)segment.push(v);last=g;}flush();};
 const point=(p:V3|null,color:string,size=6)=>{if(!p)return;const v=position(p);if(!v)return;let q=this.points.get(this.pi++);if(!q)q=this.points.add({position:v,pixelSize:size,color:C.Color.fromCssColorString(color),outlineColor:C.Color.BLACK,outlineWidth:1});else{q.position=v;q.pixelSize=size;q.color=C.Color.fromCssColorString(color);q.show=true;}};
 const sample=(fn:(angle:number)=>V3|null,n=72)=>Array.from({length:n+1},(_,i)=>fn(i*360/n));
 if(options.grid){for(let lat=-75;lat<=75;lat+=15)line(sample(lon=>{let p=ae.forward(lon,lat);return[p.x,p.y,.4];}),'#548d9480');for(let lon=-180;lon<180;lon+=30)line(Array.from({length:73},(_,i)=>{let p=ae.forward(lon,-89.9+i*179.9/72);return[p.x,p.y,.4] as V3;}),'#548d9480');}
 if(options.dome){for(let lat=-75;lat<=75;lat+=15)line(sample(lon=>domePoint({lon,lat},options)),'#86baffaa');for(let lon=-180;lon<180;lon+=30)line(Array.from({length:73},(_,i)=>domePoint({lon,lat:-90+i*180/72},options)),'#86baffaa');}
 const sp=(v:V3)=>spherePoint(v,observer,options.sphereRadius);
 if(options.sphere){line(sample(a=>localPoint(observer,Math.sin(a*Math.PI/180)*options.sphereRadius,Math.cos(a*Math.PI/180)*options.sphereRadius,2)),'#62ffe0',3);for(let elevation=15;elevation<90;elevation+=15)line(sample(a=>localPoint(observer,Math.cos(elevation*Math.PI/180)*Math.sin(a*Math.PI/180)*options.sphereRadius,Math.cos(elevation*Math.PI/180)*Math.cos(a*Math.PI/180)*options.sphereRadius,Math.sin(elevation*Math.PI/180)*options.sphereRadius)),'#70e5d0a0');for(let a=0;a<360;a+=30)line(Array.from({length:25},(_,i)=>{const el=i/24*Math.PI/2;return localPoint(observer,Math.cos(el)*Math.sin(a*Math.PI/180)*options.sphereRadius,Math.cos(el)*Math.cos(a*Math.PI/180)*options.sphereRadius,Math.sin(el)*options.sphereRadius);}),'#70d4bf70');}
 if(options.grid){const pole=bodies.sun,axis:V3=Math.abs(pole[2])<.9?[0,0,1]:[1,0,0];const cross=(a:V3,b:V3):V3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];const u=cross(pole,axis),m=Math.hypot(...u),unit=u.map(x=>x/m) as V3,v=cross(pole,unit);line(sample(a=>{const r=a*Math.PI/180,g=geographic(unit.map((x,i)=>x*Math.cos(r)+v[i]*Math.sin(r)) as V3);const p=ae.forward(g.lon,g.lat);return[p.x,p.y,.7];},144),'#dd9b8880',2);}
 if(options.sunTrack){if(options.sphere)line(sample(a=>{const v=bodies.sunOrbit(a);return observerDirection(v,observer).up>=0?sp(v):null;}),'#f8c16d',2);line(sample(a=>dome(bodies.sunOrbit(a))),'#f8c16d',2);line(sample(lon=>domePoint({lat:bodies.sunGeo.lat,lon},options)),'#e4aa7d70');}
 if(options.moonTrack){if(options.sphere)line(sample(a=>{const v=bodies.moonOrbit(a);return observerDirection(v,observer).up>=0?sp(v):null;}),'#c6cfe8',2);line(sample(a=>dome(bodies.moonOrbit(a))),'#c6cfe8',2);line(sample(lon=>domePoint({lat:bodies.moonGeo.lat,lon},options)),'#b9cbef70');}
 point(dome(bodies.sun),'#ffd06e',13);point(dome(bodies.moon),'#dce5f7',10);
 const observerPoint=observerPlaced?localPoint(observer,0,0,.4):null;
 if(observerPoint){const hit=position(observerPoint);if(hit){this.observerHit.position=hit;this.observerHit.show=true;}else this.observerHit.show=false;}else this.observerHit.show=false;
 if(observerPoint)point(observerPoint,'#5fe2c4',9);
 const named:[V3|null,string,string][]=[[dome(bodies.sun),'Sonne','#ffd06e'],[dome(bodies.moon),'Mond','#dce5f7'],[observerPoint,'Beobachter','#5fe2c4'],[options.sphere?localPoint(observer,0,0,options.sphereRadius):null,'Persönliche Himmelskuppel','#70e5d0']];named.forEach(([p,text,color],i)=>{const v=p&&position(p);let l=this.labels.get(i);if(!l)l=this.labels.add({position:v??C.Cartesian3.fromDegrees(0,0),text,font:'12px sans-serif',pixelOffset:new C.Cartesian2(0,-18),showBackground:true,backgroundColor:new C.Color(.02,.05,.08,.8)});l.show=!!v;if(v)l.position=v;l.fillColor=C.Color.fromCssColorString(color);});
 const ray=(v:V3,target:LonLat,color:string)=>{const dir=observerDirection(v,target);if(dir.up<=0)return;const start=localPoint(target,0,0,.5),end=dome(v);if(options.sphereRays)line([start,spherePoint(v,target,options.sphereRadius)],color,1.5);if(options.domeRays&&end){const t=localPoint(target,dir.east,dir.north,dir.up+.5),d:V3=[t[0]-start[0],t[1]-start[1],t[2]-start[2]];line(bezierRay(start,d,end,options.rayBend),color,1.5);}};
 const star=bodies.star(options.starLon,options.starLat);
 if(options.stars){for(let lat=-60;lat<=60;lat+=30){line(sample(lon=>dome(bodies.star(lon,lat))),'#d7b8ef60');if(options.sphere)line(sample(lon=>{const v=bodies.star(lon,lat);return observerDirection(v,observer).up>=0?sp(v):null;}),'#d7b8ef60');}}
 if(options.stars)for(const g of MODEL_STARS){const v=bodies.star(g.lon,g.lat);point(dome(v),'#debaff',4);if(options.sphere&&observerDirection(v,observer).up>0)point(sp(v),'#debaff',3);}
 if(options.target==='earth'){const source=options.source==='sun'?bodies.sun:options.source==='moon'?bodies.moon:star;for(let lat=-60;lat<=60;lat+=options.many?15:30)for(let lon=-180;lon<180;lon+=options.many?30:60)ray(source,{lon,lat},'#edc89190');if(options.source==='star')point(dome(star),'#ebaeff',11);}
 else if(options.source==='star'){for(const [i,g]of MODEL_STARS.entries())if(options.many||i%4===0)ray(bodies.star(g.lon,g.lat),observer,'#d7b8ef90');}
 else {ray(bodies.sun,observer,'#ffd06e');ray(bodies.moon,observer,'#dce5f7');}
 if(options.sphere){if(observerDirection(bodies.sun,observer).up>0)point(sp(bodies.sun),'#ffd06e',8);if(observerDirection(bodies.moon,observer).up>0)point(sp(bodies.moon),'#dce5f7',7);}
 for(let i=this.li;i<this.lines.length;i++)this.lines.get(i).show=false;for(let i=this.pi;i<this.points.length;i++)this.points.get(i).show=false;
 this.stats={lines:this.li,points:this.pi,mode,time,observer,sun:bodies.sunGeo,moon:bodies.moonGeo,visibility:{sphere:options.sphere,sunTrack:options.sunTrack,moonTrack:options.moonTrack,dome:options.dome}};this.engine.viewer.scene.requestRender();
 }
 diagnostics(){return this.stats;}
 destroy(){if(!this.engine.viewer.isDestroyed()){this.engine.viewer.scene.primitives.remove(this.lines);this.engine.viewer.scene.primitives.remove(this.points);this.engine.viewer.scene.primitives.remove(this.labels);this.engine.viewer.scene.primitives.remove(this.hits);this.engine.viewer.scene.requestRender();}}
}
export function NativeModelLayer({engine,options,time,observer,mode}:{engine:EarthEngine|null;options:NativeModelOptions;time:number;observer:LonLat|null;mode:ViewMode}){
 const renderer=useRef<NativeRenderer|null>(null),host=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!engine||!options.enabled)return;const r=new NativeRenderer(engine);renderer.current=r;if(import.meta.env.DEV&&host.current)Object.defineProperty(host.current,'__nativeModel',{configurable:true,value:()=>r.diagnostics()});return()=>{renderer.current=null;r.destroy();};},[engine,options.enabled]);
 useEffect(()=>{renderer.current?.update(options,time,observer,mode);},[options,time,observer,mode]);
 return options.enabled?<div ref={host} className="native-model-diagnostics" aria-hidden="true"/>:null;
}
