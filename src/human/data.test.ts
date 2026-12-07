import {describe,it,expect} from 'vitest';
import {tilePoint,populationClass,classText,urbanPixel,populationColor} from './data';
import paletteJSON from '../../public/data/human/population-palette.json';
import citiesJSON from '../../public/data/human/cities.json';
const palette=paletteJSON;
describe('scientific human settlement data',()=>{
 it('NASA geodetic pyramid uses 288° base tiles and 512 pixels',()=>{expect(tilePoint(0,0,0)).toMatchObject({x:0,y:0,px:320,py:160,span:288});expect(tilePoint(179,0,1).x).toBe(2);});
 it('wraps date line identically',()=>{expect(tilePoint(-180,20,6)).toEqual(tilePoint(180,20,6));expect(tilePoint(-181,0,3)).toEqual(tilePoint(179,0,3));});
 it('keeps pole tile indices valid',()=>{for(const lat of [-90,90])for(let z=0;z<8;z++){const p=tilePoint(0,lat,z);expect(p.y).toBeGreaterThanOrEqual(0);expect(p.y).toBeLessThan(Math.ceil(180/p.span));expect(p.py).toBeLessThan(512);}});
 it('recognises real GPW palette classes',()=>{expect(populationClass(189,0,38,255,palette)?.value).toBe('[1000.0,1000000.0)');expect(populationClass(255,242,209,255,palette)?.value).toBe('[0.0,1.0)');});
 it('never converts missing pixels to zero inhabitants',()=>{expect(populationClass(0,0,0,0,palette)).toBeNull();expect(populationClass(0,0,0,255,palette)).toBeNull();expect(classText(null)).toContain('Keine');});
 it('reports intervals not artificial precision',()=>{expect(classText(palette[0])).toContain('bis <');expect(classText(palette.at(-1)!)).toContain('≥ 1.000');});
 it('filters exactly observed IGBP class 13',()=>{expect(urbanPixel(255,0,0,255)).toBe(true);expect(urbanPixel(134,202,227,255)).toBe(false);expect(urbanPixel(255,0,0,0)).toBe(false);});
 it('density color stays bounded',()=>{for(const p of palette)for(const c of populationColor(p))expect(c).toBeGreaterThanOrEqual(0);});
 it('official urban centres are geographic, labelled and retain population definitions',()=>{expect(citiesJSON.crs).toBe('EPSG:4326');expect(citiesJSON.year).toBe(2025);expect(citiesJSON.cities.length).toBe(524);expect(citiesJSON.cities.filter(c=>c.population>=1e7).length).toBe(34);for(const c of citiesJSON.cities){expect(c.population).toBeGreaterThanOrEqual(1e6);expect(Math.abs(c.lon)).toBeLessThanOrEqual(180);expect(c.polygons.every(p=>p.every(r=>r.every(v=>Math.abs(v[0])<=180&&Math.abs(v[1])<=90)))).toBe(true);}});
});
