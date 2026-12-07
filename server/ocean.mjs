import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
const HYCOM='https://tds.hycom.org/thredds/dodsC/FMRC_ESPC-D-V02_uv3z/FMRC_ESPC-D-V02_uv3z_best.ncd';
const NOAA='https://coastwatch.pfeg.noaa.gov/erddap';
const directory=process.env.OCEAN_CACHE_DIR?resolve(process.env.OCEAN_CACHE_DIR)+sep:fileURLToPath(new URL('../.cache/ocean/',import.meta.url));
const memory=new Map(),pending=new Map();
const TTL=3*3600000;
async function text(url){const r=await fetch(url,{signal:AbortSignal.timeout(90000),headers:{'User-Agent':'EarthMap-Ocean/1.0'}});if(!r.ok)throw Error(`Ozeandienst HTTP ${r.status}`);const t=await r.text();if(!t.length||t.length>40000000)throw Error('Ungültige Größe der Ozeanantwort.');return t;}
/** OPeNDAP ASCII sections. Row prefixes are indices, never field values. */
export function section(source,name){const body=source.split('---------------------------------------------')[1];if(!body)throw Error('Ungültige OPeNDAP-Antwort.');const blocks=body.trim().split(/\n\s*\n/);const block=blocks.find(s=>s.trim().startsWith(name+'['));if(!block)throw Error(`Ozeanfeld ${name} fehlt.`);return block.trim().split('\n').slice(1).flatMap(line=>line.replace(/^\s*(?:\[\d+\])+,\s*/,'').trim().split(/,\s*/).filter(Boolean).map(v=>{const n=Number(v);return Number.isFinite(n)&&Math.abs(n)<1e10?n:null;}));}
function valid(frame){const n=frame?.grid?.nx*frame?.grid?.ny;if(!Number.isInteger(n)||n<100||n>1200000||!Number.isFinite(Date.parse(frame.validTime)))throw Error('Ungültiges Ozeanraster.');for(const a of Object.values(frame.fields??{}))if(!Array.isArray(a)||a.length!==n||a.some(v=>v!==null&&!Number.isFinite(v)))throw Error('Ungültige Ozeanwerte.');return frame;}
async function currents(){
 const das=await text(HYCOM+'.das');
 const base=das.match(/time\s*\{[\s\S]*?units\s+"hours since ([^"]+)"/)?.[1];
 if(!base)throw Error('HYCOM-Zeitbasis fehlt.');
 const epoch=Date.parse(base.replace(' UTC','Z').replace(' ','T'));if(!Number.isFinite(epoch))throw Error('HYCOM-Zeitbasis ungültig.');
 const dds=await text(HYCOM+'.dds');const size=Number(dds.match(/Float64 time\[time = (\d+)\]/)?.[1]);if(!size||size>10000)throw Error('HYCOM-Zeitachse ungültig.');
 const times=await text(HYCOM+`.ascii?time[0:1:${size-1}],time_run[0:1:${size-1}]`);
 const ts=section(times,'time'),runs=section(times,'time_run');
 let index=0;for(let i=0;i<ts.length;i++)if(ts[i]!==null&&epoch+ts[i]*3600000<=Date.now())index=i;
 const query=['water_u','water_v'].map(v=>`${v}[${index}:1:${index}][0:1:0][0:12:4250][0:6:4499]`).join(',');
 const raw=await text(HYCOM+'.ascii?'+query),lat=section(raw,'water_u.lat'),lon=section(raw,'water_u.lon');
 const u=section(raw,'water_u.water_u'),v=section(raw,'water_v.water_v');
 for(let i=0;i<u.length;i++)if(u[i]===null||v[i]===null||Math.abs(u[i])>12||Math.abs(v[i])>12){u[i]=null;v[i]=null;}
 const runTime=new Date(epoch+runs[index]*3600000).toISOString(),validTime=new Date(epoch+ts[index]*3600000).toISOString();
 return valid({kind:'currents',grid:{nx:lon.length,ny:lat.length,lon0:lon[0],lat0:lat[0],dx:.48,dy:.48},fields:{u,v},validTime,runTime,retrievedAt:new Date().toISOString(),source:'FNMOC / HYCOM ESPC-D-V02',sourceUrl:'https://hycom.org/dataserver/espc-d-v02',units:'m/s',classification:'Modellanalyse / Modellvorhersage',description:'Oberfläche (0 m), 3-stündliches Modellfeld; täglich aktualisierte Läufe.',nativeResolution:'1/12°',resolution:'0,48° Darstellungsraster',license:'Approved for public release; distribution unlimited.'});
}
async function sst(){
 const id='ncdcOisst21NrtAgg_LonPM180';
 const raw=JSON.parse(await text(`${NOAA}/griddap/${id}.json?sst[(last)][0][0:2:719][0:2:1439]`));
 const table=raw.table;if(table?.columnUnits?.[4]!=='degree_C')throw Error('Unerwartete SST-Einheit.');
 const rows=table.rows;if(rows?.length!==720*360)throw Error('Unvollständiges SST-Raster.');
 const value=rows.map(r=>r[4]!==null&&r[4]>=-4&&r[4]<=45?r[4]:null);
 return valid({kind:'sst',grid:{nx:720,ny:360,lon0:-179.875,lat0:-89.875,dx:.5,dy:.5},fields:{value},validTime:rows[0][0],retrievedAt:new Date().toISOString(),source:'NOAA NCEI OISST v2.1 (vorläufig)',sourceUrl:`${NOAA}/info/${id}/index.html`,units:'°C',classification:'Tägliche interpolierte Beobachtungsanalyse (L4)',description:'Satelliten-, Schiffs- und Bojenbeobachtungen; Eiszonen können Proxy-SST enthalten. Üblicherweise etwa 1 Tag Verzögerung.',nativeResolution:'0,25°',resolution:'0,5° Darstellungsraster',license:'NOAA: free use and redistribution; no warranty.'});
}
export async function getOcean(kind){
 if(!['currents','sst'].includes(kind))throw Error('Unbekannte Ozeanebene.');
 if(pending.has(kind))return pending.get(kind);
 const request=(async()=>{
 let old=memory.get(kind);if(!old){try{old=valid(JSON.parse(await readFile(directory+kind+'.json','utf8')));memory.set(kind,old);}catch{}}
 if(old&&Date.now()-Date.parse(old.retrievedAt)<TTL)return{...old,cache:'Zwischenspeicher',stale:false};
 try{const frame=await(kind==='currents'?currents():sst());memory.set(kind,frame);try{await mkdir(directory,{recursive:true});const file=directory+kind+'.json';await writeFile(file+'.tmp',JSON.stringify(frame));await rename(file+'.tmp',file);}catch{/* read-only hosting still supports bounded memory cache */}return{...frame,cache:'Neu abgerufen',stale:false};}
 catch(e){if(old)return{...old,cache:'Veralteter Zwischenspeicher',stale:true,warning:String(e.message)};throw e;}
 })();pending.set(kind,request);try{return await request;}finally{pending.delete(kind);}
}
export async function oceanHandler(req,res,next){const url=new URL(req.url,'http://localhost');if(url.pathname!=='/api/ocean'){next?.();return;}res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');if(req.method!=='GET'){res.statusCode=405;res.end(JSON.stringify({error:'Nur GET unterstützt.'}));return;}try{const kind=url.searchParams.get('layer');if(!['currents','sst'].includes(kind)){res.statusCode=400;res.end(JSON.stringify({error:'Ungültige Ozeanebene.'}));return;}res.end(JSON.stringify(await getOcean(kind)));}catch(e){res.statusCode=502;res.end(JSON.stringify({error:'Ozeandaten derzeit nicht abrufbar: '+e.message}));}}
export function oceanPlugin(){return{name:'ocean-data',configureServer(server){server.middlewares.use(oceanHandler);},configurePreviewServer(server){server.middlewares.use(oceanHandler);}};}
