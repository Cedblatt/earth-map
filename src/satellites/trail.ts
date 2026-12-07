import {compile,periodMinutes,positionAt,type Elements,type Position} from './orbits';
export interface TrailData {segments:Position[][];start:number;end:number;step:number;invalid:number;count:number}
export const MAX_TRAIL_POINTS=180000;
export function trailPlan(elements:Elements,start:number,days:number){
 if(!Number.isFinite(start)||!Number.isFinite(days)||days<=0||days>366)throw Error('Ungültiger Spurzeitraum');
 const duration=days*86400000,step=Math.max(10000,periodMinutes(elements)*60000/32,duration/(MAX_TRAIL_POINTS-1));
 const count=Math.ceil(duration/step)+1;return{start,end:start+duration,step:duration/(count-1),count};
}
/** Separate segments preserve gaps when propagation fails; no invented positions. */
export async function calculateTrail(elements:Elements,start:number,days:number,progress:(n:number)=>void=()=>{}):Promise<TrailData>{
 const plan=trailPlan(elements,start,days),record=compile(elements);if(!record)throw Error('Ungültige Bahnelemente');
 const segments:Position[][]=[];let segment:Position[]=[],invalid=0;
 for(let i=0;i<plan.count;i++){
  const p=positionAt(record,Number(elements.NORAD_CAT_ID),start+i*plan.step);
  if(p)segment.push(p);else{invalid++;if(segment.length)segments.push(segment);segment=[];}
  if(i%3000===0){progress(i/plan.count);await new Promise(resolve=>setTimeout(resolve,0));}
 }
 if(segment.length)segments.push(segment);progress(1);return{...plan,segments,invalid};
}
export function trailPrefix(data:TrailData,fraction:number):Position[][]{
 const time=data.start+(data.end-data.start)*Math.max(0,Math.min(1,fraction));
 const result:Position[][]=[];for(const segment of data.segments){if(segment[0].time>time)break;let lo=0,hi=segment.length;while(lo<hi){const mid=(lo+hi)>>>1;if(segment[mid].time<=time)lo=mid+1;else hi=mid;}if(lo)result.push(segment.slice(0,lo));}return result;
}
