import { json2satrec, propagate, gstime, eciToGeodetic, degreesLat, degreesLong, type OMMJsonObject, type SatRec } from 'satellite.js';
export const CATEGORIES=[['active','Alle aktiven'],['stations','Raumstationen'],['iss','ISS'],['starlink','Starlink'],['gps-ops','GPS'],['weather','Wetter'],['resource','Erdbeobachtung'],['geo','Geostationär'],['amateur','Amateurfunk']] as const;
export type Category=typeof CATEGORIES[number][0];
export type Elements=OMMJsonObject & {OBJECT_NAME:string;NORAD_CAT_ID:number;EPOCH:string;MEAN_MOTION:number;INCLINATION:number};
export interface CatalogEntry{elements:Elements;groups:string[];retrievedAt:string;stale:boolean}
export interface Position{id:number;lon:number;lat:number;altitude:number;velocity:number;time:number}
export interface Paths{orbit:Position[];past:Position[];future:Position[]}
export interface Snapshot{time:number;positions:Position[];selected:Position|null;paths:Paths|null;invalid:number;duration:number}
export const epochTime=(epoch:string)=>Date.parse(epoch.endsWith('Z')?epoch:epoch+'Z');
export function compile(elements:Elements):SatRec|null{try{if(!Number.isFinite(epochTime(elements.EPOCH))||!(Number(elements.MEAN_MOTION)>0))return null;const record=json2satrec(elements);return record.error?null:record;}catch{return null;}}
export function positionAt(record:SatRec,id:number,time:number):Position|null{
 if(!Number.isFinite(time))return null;
 try{const date=new Date(time),state=propagate(record,date);if(!state||!state.position||!state.velocity)return null;
 const g=eciToGeodetic(state.position,gstime(date));const p={id,lon:degreesLong(g.longitude),lat:degreesLat(g.latitude),altitude:g.height*1000,velocity:Math.hypot(state.velocity.x,state.velocity.y,state.velocity.z),time};
 return [p.lon,p.lat,p.altitude,p.velocity].every(Number.isFinite)&&p.altitude>=0&&p.altitude<100000000?p:null;
 }catch{return null;}
}
export function periodMinutes(elements:Elements){return 1440/Number(elements.MEAN_MOTION);}
export function pathsAt(record:SatRec,elements:Elements,time:number,hours:number):Paths{
 const id=Number(elements.NORAD_CAT_ID),period=periodMinutes(elements)*60000;
 const sample=(start:number,end:number,count:number)=>{const out:Position[]=[];for(let i=0;i<=count;i++){const p=positionAt(record,id,start+(end-start)*i/count);if(p)out.push(p);}return out;};
 return{orbit:sample(time-period*.5,time+period*.5,240),past:sample(time-hours*3600000,time,240),future:sample(time,time+hours*3600000,240)};
}
/** Split native longitude wrap and AE antipodal singularities instead of bridging the map. */
export function splitPath(path:Position[],mode:'ae'|'globe'|'columbus'):Position[][]{
 const out:Position[][]=[];let current:Position[]=[];
 for(const p of path){const previous=current.at(-1),gap=previous&&Math.abs(p.lon-previous.lon)>180;
 if((mode==='columbus'&&gap)||(mode==='ae'&&(p.lat< -88||(previous&&previous.lat< -80&&Math.abs(p.lon-previous.lon)>45)))){if(current.length>1)out.push(current);current=[];if(p.lat< -88&&mode==='ae')continue;}
 current.push(p);}
 if(current.length>1)out.push(current);return out;
}
export function matchesCategory(entry:CatalogEntry,groups:Category[]){return groups.some(group=>group==='iss'?Number(entry.elements.NORAD_CAT_ID)===25544:entry.groups.includes(group));}
export function searchCatalog(entries:CatalogEntry[],query:string){const q=query.trim().toLowerCase();if(!q)return[];return entries.filter(e=>String(e.elements.NORAD_CAT_ID)===q||e.elements.OBJECT_NAME.toLowerCase().includes(q)||(Number(e.elements.NORAD_CAT_ID)===25544&&['iss','zarya','zarya iss'].includes(q))).sort((a,b)=>Number(String(b.elements.NORAD_CAT_ID)===q)-Number(String(a.elements.NORAD_CAT_ID)===q)).slice(0,40);}
