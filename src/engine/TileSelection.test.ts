import {describe,it,expect} from 'vitest';
import {ae,DISC_RADIUS,DEG} from '../geo/AzimuthalEquidistant';
import {mercatorLatitude,worldImageryUrl} from './ImagerySources';
import {projectedBounds,selectTiles,type Bounds} from './TileSelection';
function localView(lon:number,lat:number,width=1200):Bounds{const p=ae.forward(lon,lat);return{minX:p.x-width/2,maxX:p.x+width/2,minY:p.y-width/2,maxY:p.y+width/2};}
function covers(view:Bounds){const result=selectTiles(view,(view.maxX-view.minX)/1200);for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
 const x=view.minX+(view.maxX-view.minX)*i/8,y=view.minY+(view.maxY-view.minY)*j/8;if(Math.hypot(x,y)>=DISC_RADIUS)continue;
 const c=ae.inverse(x,y);if(Math.abs(c.lat)>85.05112878)continue;
 const u=(c.lon+180)/360,v=(1-Math.asinh(Math.tan(c.lat*DEG))/Math.PI)/2;
 expect(result.leaves.some(t=>{const n=2**t.level;return u>=t.x/n-1e-12&&u<=(t.x+1)/n+1e-12&&v>=t.y/n-1e-12&&v<=(t.y+1)/n+1e-12;})).toBe(true);
 }return result;}
describe('high-resolution AE imagery selection',()=>{
 it('rebuilds coverage after a distant pan instead of retaining an incomplete warm start',()=>{const old=selectTiles(localView(13.4,52.5,600),.5);const view=localView(151.2,-33.8,80000);const result=selectTiles(view,80,100,old.leaves);const fresh=selectTiles(view,80);expect(result.leaves.map(t=>t.key).sort()).toEqual(fresh.leaves.map(t=>t.key).sort());});
 it('coarsens after zooming back out',()=>{const old=selectTiles(localView(13.4,52.5,600),.5);const result=selectTiles({minX:-DISC_RADIUS,maxX:DISC_RADIUS,minY:-DISC_RADIUS,maxY:DISC_RADIUS},50000,100,old.leaves);expect(Math.max(...result.leaves.map(t=>t.level))).toBeLessThan(8);});
 it('rejects nonfinite or zero-resolution input',()=>{expect(()=>selectTiles(localView(0,0),0)).toThrow();expect(()=>selectTiles({minX:NaN,maxX:0,minY:0,maxY:1},1)).toThrow();});
 it('uses the same Esri tile addressing as the globe',()=>{expect(worldImageryUrl(18,140829,85970)).toContain('/tile/18/85970/140829');expect(mercatorLatitude(0)).toBeCloseTo(85.05112878,7);expect(mercatorLatitude(1)).toBeCloseTo(-85.05112878,7);expect(mercatorLatitude(.5)).toBe(0);});
 it('reaches street resolution over Berlin without scanning a whole level',()=>{const r=covers(localView(13.405,52.52,600));expect(Math.max(...r.leaves.map(t=>t.level))).toBe(18);expect(r.visited).toBeLessThan(1500);expect(r.leaves.length).toBeLessThanOrEqual(100);expect(r.tiles.length).toBeLessThan(384);});
 it.each([[179.999,20],[-179.999,20],[0,84],[145,-75],[0,0],[0,90]])('covers a viewport at %s°, %s° with bounded work',(lon,lat)=>{const r=covers(localView(lon,lat,5000));expect(r.visited).toBeLessThan(6004);expect(r.leaves.length).toBeLessThanOrEqual(100);});
 it('bounds annular sectors conservatively, including quadrant extrema',()=>{for(let z=0;z<=4;z++)for(let x=0;x<2**z;x++)for(let y=0;y<2**z;y++){
 const b=projectedBounds(z,x,y);for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){const p=ae.forward((x+i/4)/2**z*360-180,mercatorLatitude((y+j/4)/2**z));expect(p.x).toBeGreaterThanOrEqual(b.minX-1e-6);expect(p.x).toBeLessThanOrEqual(b.maxX+1e-6);expect(p.y).toBeGreaterThanOrEqual(b.minY-1e-6);expect(p.y).toBeLessThanOrEqual(b.maxY+1e-6);}}});
 it('keeps global work bounded and supplies ancestor fallback tiles',()=>{const r=selectTiles({minX:-DISC_RADIUS,maxX:DISC_RADIUS,minY:-DISC_RADIUS,maxY:DISC_RADIUS},50000);expect(r.visited).toBeLessThan(6004);expect(r.leaves.length).toBeLessThanOrEqual(100);expect(r.tiles[0].key).toBe('esri/0/0/0');for(const t of r.tiles)if(t.level>0)expect(r.tiles.some(p=>p.level===t.level-1&&p.x===Math.floor(t.x/2)&&p.y===Math.floor(t.y/2))).toBe(true);});
 it('does not request imagery outside the AE world',()=>{expect(selectTiles({minX:DISC_RADIUS*2,maxX:DISC_RADIUS*3,minY:0,maxY:1000},1).tiles).toHaveLength(0);});
});
