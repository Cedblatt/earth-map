import { beforeAll,describe,it,expect } from 'vitest';
import countries from '../../public/data/countries.geojson?raw';
import { installMask,isLand } from './mask';
import { currentStep,oceanScalar,sstColor,inspectOcean,renderingFrame,validateOcean,type OceanFrame } from './fields';
import type { WeatherFrame } from '../weather/fields';
beforeAll(()=>installMask(JSON.parse(countries).features));
function field(u=1,v=0):WeatherFrame{return{grid:{nx:360,ny:181,lon0:0,lat0:-90,dx:1,dy:1},fields:{u:Array(360*181).fill(u),v:Array(360*181).fill(v)},layer:'wind',level:'surface',hour:0,run:'test',runTime:new Date().toISOString(),validTime:new Date().toISOString(),retrievedAt:new Date().toISOString(),source:'test',units:'m/s'};}
describe('Ocean vectors and masks',()=>{
 it('recognizes known continental land and open ocean',()=>{expect(isLand(13.4,52.5)).toBe(true);expect(isLand(-140,0)).toBe(false);expect(isLand(20,-25)).toBe(true);});
 it('advects east from actual u',()=>{const p=currentStep(field(),{lon:-140,lat:0},1000)!;expect(p.lon).toBeGreaterThan(-140);expect(Math.abs(p.lat)).toBeLessThan(.00001);});
 it('advects north from actual v',()=>{const p=currentStep(field(0,1),{lon:-140,lat:0},1000)!;expect(p.lat).toBeGreaterThan(0);expect(p.lon).toBeCloseTo(-140,7);});
 it('uses vector magnitude, not u alone',()=>expect(oceanScalar(field(3,4),-140,0)).toBe(5));
 it('rejects known land even if input raster has a value',()=>{expect(oceanScalar(field(),13.4,52.5)).toBeNull();expect(currentStep(field(),{lon:13.4,lat:52.5},100)).toBeNull();});
 it('rejects a missing interpolation neighbor',()=>{const f=field();f.fields.u![90*360+220]=null;expect(currentStep(f,{lon:-139.9,lat:.1},100)).toBeNull();});
 it('wraps date line without artificial opposite direction',()=>{const p=currentStep(field(),{lon:179.999,lat:0},1000)!;expect(p.lon).toBeLessThan(-179.9);expect(p.lat).toBeCloseTo(0,7);});
 it('rejects long steps that could jump across land',()=>expect(currentStep(field(),{lon:-140,lat:0},20000)).toBeNull());
 it('does not invent polar data outside the raster',()=>{const f=field();f.grid.lat0=-80;f.grid.ny=160;expect(oceanScalar(f,0,89)).toBeNull();});
 it('uses Celsius directly instead of Kelvin conversion',()=>{const f=field();f.layer='temperature';f.fields={value:Array(360*181).fill(24)};expect(oceanScalar(f,-140,0)).toBe(24);});
 it('has continuous bounded colors with cold and hot endpoints',()=>{expect(sstColor(null,-2)).toEqual([21,32,106,255]);expect(sstColor(null,36)).toEqual([141,25,65,255]);expect(sstColor(null,99)).toEqual(sstColor(null,36));});
 it('inspection reports current flowing-to bearing',()=>{const f={...field(1,0),kind:'currents'} as unknown as OceanFrame;expect(inspectOcean(f,{lon:-140,lat:0})!.bearing).toBeCloseTo(90,7);});
 it('rejects malformed client datasets',()=>expect(()=>validateOcean({} as OceanFrame)).toThrow());
 it('retains axis and data references in renderer adapter',()=>{const f={...field(),kind:'currents'} as unknown as OceanFrame;expect(renderingFrame(f).fields).toBe(f.fields);});
});
