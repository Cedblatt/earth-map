import {describe,it,expect} from 'vitest';
import {Cartesian3,Cartographic} from 'cesium';
import {ae,AzimuthalEquidistant,DISC_RADIUS,EARTH_RADIUS,DEG} from './AzimuthalEquidistant';
describe('spherical azimuthal equidistant',()=>{
 it('maps north pole to origin',()=>{expect(Cartesian3.magnitude(ae.forward(112,90))).toBeLessThan(1e-6);});
 it('preserves radial great circle distances',()=>{for(const lat of [-90,-60,0,45,89])expect(Cartesian3.magnitude(ae.forward(34,lat))).toBeCloseTo(EARTH_RADIUS*(90-lat)*DEG,5);});
 it('orients Greenwich south and 90°E east',()=>{expect(ae.forward(0,0).y).toBeLessThan(0);expect(ae.forward(90,0).x).toBeGreaterThan(0);});
 it('round trips 1000 distributed points',()=>{for(let i=0;i<1000;i++){const lon=-179.9+(i*137.508)%359.8,lat=-89.9+(i*37.81)%179.8;const p=ae.forward(lon,lat);const c=ae.inverse(p.x,p.y);expect(c.lon).toBeCloseTo(lon,7);expect(c.lat).toBeCloseTo(lat,7);}});
 it('round trips nonpolar centers',()=>{const p=new AzimuthalEquidistant(40*DEG,10*DEG);for(const [lon,lat]of [[0,0],[120,-40],[-80,70]]){const c=p.unproject(p.project(Cartographic.fromDegrees(lon,lat)));expect(c.longitude/DEG).toBeCloseTo(lon,7);expect(c.latitude/DEG).toBeCloseTo(lat,7);}});
 it('handles rim canonically without NaN',()=>{const c=ae.inverse(DISC_RADIUS,0);expect(c.lat).toBe(-90);expect(Number.isFinite(c.lon)).toBe(true);});
 it('rejects outside disc and invalid inputs',()=>{expect(()=>ae.inverse(DISC_RADIUS+1,0)).toThrow();expect(()=>ae.forward(0,91)).toThrow();expect(()=>ae.forward(NaN,0)).toThrow();});
 it('supports Cesium result parameters and height',()=>{const p=new Cartesian3();expect(ae.project(Cartographic.fromDegrees(10,40,200),p)).toBe(p);expect(ae.unproject(p).height).toBe(200);});
});