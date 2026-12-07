import {describe,it,expect} from 'vitest';
import {twoline2satrec,sgp4} from 'satellite.js';
import {compile,positionAt,pathsAt,periodMinutes,splitPath,matchesCategory,searchCatalog,type Elements,type CatalogEntry,type Position} from './orbits';
// Vallado SGP4 verification case 00005, epoch 2000 day 179.78495062.
const tle1='1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753';
const tle2='2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667';
const elements={OBJECT_NAME:'VANGUARD 1',NORAD_CAT_ID:5,EPOCH:'2000-06-27T18:50:19.733568',MEAN_MOTION:10.82419157,ECCENTRICITY:.1859667,INCLINATION:34.2682,RA_OF_ASC_NODE:348.7242,ARG_OF_PERICENTER:331.7664,MEAN_ANOMALY:19.3264,BSTAR:.000028098,MEAN_MOTION_DOT:.00000023,MEAN_MOTION_DDOT:0,EPHEMERIS_TYPE:0,CLASSIFICATION_TYPE:'U',ELEMENT_SET_NO:475,REV_AT_EPOCH:41366} as unknown as Elements;
const entry=(id=5,groups=['stations']):CatalogEntry=>({elements:{...elements,NORAD_CAT_ID:id,OBJECT_NAME:id===25544?'ISS (ZARYA)':'VANGUARD 1'},groups,retrievedAt:new Date().toISOString(),stale:false});
const epoch=Date.parse(elements.EPOCH+'Z');
describe('Satelliten-SGP4',()=>{
 it('trifft Vallados TEME-Referenzposition bei t=0',()=>{const s=sgp4(twoline2satrec(tle1,tle2),0);expect(s).not.toBeNull();if(s&&s.position){expect(s.position.x).toBeCloseTo(7022.46529266,4);expect(s.position.y).toBeCloseTo(-1400.08296755,4);expect(s.position.z).toBeCloseTo(.03995155,4);}});
 it('OMM und TLE ergeben dieselbe geografische Position',()=>{const a=positionAt(compile(elements)!,5,epoch),b=positionAt(twoline2satrec(tle1,tle2),5,epoch);expect(a).not.toBeNull();expect(a!.lat).toBeCloseTo(b!.lat,4);expect(a!.lon).toBeCloseTo(b!.lon,4);expect(a!.altitude).toBeCloseTo(b!.altitude,0);});
 it('berechnet endliche WGS84-Koordinaten, Höhe und TEME-Geschwindigkeit',()=>{const p=positionAt(compile(elements)!,5,epoch)!;expect(Math.abs(p.lat)).toBeLessThan(35);expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);expect(p.altitude).toBeGreaterThan(100000);expect(p.velocity).toBeGreaterThan(5);expect(p.velocity).toBeLessThan(12);});
 it('bewegt sich durch Bahnrechnung bei geändertem Zeitpunkt',()=>{const r=compile(elements)!;const a=positionAt(r,5,epoch)!,b=positionAt(r,5,epoch+600000)!;expect(Math.abs(a.lat-b.lat)+Math.abs(a.lon-b.lon)).toBeGreaterThan(10);});
 it('erzeugt Bahn und zeitlich getrennte Bodenspuren',()=>{const p=pathsAt(compile(elements)!,elements,epoch,2);expect(p.orbit.length).toBe(241);expect(p.past.at(-1)!.time).toBe(epoch);expect(p.future[0].time).toBe(epoch);expect(p.future.at(-1)!.time-epoch).toBe(7200000);expect(periodMinutes(elements)).toBeCloseTo(133.035,2);});
 it('weist ungültige Elemente und Zeiten zurück',()=>{expect(compile({...elements,MEAN_MOTION:0})).toBeNull();expect(compile({...elements,EPOCH:'kaputt'})).toBeNull();expect(positionAt(compile(elements)!,5,NaN)).toBeNull();});
});
const point=(lon:number,lat=0):Position=>({id:5,lon,lat,altitude:400000,velocity:7.6,time:0});
describe('Satelliten-Projektion und Auswahl',()=>{
 it('trennt Columbus an ±180°',()=>{const s=splitPath([point(170),point(179),point(-179),point(-170)],'columbus');expect(s.length).toBe(2);for(const p of s)expect(Math.abs(p[0].lon-p.at(-1)!.lon)).toBeLessThan(180);});
 it('zerlegt AE am Südpol statt eine Sehne durch die Karte zu zeichnen',()=>{const s=splitPath([point(0,-85),point(1,-86),point(5,-89),point(150,-86),point(151,-85)],'ae');expect(s.length).toBe(2);});
 it('behält die räumliche Globusbahn an der Datumsgrenze zusammen',()=>{expect(splitPath([point(179),point(-179)],'globe').length).toBe(1);});
 it('behandelt überlappende Kategorien als Vereinigungsmenge',()=>{expect(matchesCategory(entry(),['stations','weather'])).toBe(true);expect(matchesCategory(entry(),[])).toBe(false);expect(matchesCategory(entry(25544),['iss'])).toBe(true);});
 it('sucht Namen, NORAD und ISS-Alias mit begrenzten Ergebnissen',()=>{const list=[entry(),entry(25544)];expect(searchCatalog(list,'25544')[0].elements.NORAD_CAT_ID).toBe(25544);expect(searchCatalog(list,'zarya')[0].elements.NORAD_CAT_ID).toBe(25544);expect(searchCatalog(list,'vanguard').length).toBe(1);expect(searchCatalog(list,'').length).toBe(0);});
});
