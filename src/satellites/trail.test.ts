import {describe,it,expect} from 'vitest';
import {calculateTrail,trailPlan,trailPrefix,MAX_TRAIL_POINTS} from './trail';
import {splitPath,type Elements} from './orbits';
const elements={OBJECT_NAME:'VANGUARD 1',NORAD_CAT_ID:5,EPOCH:'2000-06-27T18:50:19.733568',MEAN_MOTION:10.82419157,ECCENTRICITY:.1859667,INCLINATION:34.2682,RA_OF_ASC_NODE:348.7242,ARG_OF_PERICENTER:331.7664,MEAN_ANOMALY:19.3264,BSTAR:.000028098,MEAN_MOTION_DOT:.00000023,MEAN_MOTION_DDOT:0,EPHEMERIS_TYPE:0,CLASSIFICATION_TYPE:'U',ELEMENT_SET_NO:475,REV_AT_EPOCH:41366} as unknown as Elements;
const epoch=Date.parse(elements.EPOCH+'Z');
describe('Dauerhafte Satellitenspur',()=>{
 it('begrenzt Jahresmuster und enthält exaktes Ende',()=>{const p=trailPlan(elements,epoch,365);expect(p.count).toBeLessThanOrEqual(MAX_TRAIL_POINTS+1);expect(p.end-p.start).toBe(365*86400000);expect(p.start+(p.count-1)*p.step).toBe(p.end);});
 it('verwirft ungültige Zeiträume',()=>{for(const days of [0,-1,367,NaN])expect(()=>trailPlan(elements,epoch,days)).toThrow();});
 it('berechnet echte Bewegung und erhält vorherige Punkte beim Wachsen',async()=>{let progress=0;const d=await calculateTrail(elements,epoch,.25,n=>progress=n);expect(progress).toBe(1);expect(d.segments.flat().length).toBeGreaterThan(30);const first=trailPrefix(d,.25).flat(),second=trailPrefix(d,.5).flat();expect(second.slice(0,first.length)).toEqual(first);expect(second.length).toBeGreaterThan(first.length);expect(trailPrefix(d,1)).toEqual(d.segments);expect(trailPrefix(d,0).flat().length).toBe(1);});
 it('trennt Datumsgrenzensprünge der Langzeitspur',async()=>{const d=await calculateTrail(elements,epoch,1);for(const section of d.segments)for(const segment of splitPath(section,'columbus'))for(let i=1;i<segment.length;i++)expect(Math.abs(segment[i].lon-segment[i-1].lon)).toBeLessThanOrEqual(180);});
});
