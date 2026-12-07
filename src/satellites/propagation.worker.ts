import {compile,positionAt,pathsAt,type CatalogEntry,type Snapshot} from './orbits';
let entries:CatalogEntry[]=[],records=new Map<number,NonNullable<ReturnType<typeof compile>>>();
let pathKey='',paths:Snapshot['paths']=null;
self.onmessage=({data})=>{
 if(data.type==='catalog'){entries=data.entries;records.clear();for(const entry of entries){const record=compile(entry.elements);if(record)records.set(Number(entry.elements.NORAD_CAT_ID),record);}pathKey='';return;}
 if(data.type!=='tick')return;
 const start=performance.now(),positions:Snapshot['positions']=[];let invalid=0;
 for(const id of data.ids as number[]){const record=records.get(id),p=record?positionAt(record,id,data.time):null;if(p)positions.push(p);else invalid++;}
 const entry=entries.find(e=>Number(e.elements.NORAD_CAT_ID)===data.selected),record=records.get(data.selected);
 const selected=positions.find(p=>p.id===data.selected)??(record?positionAt(record,data.selected,data.time):null);
 const key=[data.selected,Math.floor(data.time/15000),data.hours,data.paths].join(':');
 if(key!==pathKey){paths=data.paths&&entry&&record?pathsAt(record,entry.elements,data.time,data.hours):null;pathKey=key;}
 self.postMessage({type:'snapshot',value:{time:data.time,positions,selected,paths,invalid,duration:performance.now()-start}});
};
