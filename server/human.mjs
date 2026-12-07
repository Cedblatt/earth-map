import { mkdir, readFile, writeFile, rename, readdir, stat, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
export const humanSources = {
 population: { layer: 'GPW_Population_Density_2020', date: '', matrix: '1km', max: 6 },
 urban: { layer: 'MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual', date: '2024-01-01/', matrix: '500m', max: 7 },
 lights: { layer: 'VIIRS_Night_Lights', date: '2016-01-01/', matrix: '500m', max: 7 },
};
const root = resolve(process.env.HUMAN_CACHE_DIR || '.cache/human-v1');
const pending = new Map(); let active = 0; const queue = []; let lastPrune = 0;
async function slot(fn) {
 if (active >= 6) { if (queue.length >= 96) throw Error('Kachelwarteschlange voll. Bitte kurz warten.'); await new Promise(r => queue.push(r)); }
 active++; try { return await fn(); } finally { active--; queue.shift()?.(); }
}
export function tileAddress(kind, z, x, y) {
 const source = humanSources[kind], span = 288 / 2 ** z;
 if (!source || ![z,x,y].every(Number.isInteger) || z < 0 || z > source.max || x < 0 || y < 0 || x >= Math.ceil(360/span) || y >= Math.ceil(180/span)) throw Error('Ungültige wissenschaftliche Kachel.');
 return `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${source.layer}/default/${source.date}${source.matrix}/${z}/${y}/${x}.png`;
}
function valid(b) { return b.length > 32 && b.length < 4 * 1024 * 1024 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && b.readUInt32BE(16) === 512 && b.readUInt32BE(20) === 512; }
async function prune() {
 if (Date.now()-lastPrune<60000) return; lastPrune=Date.now();
 const names=(await readdir(root)).filter(n=>n.endsWith('.png'));
 const files=await Promise.all(names.map(async n=>({name:n,...await stat(resolve(root,n))})));
 let size=files.reduce((n,f)=>n+f.size,0), count=files.length;
 for(const f of files.sort((a,b)=>a.mtimeMs-b.mtimeMs)){if(size<=128*1024*1024&&count<=1200)break;await unlink(resolve(root,f.name)).catch(()=>{});size-=f.size;count--;}
}
export async function getHumanTile(kind,z,x,y,{offline=false}={}) {
 const url=tileAddress(kind,z,x,y), key=`${kind}-${z}-${x}-${y}`, file=resolve(root,key+'.png');
 try { const data=await readFile(file); if(valid(data))return{data,cache:'disk'}; }catch{}
 if(offline)throw Error('Diese Kachel ist lokal noch nicht verfügbar.');
 if(pending.has(key))return pending.get(key);
 const promise=slot(async()=>{
  const response=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{'User-Agent':'EarthMap scientific raster viewer'}});
  if(!response.ok)throw Error(`NASA GIBS antwortet mit HTTP ${response.status}.`);
  const data=Buffer.from(await response.arrayBuffer()); if(!valid(data))throw Error('NASA lieferte keine gültige 512-Pixel-PNG-Kachel.');
  try{await mkdir(root,{recursive:true});const temp=file+'.tmp';await writeFile(temp,data);await rename(temp,file);await prune().catch(()=>{});}catch{/* read-only hosting still serves the tile from source */}
  return{data,cache:'source'};
 }).finally(()=>pending.delete(key));pending.set(key,promise);return promise;
}
export async function humanHandler(req,res) {
 try {
  const u=new URL(req.url,'http://localhost'),m=u.pathname.match(/^\/api\/human\/tile\/(population|urban|lights)\/(\d+)\/(\d+)\/(\d+)\.png$/);
  if(!m){res.writeHead(400);res.end('Ungültige Kachelanfrage');return;}
  const result=await getHumanTile(m[1],+m[2],+m[3],+m[4]);
  res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'public, max-age=31536000, immutable','X-Human-Cache':result.cache,'X-Content-Type-Options':'nosniff'});res.end(result.data);
 }catch(e){res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:e.message}));}
}
export function humanPlugin(){const register=server=>{server.middlewares.use('/api/human',async(req,res)=>{req.url='/api/human'+req.url;await humanHandler(req,res);});};return{name:'human-scientific-tiles',configureServer:register,configurePreviewServer:register};}
