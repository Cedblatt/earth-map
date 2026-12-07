import {describe,it,expect} from 'vitest';
import {ancestorUV,planRequests} from './TileRequests';
import {selectTiles} from './TileSelection';
import {ae} from '../geo/AzimuthalEquidistant';
describe('progressive AE imagery',()=>{
 it('maps northern and southern descendants into the correct ancestor UV quadrant',()=>{
  expect(ancestorUV({level:3,x:4,y:2},{level:2,x:2,y:1})).toEqual({scale:.5,x:0,y:.5});
  expect(ancestorUV({level:3,x:5,y:3},{level:2,x:2,y:1})).toEqual({scale:.5,x:.5,y:0});
  expect(ancestorUV({level:12,x:2134,y:1324},{level:12,x:2134,y:1324})).toEqual({scale:1,x:0,y:0});
 });
 it('skips intermediate ancestors and requests every selected final tile',()=>{
  const p=ae.forward(13.4,52.52),view={minX:p.x-1500,maxX:p.x+1500,minY:p.y-1000,maxY:p.y+1000};
  const s=selectTiles(view,2,160),requests=planRequests(s.tiles,s.leaves,view),keys=new Set(requests.map(t=>t.key));
  for(const leaf of s.leaves)expect(keys.has(leaf.key)).toBe(true);
  expect(requests.length).toBeLessThan(s.tiles.length);
  expect(keys.size).toBe(requests.length);
 });
});
