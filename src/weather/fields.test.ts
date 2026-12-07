import { describe,it,expect } from 'vitest';
import { advect,interpolate,windStep,scalar,color,validateFrame,type WeatherFrame } from './fields';
import { ae,DISC_RADIUS,EARTH_RADIUS,DEG } from '../geo/AzimuthalEquidistant';
import { screenPoint,geographicPoint,type WeatherViewport } from './WeatherRenderer';
function fixture(): WeatherFrame {return {grid:{nx:4,ny:3,lon0:0,lat0:90,dx:90,dy:-90},fields:{u:Array(12).fill(10),v:Array(12).fill(0),value:Array(12).fill(273.15)},layer:'wind',level:'surface',hour:0,run:'2026112700',runTime:'2026-11-27T00:00:00Z',validTime:'2026-11-27T00:00:00Z',retrievedAt:'2026-11-27T00:01:00Z',source:'test',units:'m/s'};}
describe('weather fields and geographic trajectories',()=>{
 it('bilinearly interpolates the four neighboring grid samples',()=>{const f=fixture();f.fields.u=[0,10,20,30,40,50,60,70,80,90,100,110];expect(interpolate(f,'u',45,45)).toBe(25);});
 it('wraps the longitude seam in both directions',()=>{const f=fixture();f.fields.u=[0,10,20,30,40,50,60,70,80,90,100,110];expect(interpolate(f,'u',315,90)).toBe(15);expect(interpolate(f,'u',-45,90)).toBe(15);expect(interpolate(f,'u',675,90)).toBe(15);});
 it('samples both poles without reading a missing row',()=>{expect(interpolate(fixture(),'u',0,-90)).toBe(10);expect(interpolate(fixture(),'u',0,90)).toBe(10);});
 it('rejects invalid coordinates and missing neighbors',()=>{const f=fixture();f.fields.u![0]=null;expect(interpolate(f,'u',45,45)).toBeNull();expect(interpolate(f,'v',0,91)).toBeNull();expect(interpolate(f,'v',NaN,0)).toBeNull();});
 it('advects east using physical velocity and Earth radius',()=>{const p=advect({lon:0,lat:0},10,0,3600);expect(p.lon).toBeCloseTo(36000/EARTH_RADIUS/DEG,8);expect(p.lat).toBeCloseTo(0,8);});
 it('handles pole crossings without latitude division',()=>{const p=advect({lon:0,lat:89.9},0,100,3600);expect(Math.abs(p.lon)).toBeCloseTo(180,8);expect(p.lat).toBeLessThan(89);expect(p.lat).toBeGreaterThan(85);});
 it('wraps an advected trajectory across the date line',()=>{const p=advect({lon:179.9,lat:0},100,0,3600);expect(p.lon).toBeLessThan(-170);});
 it('keeps calm wind stationary',()=>{expect(advect({lon:12,lat:44},0,0,10)).toEqual({lon:12,lat:44});});
 it('uses interpolated U/V for midpoint integration',()=>{const p=windStep(fixture(),{lon:0,lat:0},3600)!;expect(p.lon).toBeCloseTo(36000/EARTH_RADIUS/DEG,6);expect(p.lat).toBeCloseTo(0,6);});
 it('converts kelvin, pressure and instantaneous precipitation correctly',()=>{const f=fixture();f.layer='temperature';expect(scalar(f,0,0)).toBeCloseTo(0);f.layer='pressure';f.fields.value=Array(12).fill(101325);expect(scalar(f,0,0)).toBe(1013.25);f.layer='precipitation';f.fields.value=Array(12).fill(.0001);expect(scalar(f,0,0)).toBeCloseTo(.36);});
 it('makes dry cells transparent and uses finite clamped colors',()=>{expect(color('precipitation',0)[3]).toBe(0);expect(color('temperature',-200).every(Number.isFinite)).toBe(true);expect(color('pressure',1200)[3]).toBe(255);});
 it('rejects malformed responses before rendering',()=>{expect(()=>validateFrame(fixture())).toThrow();});
});
describe('weather follows the existing AE viewport',()=>{
 const whole:WeatherViewport={width:1200,height:800,left:-DISC_RADIUS,top:DISC_RADIUS,right:DISC_RADIUS,bottom:-DISC_RADIUS};
 it('roundtrips global points through the exact existing projection',()=>{for(const point of [{lon:13.4,lat:52.52},{lon:-122,lat:37},{lon:170,lat:-60}]){const s=screenPoint(point,whole),back=geographicPoint(s.x,s.y,whole)!;expect(back.lon).toBeCloseTo(point.lon,8);expect(back.lat).toBeCloseTo(point.lat,8);}});
 it('remains aligned with a panned, zoomed camera',()=>{const p=ae.forward(13.4,52.52),view={width:1440,height:900,left:p.x-10000,right:p.x+10000,top:p.y+6250,bottom:p.y-6250};const s=screenPoint({lon:13.4,lat:52.52},view);expect(s.x).toBeCloseTo(720);expect(s.y).toBeCloseTo(450);expect(geographicPoint(s.x,s.y,view)!.lat).toBeCloseTo(52.52,8);});
 it('does not draw outside the AE disc or across its antipode',()=>{expect(geographicPoint(0,0,whole)).toBeNull();expect(geographicPoint(600,800,whole)).toBeNull();});
});
