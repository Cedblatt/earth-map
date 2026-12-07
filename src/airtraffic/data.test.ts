import {describe,it,expect} from 'vitest';
import {decodeAircraft,defaults,matches,searchAircraft,screenRotation,trackPoint,positionStale,altitude} from './data';
const time=1700000000,row:unknown[]=['abc123',' DLH123 ','Germany',time-10,time,8,50,10000,false,220,90,1,null,10200,null,false,0];
const flight=()=>decodeAircraft([row],time)[0];
describe('air traffic fields',()=>{
 it('decodes real state-vector structure with SI units',()=>{const p=flight();expect(p.callsign).toBe('DLH123');expect(p.id).toBe('abc123');expect(p.speed).toBe(220);expect(p.track).toBe(90);expect(altitude(p)).toBe(10200);});
 it('rejects invalid coordinates, IDs and absent position time',()=>{expect(decodeAircraft([[...row.slice(0,5),null,50],[null],row.map((v,i)=>i===6?91:v),row.map((v,i)=>i===3?null:v)],time)).toHaveLength(0);});
 it('retains legitimate zero coordinates and zero speed',()=>{const p=decodeAircraft([row.map((v,i)=>[5,6,9,10].includes(i)?0:v)],time)[0];expect(p.lon).toBe(0);expect(p.lat).toBe(0);expect(p.speed).toBe(0);expect(p.track).toBe(0);});
 it('keeps unavailable measurements null',()=>{const p=decodeAircraft([row.map((v,i)=>[7,9,10,11,13].includes(i)?null:v)],time)[0];expect(altitude(p)).toBeNull();expect(p.track).toBeNull();expect(p.speed).toBeNull();});
 it('rejects old and future positions and deduplicates IDs',()=>{expect(decodeAircraft([row,row],time)).toHaveLength(1);expect(decodeAircraft([row],time+1900)).toHaveLength(0);expect(decodeAircraft([row],time-100)).toHaveLength(0);});
 it('searches callsign and ICAO case insensitively',()=>{expect(searchAircraft([flight()],'dlh')).toHaveLength(1);expect(searchAircraft([flight()],'ABC')).toHaveLength(1);expect(searchAircraft([flight()],'')).toHaveLength(0);});
 it('filters altitude and ground status without treating missing height as zero',()=>{expect(matches(flight(),{...defaults,minimumAltitude:11000})).toBe(false);expect(matches({...flight(),onGround:true},defaults)).toBe(false);expect(matches({...flight(),geoAltitude:null,baroAltitude:null},{...defaults,maximumAltitude:20000})).toBe(false);});
 it('projects north and east geographic bearings',()=>{expect(trackPoint({...flight(),track:0})!.lat).toBeGreaterThan(50);expect(trackPoint(flight())!.lon).toBeGreaterThan(8);expect(trackPoint({...flight(),track:null})).toBeNull();});
 it('wraps date line and handles pole proximity',()=>{const p=trackPoint({lon:179.999,lat:0,track:90})!;expect(p.lon).toBeLessThan(0);const q=trackPoint({lon:0,lat:89.999,track:0})!;expect(Number.isFinite(q.lon)&&Math.abs(q.lat)<=90).toBe(true);});
 it('uses counter-clockwise billboard screen rotation',()=>{expect(screenRotation({x:0,y:0},{x:0,y:-1})).toBeCloseTo(0);expect(screenRotation({x:0,y:0},{x:1,y:0})).toBeCloseTo(-Math.PI/2);expect(screenRotation({x:0,y:0},{x:0,y:0})).toBeNull();});
 it('marks source-position age rather than retrieval age',()=>{expect(positionStale(flight(),time*1000)).toBe(false);expect(positionStale(flight(),(time+121)*1000)).toBe(true);});
});
