import { bodyTrack, type CelestialBody } from './celestial';
self.onmessage=(event:MessageEvent<{id:number;body:CelestialBody;time:number;days:number;direction:'past'|'future'}>)=>{
 try{self.postMessage({id:event.data.id,path:bodyTrack(event.data.body,event.data.time,event.data.days,event.data.direction)});}catch(error){self.postMessage({id:event.data.id,error:String(error)});}
};
