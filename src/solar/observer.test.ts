import { describe, expect, it } from 'vitest';
import { altitudeDay, observerSun, solarAnalemma, solarDayTrack, solarEvents, utcDay, validObserver } from './observer';
import { solarPosition, solarAltitude, SOLAR_MAX_TIME } from './astronomy';
import { splitSolarTrack } from './SolarGeometry';
const t = Date.UTC(2026,2,20,12);
describe('Beobachter und Sonnenbahnen',()=>{
  it('validiert Beobachter und UTC-Tag',()=>{expect(validObserver({lat:91,lon:0})).toBe(false);expect(validObserver({lat:0,lon:NaN})).toBe(false);expect(()=>observerSun({lat:100,lon:0},t)).toThrow();expect(utcDay(t)).toBe(Date.UTC(2026,2,20));});
  it('entspricht NOAA-Referenz für Colorado am 17.10.2003',()=>{const o=observerSun({lat:39.742476,lon:-105.1786},Date.UTC(2003,9,17,19,30,30));expect(o.azimuth!).toBeCloseTo(194.34,1);expect(o.altitude).toBeCloseTo(39.87,0);});
  it('entspricht vorhandener Sonnenhöhe',()=>{const p={lat:52.52,lon:13.405};expect(observerSun(p,t).altitude).toBeCloseTo(solarAltitude(p.lon,p.lat,solarPosition(t)),10);});
  it('steht am Sonnenpunkt im Zenit ohne definierten Azimut',()=>{const s=solarPosition(t),o=observerSun({lat:s.subsolarLat,lon:s.subsolarLon},t);expect(o.altitude).toBeCloseTo(90,5);expect(o.azimuth).toBeNull();});
  it('hat morgens Ost-, abends Westazimut am Äquator',()=>{expect(observerSun({lat:0,lon:0},Date.UTC(2026,2,20,6)).azimuth!).toBeCloseTo(90,0);expect(observerSun({lat:0,lon:0},Date.UTC(2026,2,20,18)).azimuth!).toBeCloseTo(270,0);});
  it('liefert plausible Äquinoktien-Ereignisse',()=>{const r=solarEvents({lat:0,lon:0},t);expect(r.events).toHaveLength(2);expect(r.events[0].rising).toBe(true);expect(new Date(r.events[0].time).getUTCHours()).toBe(6);expect(new Date(r.events[1].time).getUTCHours()).toBe(18);expect(r.aboveMs/3600000).toBeGreaterThan(12);expect(r.aboveMs/3600000).toBeLessThan(12.3);for(const e of r.events)expect(observerSun({lat:0,lon:0},e.time).altitude).toBeCloseTo(-.833,2);});
  it('erkennt Polartag/-nacht beider Hemisphären',()=>{for(const lat of [80,-80]){expect(solarEvents({lat,lon:0},Date.UTC(2026,lat>0?5:11,21,12)).state).toBe('above');expect(solarEvents({lat,lon:0},Date.UTC(2026,lat>0?11:5,21,12)).state).toBe('below');}});
  it('findet Dämmerung vor dem Sonnenaufgang',()=>{const p={lat:52.5,lon:13.4};expect(solarEvents(p,t,-6).events[0].time).toBeLessThan(solarEvents(p,t).events[0].time);});
  it('behandelt ±180° als denselben Ort',()=>{expect(observerSun({lat:20,lon:180},t).altitude).toBeCloseTo(observerSun({lat:20,lon:-180},t).altitude,9);});
  it('hält Tageskurve und Tagesbahn begrenzt',()=>{expect(altitudeDay({lat:0,lon:0},t)).toHaveLength(289);expect(solarDayTrack(t)).toHaveLength(289);expect(()=>altitudeDay({lat:0,lon:0},SOLAR_MAX_TIME)).not.toThrow();});
  it('berechnet 365/366 echte Jahres-Sonnenpunkte',()=>{const a=solarAnalemma(t),b=solarAnalemma(Date.UTC(2024,5,20,8));expect(a).toHaveLength(365);expect(b).toHaveLength(366);expect(Math.max(...a.map(p=>p.lat))).toBeCloseTo(23.44,1);expect(Math.min(...a.map(p=>p.lat))).toBeCloseTo(-23.44,1);for(const p of b)expect(new Date(p.time).getUTCHours()).toBe(8);});
  it('trennt Columbus an der Datumsgrenze ohne falsche Querlinie',()=>{const parts=splitSolarTrack(solarDayTrack(t),'columbus');expect(parts.length).toBeGreaterThan(1);for(const part of parts)for(let i=1;i<part.length;i++)expect(Math.abs(part[i].lon-part[i-1].lon)).toBeLessThan(180);});
});
