import { Cartesian3, Cartographic, Ellipsoid } from 'cesium';
/** Spherical AE, IUGG mean Earth radius. Radial distances are exact on this
 * sphere, not WGS84 ellipsoidal geodesics. Implements Cesium's MapProjection
 * contract. Native 2D globe tiles assume rectangular SW/NE bounds, so the
 * engine uses tessellated primitives instead. At the polar antipode the
 * supplied longitude defines a limiting direction; inverse rim is canonical. */
export const EARTH_RADIUS=6371008.8;
export const DISC_RADIUS=Math.PI*EARTH_RADIUS;
export const DEG=Math.PI/180;
export type LonLat={lon:number;lat:number};
export class AzimuthalEquidistant {
 readonly ellipsoid=new Ellipsoid(EARTH_RADIUS,EARTH_RADIUS,EARTH_RADIUS);
 constructor(readonly latitude=Math.PI/2,readonly longitude=0){if(!Number.isFinite(latitude)||Math.abs(latitude)>Math.PI/2||!Number.isFinite(longitude))throw new RangeError('Ungültiges Projektionszentrum');}
 project(c:Cartographic,result=new Cartesian3()):Cartesian3{
  if(![c.longitude,c.latitude,c.height].every(Number.isFinite)||Math.abs(c.latitude)>Math.PI/2+1e-10)throw new RangeError('Ungültige geografische Koordinate');
  const d=c.longitude-this.longitude;
  if(Math.abs(this.latitude-Math.PI/2)<1e-12){const r=EARTH_RADIUS*(Math.PI/2-c.latitude);return Cartesian3.fromElements(r*Math.sin(d),-r*Math.cos(d),c.height,result);}
  const s=Math.sin(this.latitude),t=Math.cos(this.latitude),sl=Math.sin(c.latitude),cl=Math.cos(c.latitude);
  const angle=Math.acos(Math.max(-1,Math.min(1,s*sl+t*cl*Math.cos(d))));
  if(Math.PI-angle<1e-10)throw new RangeError('Antipode hat keinen eindeutigen Azimut');
  const k=angle<1e-12?1:angle/Math.sin(angle);
  return Cartesian3.fromElements(EARTH_RADIUS*k*cl*Math.sin(d),EARTH_RADIUS*k*(t*sl-s*cl*Math.cos(d)),c.height,result);
 }
 unproject(p:Cartesian3,result=new Cartographic()):Cartographic{
  if(![p.x,p.y,p.z].every(Number.isFinite))throw new RangeError('Ungültige Projektionskoordinate');
  const rho=Math.hypot(p.x,p.y),c=rho/EARTH_RADIUS;
  if(rho>DISC_RADIUS+0.01)throw new RangeError('Außerhalb des AE-Projektionskreises');
  result.height=p.z;
  if(rho<1e-8){result.latitude=this.latitude;result.longitude=this.longitude;return result;}
  if(Math.PI-c<1e-10){result.latitude=-this.latitude;result.longitude=((this.longitude+2*Math.PI)%(2*Math.PI))-Math.PI;return result;}
  if(Math.abs(this.latitude-Math.PI/2)<1e-12){result.latitude=Math.PI/2-c;result.longitude=this.longitude+Math.atan2(p.x,-p.y);return result;}
  const s=Math.sin(this.latitude),t=Math.cos(this.latitude);
  result.latitude=Math.asin(Math.max(-1,Math.min(1,Math.cos(c)*s+p.y*Math.sin(c)*t/rho)));
  result.longitude=this.longitude+Math.atan2(p.x*Math.sin(c),rho*t*Math.cos(c)-p.y*s*Math.sin(c));return result;
 }
 forward(lon:number,lat:number,height=0){return this.project(Cartographic.fromDegrees(lon,lat,height));}
 inverse(x:number,y:number):LonLat{const c=this.unproject(new Cartesian3(x,y,0));return{lon:c.longitude/DEG,lat:c.latitude/DEG};}
}
export const ae=new AzimuthalEquidistant();
export function validLonLat(lon:number,lat:number){return Number.isFinite(lon)&&Number.isFinite(lat)&&Math.abs(lon)<=180&&Math.abs(lat)<=90;}
