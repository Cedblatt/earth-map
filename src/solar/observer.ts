import { solarAltitude, solarHourAngle, solarPosition, SOLAR_MAX_TIME, SOLAR_MIN_TIME } from './astronomy';
import type { LonLat } from '../geo/AzimuthalEquidistant';
const RAD = Math.PI / 180;
export const utcDay = (time: number) => Math.floor(time / 86400000) * 86400000;
export function validObserver(point: LonLat) {
  return Number.isFinite(point.lon) && Number.isFinite(point.lat) && Math.abs(point.lon) <= 180 && Math.abs(point.lat) <= 90;
}
/** Azimuth clockwise from geographic north; undefined at zenith/nadir and poles. */
export function observerSun(point: LonLat, time: number) {
  if (!validObserver(point)) throw new RangeError('Ungültiger Beobachterort.');
  const sun = solarPosition(time), h = solarHourAngle(point.lon, sun) * RAD;
  const lat = point.lat * RAD, dec = sun.declination * RAD;
  const east = -Math.cos(dec) * Math.sin(h);
  const north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(h);
  const azimuth = Math.abs(point.lat) > 89.999999 || Math.hypot(east, north) < 1e-9 ? null : (Math.atan2(east, north) / RAD + 360) % 360;
  return { altitude: solarAltitude(point.lon, point.lat, sun), azimuth, hourAngle: solarHourAngle(point.lon, sun) };
}
export interface SunEvent { time: number; rising: boolean }
export interface AltitudeSample { time: number; altitude: number }
export function altitudeDay(point: LonLat, time: number): AltitudeSample[] {
  const start = utcDay(time);
  return Array.from({ length: 289 }, (_, i) => ({ time: start + i * 300000, altitude: observerSun(point, Math.min(SOLAR_MAX_TIME, start + i * 300000)).altitude }));
}
/** UTC calendar day, 5-min bracketing and <1s bisection. Flat unobstructed sea horizon.
 * Tangential contact without crossing is not reported as a rise/set event.
 */
export function solarEvents(point: LonLat, time: number, threshold = -.833) {
  const samples = altitudeDay(point, time), events: SunEvent[] = [];
  let aboveMs = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i], va = a.altitude - threshold, vb = b.altitude - threshold;
    if ((va >= 0) !== (vb >= 0)) {
      let lo = a.time, hi = b.time;
      while (hi - lo > 500) {
        const mid = (lo + hi) / 2, vm = observerSun(point, mid).altitude - threshold;
        if ((vm >= 0) === (va >= 0)) lo = mid; else hi = mid;
      }
      const event = { time: (lo + hi) / 2, rising: vb >= 0 };
      events.push(event);
      aboveMs += event.rising ? b.time - event.time : event.time - a.time;
    } else if (va >= 0) aboveMs += b.time - a.time;
  }
  const state = events.length ? 'crossings' : samples.every(p => p.altitude >= threshold) ? 'above' : 'below';
  return { events, aboveMs, state } as const;
}
export interface SolarTrackPoint extends LonLat { time: number }
/** Geographic subsolar ground path, NOT the physical orbit of the Sun. */
export function solarDayTrack(time: number): SolarTrackPoint[] {
  const start = utcDay(time);
  return Array.from({ length: 289 }, (_, i) => {
    const t = Math.min(SOLAR_MAX_TIME, start + i * 300000), s = solarPosition(t);
    return { time: t, lon: s.subsolarLon, lat: s.subsolarLat };
  });
}
/** Subsolar points at identical UTC clock time on each day of selected year. */
export function solarAnalemma(time: number): SolarTrackPoint[] {
  const date = new Date(time), year = date.getUTCFullYear(), start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1), clock = ((time % 86400000) + 86400000) % 86400000;
  const points: SolarTrackPoint[] = [];
  for (let day = start; day < end; day += 86400000) {
    const t = day + clock;
    if (t < SOLAR_MIN_TIME || t > SOLAR_MAX_TIME) continue;
    const s = solarPosition(t); points.push({ time: t, lon: s.subsolarLon, lat: s.subsolarLat });
  }
  return points;
}
