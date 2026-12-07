/** NOAA Solar Calculator / Meeus, apparent geocentric Sun, UTC.
 * Geometric terminator: centre of Sun at 0° altitude; no refraction/terrain.
 * UTC approximates UT1 (sub-second difference); intended range 1900–2100.
 */
const RAD = Math.PI / 180;
export const wrapLongitude = (v: number) => ((v + 180) % 360 + 360) % 360 - 180;
const wrap360 = (v: number) => ((v % 360) + 360) % 360;
export interface SolarPosition {
  time: number; julianDay: number; declination: number; subsolarLon: number;
  subsolarLat: number; greenwichHourAngle: number; equationOfTime: number;
  vector: [number, number, number];
}
export function solarPosition(time: number): SolarPosition {
  if (!Number.isFinite(time)) throw new RangeError('Ungültige Sonnenzeit.');
  const julianDay = time / 86400000 + 2440587.5;
  const t = (julianDay - 2451545) / 36525;
  const l = wrap360(280.46646 + t * (36000.76983 + .0003032 * t));
  const m = wrap360(357.52911 + t * (35999.05029 - .0001537 * t)) * RAD;
  const e = .016708634 - t * (.000042037 + .0000001267 * t);
  const centre = Math.sin(m) * (1.914602 - t * (.004817 + .000014 * t)) + Math.sin(2 * m) * (.019993 - .000101 * t) + .000289 * Math.sin(3 * m);
  const omega = (125.04 - 1934.136 * t) * RAD;
  const lambda = (l + centre - .00569 - .00478 * Math.sin(omega)) * RAD;
  const obliquity = (23 + (26 + (21.448 - t * (46.815 + t * (.00059 - t * .001813))) / 60) / 60 + .00256 * Math.cos(omega)) * RAD;
  const dec = Math.asin(Math.sin(obliquity) * Math.sin(lambda));
  const y = Math.tan(obliquity / 2) ** 2, lr = l * RAD;
  const equationOfTime = 4 / RAD * (y * Math.sin(2 * lr) - 2 * e * Math.sin(m) + 4 * e * y * Math.sin(m) * Math.cos(2 * lr) - .5 * y * y * Math.sin(4 * lr) - 1.25 * e * e * Math.sin(2 * m));
  const minutes = ((time % 86400000) + 86400000) % 86400000 / 60000;
  const greenwichHourAngle = wrapLongitude(minutes / 4 + equationOfTime / 4 - 180);
  const subsolarLon = wrapLongitude(-greenwichHourAngle);
  return { time, julianDay, declination: dec / RAD, subsolarLat: dec / RAD, subsolarLon, greenwichHourAngle, equationOfTime,
    vector: [Math.cos(dec) * Math.cos(subsolarLon * RAD), Math.cos(dec) * Math.sin(subsolarLon * RAD), Math.sin(dec)] };
}
export function solarAltitude(lon: number, lat: number, sun: SolarPosition): number {
  const c = Math.cos(lat * RAD);
  const dot = c * Math.cos(lon * RAD) * sun.vector[0] + c * Math.sin(lon * RAD) * sun.vector[1] + Math.sin(lat * RAD) * sun.vector[2];
  return Math.asin(Math.max(-1, Math.min(1, dot))) / RAD;
}
/** Local solar hour angle, positive west of the subsolar meridian. */
export const solarHourAngle = (lon: number, sun: SolarPosition) => wrapLongitude(lon - sun.subsolarLon);
/** Great-circle terminator samples, used for numerical verification, not polygon fill. */
export function terminator(sun: SolarPosition, count = 360): { lon: number; lat: number }[] {
  const s = sun.vector, a: [number, number, number] = [-Math.sin(sun.subsolarLon * RAD), Math.cos(sun.subsolarLon * RAD), 0];
  const b = [s[1] * a[2] - s[2] * a[1], s[2] * a[0] - s[0] * a[2], s[0] * a[1] - s[1] * a[0]];
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count * Math.PI * 2, x = Math.cos(t) * a[0] + Math.sin(t) * b[0], y = Math.cos(t) * a[1] + Math.sin(t) * b[1], z = Math.cos(t) * a[2] + Math.sin(t) * b[2];
    return { lon: Math.atan2(y, x) / RAD, lat: Math.asin(Math.max(-1, Math.min(1, z))) / RAD };
  });
}
export function darkness(altitude: number, twilight: boolean): number {
  // Very narrow antialiasing band at the exact geometric terminator without twilight.
  if (!twilight) return Math.max(0, Math.min(1, .5 - altitude / .3));
  if (altitude >= 0) return 0;
  const stops = [0, .28, .62, 1];
  const f = Math.min(3, -altitude / 6), i = Math.min(2, Math.floor(f));
  const k = f - i, smooth = k * k * (3 - 2 * k);
  return stops[i] + (stops[i + 1] - stops[i]) * smooth;
}
export const SOLAR_MIN_TIME = Date.UTC(1900, 0, 1);
export const SOLAR_MAX_TIME = Date.UTC(2100, 11, 31, 23, 59, 59);
export const clampSolarTime = (time: number) => Math.max(SOLAR_MIN_TIME, Math.min(SOLAR_MAX_TIME, time));
