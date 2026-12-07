import {ae,DISC_RADIUS} from '../geo/AzimuthalEquidistant';
import type {LonLat} from '../geo/AzimuthalEquidistant';
export type V3=[number,number,number];
export interface NativeModelOptions{enabled:boolean;domeSize:number;domeHeight:number;sphereRadius:number;rayBend:number;grid:boolean;dome:boolean;sphere:boolean;stars:boolean;sunTrack:boolean;moonTrack:boolean;domeRays:boolean;sphereRays:boolean;many:boolean;source:'sun'|'moon'|'star';target:'observer'|'earth';starLat:number;starLon:number;}
export const MODEL_DEFAULTS:NativeModelOptions={enabled:false,domeSize:1,domeHeight:9000000,sphereRadius:4000000,rayBend:1,grid:false,dome:true,sphere:true,stars:true,sunTrack:false,moonTrack:false,domeRays:false,sphereRays:false,many:false,source:'sun',target:'observer',starLat:30,starLon:0};
const R=Math.PI/180;export const wrap=(x:number)=>(x%360+540)%360-180;
export const scale=(p:V3,k:number):V3=>[p[0]*k,p[1]*k,p[2]*k];
export const add=(a:V3,b:V3):V3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const length=(a:V3)=>Math.hypot(...a);
export function rx(p:V3,degrees:number):V3{const a=degrees*R;return[p[0],p[1]*Math.cos(a)-p[2]*Math.sin(a),p[1]*Math.sin(a)+p[2]*Math.cos(a)];}
export function rz(p:V3,degrees:number):V3{const a=degrees*R;return[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a),p[2]];}
export function vector(lon:number,lat:number):V3{const a=lon*R,b=lat*R;return[Math.cos(b)*Math.cos(a),Math.cos(b)*Math.sin(a),Math.sin(b)];}
export function geographic(p:V3):LonLat{const l=length(p);return{lon:wrap(Math.atan2(p[1],p[0])/R),lat:Math.asin(Math.max(-1,Math.min(1,p[2]/l)))/R};}
/** Periods and epoch checked against exact target inline-0.js. Schematic, NOT ephemerides. */
export function modelBodies(time:number){
 const days=(time-Date.UTC(2017,0,1))/86400000,rotation=360*(days-78.5)*24/23.93447;
 const sunAngle=360*(days-78.5)/365.256363004,moonAngle=360*(days-.48)/27.321661,node=360*(days+301.996)/-6798.383;
 const sunOrbit=(angle:number)=>rx(vector(angle,0),23.44);
 const moonOrbit=(angle:number)=>rx(rz(rx(vector(angle,0),5.145),node),23.44);
 const sun=sunOrbit(sunAngle),moon=moonOrbit(moonAngle),earth=(p:V3)=>rz(p,-rotation);
 const dot=sun.reduce((a,x,i)=>a+x*moon[i],0);
 return{rotation,sunAngle,moonAngle,node,sun:earth(sun),moon:earth(moon),sunGeo:geographic(earth(sun)),moonGeo:geographic(earth(moon)),phase:(1-Math.max(-1,Math.min(1,dot)))/2,sunOrbit:(angle:number)=>earth(sunOrbit(angle)),moonOrbit:(angle:number)=>earth(moonOrbit(angle)),star:(lon:number,lat:number)=>earth(vector(lon,lat))};
}
export function domePoint(point:LonLat,options:NativeModelOptions):V3|null{
 const p=ae.forward(point.lon,point.lat),radius=options.domeSize*DISC_RADIUS,r=Math.hypot(p.x,p.y);
 if(r>radius+1e-5)return null;
 return[p.x,p.y,Math.sqrt(Math.max(0,1-r*r/(radius*radius)))*options.domeHeight];
}
export function observerDirection(direction:V3,observer:LonLat){
 const lon=observer.lon*R,lat=observer.lat*R;
 const east=-direction[0]*Math.sin(lon)+direction[1]*Math.cos(lon);
 const north=-direction[0]*Math.sin(lat)*Math.cos(lon)-direction[1]*Math.sin(lat)*Math.sin(lon)+direction[2]*Math.cos(lat);
 const up=direction[0]*Math.cos(lat)*Math.cos(lon)+direction[1]*Math.cos(lat)*Math.sin(lon)+direction[2]*Math.sin(lat);
 return{east,north,up,altitude:Math.asin(Math.max(-1,Math.min(1,up)))/R,azimuth:(Math.atan2(east,north)/R+360)%360};
}
export function localPoint(observer:LonLat,east:number,north:number,up:number):V3{
 const p=ae.forward(observer.lon,observer.lat),a=observer.lon*R;
 return[p.x+east*Math.cos(a)-north*Math.sin(a),p.y+east*Math.sin(a)+north*Math.cos(a),up];
}
export function spherePoint(direction:V3,observer:LonLat,radius:number):V3{const d=observerDirection(direction,observer);return localPoint(observer,d.east*radius,d.north*radius,d.up*radius);}
export function bezierRay(start:V3,direction:V3,end:V3,bend:number,samples=32):V3[]{
 const distance=length([end[0]-start[0],end[1]-start[1],end[2]-start[2]]),control=add(start,scale(direction,distance*bend/3));
 return Array.from({length:samples+1},(_,i)=>{const t=i/samples,u=1-t;return add(add(scale(start,u*u*u),scale(control,3*u*u*t)),scale(end,3*u*t*t+t*t*t));});
}
export const MODEL_STARS=Array.from({length:6},(_,i)=>Array.from({length:12},(_,j)=>({lat:i===0?-85:-90+i*30,lon:j*30}))).flat().concat([{lat:90,lon:0}]);
