export interface Aircraft {id:string;callsign:string;country:string;lon:number;lat:number;positionTime:number;contactTime:number|null;baroAltitude:number|null;geoAltitude:number|null;onGround:boolean;speed:number|null;track:number|null;verticalRate:number|null;source:number|null}
export interface TrafficResponse {source:string;snapshot:{time:number;retrievedAt:string;states:unknown[][]}|null;authenticated:boolean;minimumInterval:number;nextRequestAt:string;remainingCredits:number|null;stale:boolean;error:string|null}
export interface TrafficOptions {enabled:boolean;interval:number;minimumAltitude:number|null;maximumAltitude:number|null;airborneOnly:boolean;follow:boolean}
export const defaults:TrafficOptions={enabled:false,interval:900,minimumAltitude:null,maximumAltitude:null,airborneOnly:true,follow:false};
const number=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
export function decodeAircraft(rows:unknown[][],time:number):Aircraft[]{
 const found=new Map<string,Aircraft>();
 for(const s of rows){const lon=number(s[5]),lat=number(s[6]),positionTime=number(s[3]);if(typeof s[0]!=='string'||!/^[a-f0-9]{6}$/i.test(s[0])||lon===null||lat===null||Math.abs(lon)>180||Math.abs(lat)>90||positionTime===null||positionTime>time+60||time-positionTime>1800)continue;
 const track=number(s[10]),speed=number(s[9]);found.set(s[0].toLowerCase(),{id:s[0].toLowerCase(),callsign:typeof s[1]==='string'?s[1].trim():'',country:typeof s[2]==='string'?s[2]:'',positionTime,contactTime:number(s[4]),lon,lat,baroAltitude:number(s[7]),geoAltitude:number(s[13]),onGround:s[8]===true,speed:speed!==null&&speed>=0?speed:null,track:track!==null&&track>=0&&track<=360?track%360:null,verticalRate:number(s[11]),source:number(s[16])});}
 return [...found.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export function altitude(p:Aircraft){return p.geoAltitude??p.baroAltitude;}
export function matches(p:Aircraft,o:TrafficOptions){const a=altitude(p);return(!o.airborneOnly||!p.onGround)&&(o.minimumAltitude===null||(a!==null&&a>=o.minimumAltitude))&&(o.maximumAltitude===null||(a!==null&&a<=o.maximumAltitude));}
export function searchAircraft(rows:Aircraft[],query:string){const q=query.trim().toLowerCase();return q?rows.filter(p=>p.id.includes(q)||p.callsign.toLowerCase().includes(q)).slice(0,40):[];}
/** Destination on a sphere; used only to orient the measured ground-track direction. */
export function trackPoint(p:Pick<Aircraft,'lon'|'lat'|'track'>,metres=1000){if(p.track===null)return null;const d=metres/6371008.8,r=Math.PI/180,a=p.lat*r,b=p.lon*r,t=p.track*r;const lat=Math.asin(Math.max(-1,Math.min(1,Math.sin(a)*Math.cos(d)+Math.cos(a)*Math.sin(d)*Math.cos(t))));const lon=b+Math.atan2(Math.sin(t)*Math.sin(d)*Math.cos(a),Math.cos(d)-Math.sin(a)*Math.sin(lat));return{lon:((lon/r+540)%360)-180,lat:lat/r};}
export function screenRotation(a:{x:number;y:number},b:{x:number;y:number}){const dx=b.x-a.x,dy=b.y-a.y;return Math.hypot(dx,dy)>.01?Math.atan2(-dx,-dy):null;}
export function positionStale(p:Aircraft,now=Date.now()){return now/1000-p.positionTime>120;}
