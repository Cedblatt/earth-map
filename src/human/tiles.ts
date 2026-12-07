import { apiUrl } from '../network/api';
import { populationClass, populationColor, tilePoint, urbanPixel, type HumanKind, type PaletteEntry } from './data';
export interface HumanTile {raw:Uint8ClampedArray;paint:Uint8ClampedArray;local:boolean}
const tiles=new Map<string,HumanTile>(),inflight=new Map<string,Promise<HumanTile>>();
let palettePromise:Promise<PaletteEntry[]>|null=null;
export function palette(){return palettePromise??=fetch('/data/human/population-palette.json').then(r=>{if(!r.ok)throw Error('Dichte-Farbklassen konnten nicht geladen werden.');return r.json();}).catch(e=>{palettePromise=null;throw e;});}
export function peekTile(kind:HumanKind,z:number,x:number,y:number){const key=`${kind}/${z}/${x}/${y}`,t=tiles.get(key);return t;}
export function clearHumanTiles(){tiles.clear();}
export async function loadTile(kind:HumanKind,z:number,x:number,y:number,signal?:AbortSignal):Promise<HumanTile>{
 const key=`${kind}/${z}/${x}/${y}`,old=peekTile(kind,z,x,y);if(old)return old;
 const pending=inflight.get(key);if(pending){try{return await pending;}catch(e){if(!signal?.aborted&&e instanceof DOMException&&e.name==='AbortError')return loadTile(kind,z,x,y,signal);throw e;}}
 const p=(async()=>{
  const response=await fetch(apiUrl(`/api/human/tile/${key}.png`),{signal});
  if(!response.ok){let message='Wissenschaftliche Rasterkachel nicht verfügbar.';try{message=(await response.json()).error||message;}catch{}throw Error(message);}
  const bitmap=await createImageBitmap(await response.blob());
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(bitmap,0,0);bitmap.close();
  const raw=ctx.getImageData(0,0,512,512).data,paint=new Uint8ClampedArray(raw.length),colors=kind==='population'?await palette():[];
  const lookup=new Map<number,number[]>();for(const c of colors)lookup.set(c.rgb[0]*65536+c.rgb[1]*256+c.rgb[2],populationColor(c));
  for(let i=0;i<raw.length;i+=4){
   if(kind==='population'){const c=raw[i+3]>200?lookup.get(raw[i]*65536+raw[i+1]*256+raw[i+2]):null;if(c){paint[i]=c[0];paint[i+1]=c[1];paint[i+2]=c[2];paint[i+3]=c[3];}}
   else if(kind==='urban'){if(urbanPixel(raw[i],raw[i+1],raw[i+2],raw[i+3])){paint[i]=255;paint[i+1]=132;paint[i+2]=83;paint[i+3]=245;}}
   else {const v=Math.max(raw[i],raw[i+1],raw[i+2])/255;if(raw[i+3]){paint[i]=3;paint[i+1]=6;paint[i+2]=12;paint[i+3]=220;if(v>.035){paint[i]=Math.min(255,raw[i]*1.05+15);paint[i+1]=Math.min(255,raw[i+1]*.92+8);paint[i+2]=raw[i+2]*.65;paint[i+3]=Math.round(220+35*Math.min(1,v*2.2));}}}
  }
  const tile={raw,paint,local:response.headers.get('X-Human-Cache')==='disk'};tiles.set(key,tile);
  while(tiles.size>64)tiles.delete(tiles.keys().next().value!);return tile;
 })().finally(()=>inflight.delete(key));inflight.set(key,p);return p;
}
export async function inspectHuman(kind:HumanKind,lon:number,lat:number,signal?:AbortSignal){const z=kind==='population'?6:7,p=tilePoint(lon,lat,z),t=await loadTile(kind,z,p.x,p.y,signal),i=(p.py*512+p.px)*4;return{kind,rgba:[...t.raw.slice(i,i+4)],density:kind==='population'?populationClass(t.raw[i],t.raw[i+1],t.raw[i+2],t.raw[i+3],await palette()):null,urban:kind==='urban'&&urbanPixel(t.raw[i],t.raw[i+1],t.raw[i+2],t.raw[i+3]),local:t.local};}
