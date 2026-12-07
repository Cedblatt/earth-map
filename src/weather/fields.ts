import { EARTH_RADIUS, DEG, type LonLat } from '../geo/AzimuthalEquidistant';
export type WeatherLayer = 'wind' | 'temperature' | 'precipitation' | 'pressure';
export type WeatherLevel = 'surface' | '850' | '500' | '250';
export interface WeatherOptions {
  enabled: boolean; layer: WeatherLayer; level: WeatherLevel; hour: number;
  playing: boolean; interval: number; density: number; speed: number; opacity: number;
}
export const INITIAL_WEATHER: WeatherOptions = { enabled: false, layer: 'wind', level: 'surface', hour: 0, playing: false, interval: 1800, density: 1800, speed: 1, opacity: .65 };
export interface WeatherRun { run: string; runTime: string; hours: number[]; source: string; checkedAt: string }
export interface WeatherFrame {
  grid: { nx: number; ny: number; lon0: number; lat0: number; dx: number; dy: number };
  fields: { u?: (number | null)[]; v?: (number | null)[]; value?: (number | null)[] };
  layer: WeatherLayer; level: WeatherLevel; hour: number; run: string;
  runTime: string; validTime: string; retrievedAt: string; source: string; units: string;
}
/** Regular global north-up grid; duplicate seam column is deliberately unnecessary. */
export function interpolate(frame: WeatherFrame, name: 'u' | 'v' | 'value', lon: number, lat: number): number | null {
  const { nx, ny, lon0, lat0, dx, dy } = frame.grid, data = frame.fields[name];
  if (!data || !Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90) return null;
  const x = (((lon - lon0) / dx) % nx + nx) % nx, y = (lat - lat0) / dy;
  if (y < 0 || y > ny - 1) return null;
  const x0 = Math.floor(x), x1 = (x0 + 1) % nx, y0 = Math.floor(y), y1 = Math.min(ny - 1, y0 + 1), tx = x - x0, ty = y - y0;
  const a=data[y0*nx+x0],b=data[y0*nx+x1],c=data[y1*nx+x0],d=data[y1*nx+x1];
  if(a==null||b==null||c==null||d==null||!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(c)||!Number.isFinite(d))return null;
  return (a * (1-tx) + b * tx) * (1-ty) + (c * (1-tx) + d * tx) * ty;
}
/** Great-circle exponential step from east/north tangent velocity (metres/second).
 * No 1/cos(latitude) singularity: handles pole crossings and the date line. */
export function advect(p: LonLat, u: number, v: number, seconds: number): LonLat {
  const lon = p.lon * DEG, lat = p.lat * DEG, speed = Math.hypot(u,v);
  if (speed === 0) return { ...p };
  const angle = speed * seconds / EARTH_RADIUS, c = Math.cos(angle), s = Math.sin(angle);
  const x = Math.cos(lat)*Math.cos(lon)*c + (-u*Math.sin(lon)-v*Math.sin(lat)*Math.cos(lon))/speed*s;
  const y = Math.cos(lat)*Math.sin(lon)*c + (u*Math.cos(lon)-v*Math.sin(lat)*Math.sin(lon))/speed*s;
  const z = Math.sin(lat)*c + v*Math.cos(lat)/speed*s;
  return { lon: Math.atan2(y,x)/DEG, lat: Math.atan2(z,Math.hypot(x,y))/DEG };
}
/** Midpoint integration samples actual U/V twice, not a screen-space direction. */
export function windStep(frame: WeatherFrame, p: LonLat, seconds: number): LonLat | null {
  const u = interpolate(frame,'u',p.lon,p.lat), v = interpolate(frame,'v',p.lon,p.lat);
  if (u === null || v === null) return null;
  const mid = advect(p,u,v,seconds/2), mu = interpolate(frame,'u',mid.lon,mid.lat), mv = interpolate(frame,'v',mid.lon,mid.lat);
  return mu === null || mv === null ? null : advect(p,mu,mv,seconds);
}
export function scalar(frame: WeatherFrame, lon: number, lat: number): number | null {
  if (frame.layer === 'wind') { const u=interpolate(frame,'u',lon,lat),v=interpolate(frame,'v',lon,lat); return u === null || v === null ? null : Math.hypot(u,v); }
  const value=interpolate(frame,'value',lon,lat);
  return value === null ? null : frame.layer === 'temperature' ? value-273.15 : frame.layer === 'pressure' ? value/100 : value*3600;
}
export const SCALES: Record<WeatherLayer, { unit: string; stops: [number,number,number,number][] }> = {
  wind: { unit: 'm/s', stops: [[0,32,73,118],[5,33,152,155],[15,117,199,105],[25,241,208,76],[40,232,101,69],[70,163,70,178]] },
  temperature: { unit: '°C', stops: [[-70,126,57,166],[-40,59,84,188],[-10,65,161,219],[0,107,215,208],[15,161,208,95],[30,244,187,61],[45,216,63,62]] },
  precipitation: { unit: 'mm/h', stops: [[0,20,42,74],[.1,38,104,156],[1,51,183,170],[5,164,213,79],[15,242,171,58],[30,219,70,91],[60,178,76,196]] },
  pressure: { unit: 'hPa', stops: [[950,112,64,166],[980,60,113,192],[1000,71,178,195],[1015,132,203,142],[1030,232,193,86],[1060,202,86,86]] },
};
export function color(layer: WeatherLayer, value: number): [number,number,number,number] {
  const stops=SCALES[layer].stops;
  let i=0;while(i<stops.length-2 && value>stops[i+1][0]) i++;
  const a=stops[i],b=stops[i+1],t=Math.max(0,Math.min(1,(value-a[0])/(b[0]-a[0])));
  return [Math.round(a[1]+(b[1]-a[1])*t),Math.round(a[2]+(b[2]-a[2])*t),Math.round(a[3]+(b[3]-a[3])*t),layer==='precipitation'&&value<.05?0:255];
}
export function validateFrame(value: WeatherFrame): WeatherFrame {
  if (!value?.grid || value.grid.nx !== 360 || value.grid.ny !== 181 || value.grid.lon0!==0 || value.grid.lat0!==90 || value.grid.dx!==1 || value.grid.dy!==-1 || !SCALES[value.layer] || !Number.isFinite(Date.parse(value.validTime)) || !Number.isFinite(Date.parse(value.runTime))) throw Error('Ungültiges Wetterraster.');
  const names = value.layer==='wind' ? ['u','v'] as const : ['value'] as const;
  for (const name of names) if(value.fields?.[name]?.length!==360*181 || value.fields[name]!.some(x=>x!==null&&!Number.isFinite(x))) throw Error('Unvollständiges Wetterfeld.');
  return value;
}
