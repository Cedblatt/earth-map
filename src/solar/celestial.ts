import { Body, GeoVector, RotateVector, Rotation_EQJ_EQD, EquatorFromVector, SiderealTime, Illumination, MoonPhase, SearchMoonQuarter, NextMoonQuarter, KM_PER_AU } from 'astronomy-engine';
import { solarPosition, wrapLongitude, SOLAR_MIN_TIME, SOLAR_MAX_TIME } from './astronomy';
export type CelestialBody = 'sun' | 'moon';
export interface BodyPoint { time:number; lon:number; lat:number; }
export const QUARTER_NAMES = ['Neumond','Erstes Viertel','Vollmond','Letztes Viertel'];
export function moonPoint(time:number):BodyPoint & {distanceKm:number;rightAscension:number} {
  if(!Number.isFinite(time)||time<SOLAR_MIN_TIME||time>SOLAR_MAX_TIME)throw new RangeError('Mondzeit außerhalb 1900–2100.');
  const date=new Date(time), vector=RotateVector(Rotation_EQJ_EQD(date),GeoVector(Body.Moon,date,true));
  const eq=EquatorFromVector(vector);
  return {time,lon:wrapLongitude(15*(eq.ra-SiderealTime(date))),lat:eq.dec,distanceKm:eq.dist*KM_PER_AU,rightAscension:eq.ra};
}
export function sunPoint(time:number):BodyPoint { const s=solarPosition(time);return {time,lon:s.subsolarLon,lat:s.subsolarLat}; }
export function phaseName(angle:number) {
  const a=((angle%360)+360)%360;
  if(a<1||a>359)return 'Neumond'; if(Math.abs(a-90)<1)return 'Erstes Viertel';
  if(Math.abs(a-180)<1)return 'Vollmond';if(Math.abs(a-270)<1)return 'Letztes Viertel';
  return a<90?'Zunehmende Sichel':a<180?'Zunehmender Mond':a<270?'Abnehmender Mond':'Abnehmende Sichel';
}
export function moonState(time:number) {
 const date=new Date(time),phaseAngle=MoonPhase(date),info=Illumination(Body.Moon,date);
 return {...moonPoint(time),phaseAngle,illumination:info.phase_fraction,waxing:phaseAngle<180,name:phaseName(phaseAngle)};
}
/** Four next principal phases, calculated once per UTC day by the UI. */
export function phaseEvents(day:number) {
 let q=SearchMoonQuarter(new Date(day));const events=[];
 for(let i=0;i<5;i++){events.push({time:q.time.date.getTime(),name:QUARTER_NAMES[q.quarter]});q=NextMoonQuarter(q);}
 return events;
}
/** Anchored to a UTC hour: animation updates the marker, not thousands of vertices every frame. */
export function bodyTrack(body:CelestialBody,time:number,days:number,direction:'past'|'future'):BodyPoint[] {
 const duration=Math.max(1,Math.min(30,days))*86400000;
 const anchor=Math.floor(time/3600000)*3600000;
 const start=Math.max(SOLAR_MIN_TIME,direction==='past'?anchor-duration:anchor);
 const end=Math.min(SOLAR_MAX_TIME,direction==='past'?anchor:anchor+duration);
 const count=Math.ceil((end-start)/600000); // <= 4321 points, 10-minute steps.
 const point=body==='sun'?sunPoint:moonPoint;
 return Array.from({length:count+1},(_,i)=>point(start+(end-start)*i/Math.max(1,count)));
}
/** Raster-independent illuminated disc; north-up schematic, not local parallactic orientation. */
export function phaseScanline(y:number,fraction:number,waxing:boolean) {
 const edge=Math.sqrt(Math.max(0,1-y*y)),terminator=(1-2*fraction)*edge;
 return waxing?{x1:terminator,x2:edge}:{x1:-edge,x2:-terminator};
}
