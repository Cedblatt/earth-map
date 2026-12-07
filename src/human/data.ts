export type HumanKind = 'population' | 'urban' | 'lights';
export const sources = {
 population:{name:'Bevölkerungsdichte',dataset:'CIESIN GPWv4 Rev.11 · Schätzung 2020',resolution:'30 Bogensekunden (~1 km am Äquator)',max:6},
 urban:{name:'Bebaute Flächen',dataset:'NASA MODIS MCD12Q1 · IGBP Klasse 13 · 2024',resolution:'500 m · jährliche satellitenbasierte Klassifikation',max:7},
 lights:{name:'Nachtlichter',dataset:'NASA VIIRS Black Marble · Komposit 2016',resolution:'500 m · beobachtetes Nachtlicht, visualisiert',max:7},
} as const;
export interface City {id:number;name:string;population:number;lon:number;lat:number;polygons:number[][][][]}
export interface PaletteEntry {rgb:number[];value:string}
export interface HumanOptions {population:boolean;urban:boolean;lights:boolean;cities:boolean;populationOpacity:number;urbanOpacity:number;lightsOpacity:number}
export const initialHuman:HumanOptions={population:false,urban:false,lights:false,cities:false,populationOpacity:.7,urbanOpacity:.85,lightsOpacity:.85};
export function tilePoint(lon:number,lat:number,z:number){const span=288/2**z,px=((lon+180)%360+360)%360/span,py=(90-Math.max(-90,Math.min(90,lat)))/span;const y=Math.min(Math.ceil(180/span)-1,Math.floor(py));return{x:Math.floor(px),y,px:Math.min(511,Math.floor((px-Math.floor(px))*512)),py:Math.min(511,Math.floor((py-y)*512)),span};}
export function populationClass(r:number,g:number,b:number,a:number,palette:PaletteEntry[]){if(a<200)return null;let best:PaletteEntry|null=null,distance=Infinity;for(const p of palette){const d=(r-p.rgb[0])**2+(g-p.rgb[1])**2+(b-p.rgb[2])**2;if(d<distance){best=p;distance=d;}}return distance<=100?best:null;}
export function classText(p:PaletteEntry|null){if(!p)return 'Keine auswertbaren Daten';const n=p.value.match(/[\d.]+/g)?.map(Number);if(!n||n.length<2)return 'Keine auswertbaren Daten';if(n[1]>=1e6)return '≥ 1.000 Einw./km² (oberste Darstellungsklasse)';return `${n[0].toLocaleString('de-DE')} bis < ${n[1].toLocaleString('de-DE')} Einw./km²`;}
export function urbanPixel(r:number,g:number,b:number,a:number){return a>200&&r>245&&g<10&&b<10;}
export function populationColor(entry:PaletteEntry){const a=entry.value.match(/[\d.]+/g)!.map(Number),v=Math.min(1,Math.log10(1+Math.max(a[0],a[1]>=1e6?1500:(a[0]+a[1])/2))/3.3);return[Math.round(34+220*v),Math.round(65+120*Math.sin(v*Math.PI)),Math.round(90-40*v),Math.round(50+205*v)];}
