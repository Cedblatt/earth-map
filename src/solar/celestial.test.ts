import { describe,it,expect } from 'vitest';
import { EclipticGeoMoon } from 'astronomy-engine';
import { moonPoint,moonState,sunPoint,bodyTrack,phaseEvents,phaseScanline } from './celestial';
import { solarPosition,SOLAR_MAX_TIME } from './astronomy';
import { splitSolarTrack } from './SolarGeometry';
describe('Sonne und Mond',()=>{
 it('Meeus Kapitel 47: 1992-04-12 geozentrischer Mondvektor',()=>{const m=EclipticGeoMoon(new Date('1992-04-12T00:00:00Z'));expect(m.lon).toBeCloseTo(133.162655,1);expect(m.lat).toBeCloseTo(-3.229126,1);expect(m.dist*149597870.7).toBeCloseTo(368409.7,-2);});
 it('Neumond/Finsternis 8. April 2024 und Mondpunkt',()=>{const m=moonState(Date.parse('2024-04-08T18:21:00Z'));expect(m.illumination).toBeLessThan(.0001);expect(Math.min(m.phaseAngle,360-m.phaseAngle)).toBeLessThan(.1);expect(m.lat).toBeGreaterThan(7.7);expect(m.lat).toBeLessThan(8.1);expect(m.lon).toBeGreaterThan(-96);expect(m.lon).toBeLessThan(-94);expect(m.distanceKm).toBeGreaterThan(359000);expect(m.distanceKm).toBeLessThan(361000);});
 it('Vollmond 25. März 2024',()=>{const m=moonState(Date.parse('2024-03-25T07:00Z'));expect(m.illumination).toBeGreaterThan(.999);expect(m.phaseAngle).toBeCloseTo(180,0);expect(m.name).toBe('Vollmond');});
 it('zunehmend und abnehmend',()=>{expect(moonState(Date.parse('2024-04-15T19:13Z')).waxing).toBe(true);expect(moonState(Date.parse('2024-04-02T03:15Z')).waxing).toBe(false);expect(moonState(Date.parse('2024-04-15T19:13Z')).illumination).toBeCloseTo(.5,1);});
 it('Phasensuche findet bekannten Neumond',()=>{const q=phaseEvents(Date.parse('2024-04-01T00:00Z')).find(e=>e.name==='Neumond')!;expect(Math.abs(q.time-Date.parse('2024-04-08T18:21Z'))).toBeLessThan(10*60000);});
 it('Sonnenpunkt stimmt exakt mit vorhandener Beleuchtung überein',()=>{const t=Date.parse('2026-06-21T12:00Z'),s=solarPosition(t),p=sunPoint(t);expect(p.lat).toBe(s.subsolarLat);expect(p.lon).toBe(s.subsolarLon);});
 it('globale Punkte gültig in allen Jahreszeiten',()=>{for(const y of [1900,2000,2026,2100])for(const month of [1,3,6,9,12]){const p=moonPoint(Date.UTC(y,month-1,15));expect(Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Math.abs(p.lat)<29).toBe(true);}});
 it('24h/30d-Spuren und Vergangenheitsrichtung',()=>{const t=Date.parse('2026-03-20T12:37Z'),path=bodyTrack('moon',t,30,'future');expect(path.length).toBe(4321);expect(path.at(-1)!.time-path[0].time).toBe(30*86400000);const past=bodyTrack('sun',t,1,'past');expect(past.length).toBe(145);expect(past.at(-1)!.time).toBe(Date.parse('2026-03-20T12:00Z'));});
 it('Datumsgrenze trennt nur native Columbus-Linien',()=>{const path=bodyTrack('moon',Date.parse('2026-03-20T12:00Z'),3,'future');const parts=splitSolarTrack(path,'columbus');expect(parts.length).toBeGreaterThan(1);expect(parts.every(p=>p.every((v,i)=>!i||Math.abs(v.lon-p[i-1].lon)<=180))).toBe(true);});
 it('Zeitgrenzen und ungültige Eingaben',()=>{expect(()=>moonPoint(NaN)).toThrow();expect(()=>moonPoint(SOLAR_MAX_TIME+1)).toThrow();expect(bodyTrack('moon',SOLAR_MAX_TIME,30,'future').every(p=>p.time<=SOLAR_MAX_TIME)).toBe(true);});
 it('Phasengrafik: Neu-/Halb-/Vollmond und zunehmende rechte Hälfte',()=>{expect(phaseScanline(0,0,true)).toEqual({x1:1,x2:1});expect(phaseScanline(0,1,true)).toEqual({x1:-1,x2:1});expect(phaseScanline(0,.5,true)).toEqual({x1:0,x2:1});expect(phaseScanline(0,.5,false)).toEqual({x1:-1,x2:-0});});
});
