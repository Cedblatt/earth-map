export const GROUPS=['active','stations','starlink','gps-ops','weather','resource','geo','amateur'];
const cache=new Map(),pending=new Map(),failures=new Map();
const TTL=2*3600000;
const MIRROR='https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/';
let queue=Promise.resolve(),sourceBlockedUntil=0;
const parseRecords=text=>{if(text.length>24000000)throw Error('Datensatz zu gro\u00df.');const records=JSON.parse(text);if(!Array.isArray(records)||!records.length||records.length>50000)throw Error('Keine g\u00fcltigen Bahndaten verf\u00fcgbar.');return records;};
const validRecords=records=>records.filter(r=>Number.isSafeInteger(Number(r.NORAD_CAT_ID))&&r.OBJECT_NAME&&Number.isFinite(Date.parse(r.EPOCH))&&Number(r.MEAN_MOTION)>0&&Number(r.ECCENTRICITY)>=0&&Number(r.ECCENTRICITY)<1&&Number.isFinite(Number(r.BSTAR)));
export async function getSatellites(key,fetcher=fetch){
 if(!GROUPS.includes(key)&&!/^id:[1-9][0-9]{0,8}$/.test(key))throw Error('Unbekannte Satellitengruppe.');
 const old=cache.get(key);
 if(old&&Date.now()-Date.parse(old.retrievedAt)<TTL)return {...old,cached:true};
 if(pending.has(key))return pending.get(key);
 if(Date.now()<sourceBlockedUntil){if(old)return {...old,stale:true};throw Error('CelesTrak begrenzt derzeit den Zugriff (403/429). Vorhandene Daten bleiben nutzbar; neuer Abruf in fünf Minuten möglich.');}
 if(Date.now()-(failures.get(key)||0)<60000){if(old)return {...old,stale:true};throw Error('Datenquelle vorübergehend nicht verfügbar. Bitte nach einer Minute erneut versuchen.');}
 const work=queue.catch(()=>{}).then(async()=>{
  let source='CelesTrak GP',records=null,primaryError=null;
  try{
   if(Date.now()<sourceBlockedUntil)throw Error('CelesTrak-Zugriff vorübergehend begrenzt; bitte später erneut versuchen.');
   const parameter=key.startsWith('id:')?'CATNR='+key.slice(3):'GROUP='+key;
   const response=await fetcher('https://celestrak.org/NORAD/elements/gp.php?'+parameter+'&FORMAT=json',{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});
   if(!response.ok){if(response.status===403||response.status===429)sourceBlockedUntil=Date.now()+300000;throw Error(response.status===403||response.status===429?'CelesTrak begrenzt derzeit den Zugriff (HTTP '+response.status+'). Neuer Abruf in fünf Minuten möglich.':'CelesTrak HTTP '+response.status);}
   records=parseRecords(await response.text());
  }catch(error){
   primaryError=error;
   try{
    const slug=key.startsWith('id:')?'active':key;
    const response=await fetcher(MIRROR+slug+'.json',{signal:AbortSignal.timeout(45000),headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('Mirror HTTP '+response.status);
    records=parseRecords(await response.text());
    if(key.startsWith('id:'))records=records.filter(r=>String(r.NORAD_CAT_ID)===key.slice(3));
    source='CelesTrak GP (GitHub-Spiegel)';
   }catch(mirrorError){
    failures.set(key,Date.now());
    if(old)return {...old,stale:true,warning:'CelesTrak nicht erreichbar; zuvor abgerufene Bahnelemente.'};
    throw Error('Satellitendaten derzeit nicht erreichbar ('+(primaryError.message||'Netzwerk')+'; Spiegel: '+(mirrorError.message||'Netzwerk')+').');
   }
  }
  try{
   const valid=validRecords(records);
   if(!valid.length)throw Error(key.startsWith('id:')?'Keine Bahndaten für diese NORAD-ID.':'Keine gültigen Bahnelemente.');
   const value={source,group:key,retrievedAt:new Date().toISOString(),records:valid,stale:false,cached:false};
   cache.set(key,value);while(cache.size>48)cache.delete(cache.keys().next().value);return value;
  }catch(error){failures.set(key,Date.now());if(old)return {...old,stale:true,warning:'CelesTrak lieferte keine nutzbaren Bahnelemente; zuvor abgerufene Daten.'};throw error;}
 });
 queue=work.then(()=>new Promise(resolve=>setTimeout(resolve,350)),()=>{});pending.set(key,work);
 try{return await work;}finally{pending.delete(key);}
}
export async function satelliteHandler(req,res){
 try{const url=new URL(req.url,'http://localhost');const group=url.searchParams.get('group')||'stations';const id=url.searchParams.get('id');const key=id?'id:'+id:group;
 if(!GROUPS.includes(key)&&!/^id:[1-9][0-9]{0,8}$/.test(key)){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Ungültige Gruppe oder NORAD-ID.'}));return;}
 const data=await getSatellites(key);res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-cache'});res.end(JSON.stringify(data));
 }catch(e){res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:e instanceof Error?e.message:'Satellitendaten nicht verfügbar.'}));}
}
export function satellitePlugin(){const use=server=>{server.middlewares.use('/api/satellites',satelliteHandler);};return{name:'satellites',configureServer:use,configurePreviewServer:use};}
