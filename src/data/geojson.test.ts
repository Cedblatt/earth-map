import {describe,it,expect} from 'vitest';import{densify}from'./geojson';
describe('GeoJSON densify',()=>{it('densifies across dateline without crossing the world',()=>{const p=densify([[179,30],[-179,30]],1);expect(p).toHaveLength(3);expect(Math.abs(p[1][0])).toBe(180);});});
