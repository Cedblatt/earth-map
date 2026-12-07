import { advect, interpolate, type WeatherFrame } from '../weather/fields';
import { isLand } from './mask';
import type { LonLat } from '../geo/AzimuthalEquidistant';
export type OceanKind='currents'|'sst';
export interface OceanFrame {
 kind:OceanKind;grid:WeatherFrame['grid'];fields:WeatherFrame['fields'];validTime:string;runTime?:string;retrievedAt:string;
 source:string;sourceUrl:string;classification:string;description:string;units:string;resolution:string;nativeResolution:string;
 cache:string;stale:boolean;warning?:string;
}
export interface OceanOptions {currents:boolean;sst:boolean;animated:boolean;density:number;speed:number;opacity:number}
export const INITIAL_OCEAN:OceanOptions={currents:false,sst:false,animated:true,density:900,speed:1,opacity:.7};
export function validateOcean(f:OceanFrame){const n=f?.grid?.nx*f?.grid?.ny;if(!['currents','sst'].includes(f?.kind)||!Number.isInteger(n)||n<100||n>1200000||Math.abs(f.grid.nx*f.grid.dx-360)>.01||f.grid.dy<=0||!Number.isFinite(Date.parse(f.validTime))||!Number.isFinite(Date.parse(f.retrievedAt)))throw Error('Ungültiges Ozeanraster.');for(const key of f.kind==='sst'?['value'] as const:['u','v'] as const){const a=f.fields?.[key];if(a?.length!==n||a.some(v=>v!==null&&!Number.isFinite(v)))throw Error('Unvollständige Ozeandaten.');}return f;}
/** Adapter only; coordinates/units are retained, never resampled into a weather grid. */
export function renderingFrame(f:OceanFrame):WeatherFrame{return{...f,layer:f.kind==='currents'?'wind':'temperature',level:'surface',hour:0,run:'ocean',runTime:f.runTime??f.validTime};}
export function oceanScalar(f:WeatherFrame,lon:number,lat:number){if(isLand(lon,lat))return null;if(f.layer!=='wind')return interpolate(f,'value',lon,lat);const u=interpolate(f,'u',lon,lat),v=interpolate(f,'v',lon,lat);return u===null||v===null?null:Math.hypot(u,v);}
/** Conservative four-cell wet mask; coast values never interpolated through a null. */
export function currentStep(f:WeatherFrame,p:LonLat,seconds:number):LonLat|null{
 if(isLand(p.lon,p.lat))return null;
 const u=interpolate(f,'u',p.lon,p.lat),v=interpolate(f,'v',p.lon,p.lat);if(u===null||v===null)return null;
 // Reject excessive geographic strides rather than crossing unresolved land.
 if(Math.hypot(u,v)*Math.abs(seconds)>12000)return null;
 const mid=advect(p,u,v,seconds/2),mu=interpolate(f,'u',mid.lon,mid.lat),mv=interpolate(f,'v',mid.lon,mid.lat);if(mu===null||mv===null)return null;
 const next=advect(p,mu,mv,seconds);
 for(const t of [.25,.5,.75,1]){const q=advect(p,mu,mv,seconds*t);if(oceanScalar(f,q.lon,q.lat)===null)return null;}
 return next;
}
export const SST_STOPS:[number,number,number,number][]=[[-2,21,32,106],[0,31,68,170],[8,26,158,210],[16,56,202,157],[22,190,218,66],[27,249,183,51],[32,229,66,42],[36,141,25,65]];
export function sstColor(_layer:unknown,value:number):[number,number,number,number]{let i=0;while(i<SST_STOPS.length-2&&value>SST_STOPS[i+1][0])i++;const a=SST_STOPS[i],b=SST_STOPS[i+1],t=Math.max(0,Math.min(1,(value-a[0])/(b[0]-a[0])));return[Math.round(a[1]+(b[1]-a[1])*t),Math.round(a[2]+(b[2]-a[2])*t),Math.round(a[3]+(b[3]-a[3])*t),255];}
export function inspectOcean(f:OceanFrame|null,p:LonLat){if(!f)return null;const r=renderingFrame(f),value=oceanScalar(r,p.lon,p.lat);if(value===null)return null;if(f.kind==='sst')return{value,bearing:null};const u=interpolate(r,'u',p.lon,p.lat)!,v=interpolate(r,'v',p.lon,p.lat)!;return{value,bearing:(Math.atan2(u,v)*180/Math.PI+360)%360};}
