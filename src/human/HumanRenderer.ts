import type { EarthEngine } from '../engine/EarthEngine';
import { sources, tilePoint, type HumanKind, type HumanOptions } from './data';
import { loadTile, peekTile } from './tiles';
type View=NonNullable<ReturnType<EarthEngine['weatherViewport']>>;
export function sameHumanView(a:View|null,b:View){if(!a||a.mode!==b.mode||a.width!==b.width||a.height!==b.height)return false;if(a.mode==='ae')return Math.abs(a.left-b.left)+Math.abs(a.top-b.top)+Math.abs(a.right-b.right)+Math.abs(a.bottom-b.bottom)<Math.max(1,Math.abs(b.right-b.left))*1e-7;const x=a.key.split(',').map(Number),y=b.key.split(',').map(Number);return x.length===y.length&&x.every((v,i)=>Math.abs(v-y[i])<(i>=12?.02:1e-8));}
export interface HumanStatus {loading:boolean;loaded:number;total:number;local:number;error:string;level:number}
export class HumanRenderer {
 private canvas=document.createElement('canvas');private source=document.createElement('canvas');private ctx:CanvasRenderingContext2D;
 private view:View|null=null;private target:View|null=null;private coords:Float32Array|null=null;private image:ImageData|null=null;
 private work=0;private timer:ReturnType<typeof setTimeout>|undefined;private paintTimer:ReturnType<typeof setTimeout>|undefined;
 private generation=0;private destroyed=false;private controller=new AbortController();private removeRender:()=>void;private observer:ResizeObserver;
 private status:HumanStatus={loading:false,loaded:0,total:0,local:0,error:'',level:0};private levels=new Map<HumanKind,number>();
 constructor(private host:HTMLDivElement,private engine:EarthEngine,private options:HumanOptions,private report:(s:HumanStatus)=>void){
  this.canvas.className='human-field';this.ctx=this.canvas.getContext('2d')!;host.append(this.canvas);
  this.removeRender=engine.viewer.scene.postRender.addEventListener(()=>this.check());this.observer=new ResizeObserver(()=>this.check());this.observer.observe(host);
  if(import.meta.env.DEV)(host as HTMLDivElement&{__humanDiagnostics?:()=>unknown}).__humanDiagnostics=()=>({view:this.view,target:this.target,building:!!this.work||!!this.timer,points:this.coords?this.coords.length/2:0,...this.status});this.check();
 }
 set(options:HumanOptions){const changed=['population','urban','lights'].some(k=>this.options[k as HumanKind]!==options[k as HumanKind]);this.options=options;if(changed&&this.view&&this.coords)this.request(this.view);else this.paint();}
 private publish(){if(!this.destroyed)this.report({...this.status});}
 private check(){if(this.destroyed||document.hidden)return;const next=this.engine.weatherViewport();if(!next||sameHumanView(this.target,next))return;
  this.target=next;this.generation++;cancelAnimationFrame(this.work);this.work=0;clearTimeout(this.timer);this.controller.abort();this.controller=new AbortController();
  if(this.view?.mode==='ae'&&next.mode==='ae')this.draw(next);else this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
  this.timer=setTimeout(()=>{this.timer=undefined;this.build(next);},160);
 }
 private build(view:View){const generation=this.generation,scale=Math.min(1,(view.mode==='ae'?640:320)/view.width,Math.sqrt(110000/(view.width*view.height))),w=Math.max(2,Math.ceil(view.width*scale)),h=Math.max(2,Math.ceil(view.height*scale)),coords=new Float32Array(w*h*2);coords.fill(NaN);let row=0;
  const chunk=()=>{this.work=0;if(this.destroyed||generation!==this.generation)return;const started=performance.now();do{for(let x=0;x<w;x++){const p=this.engine.weatherGeographic((x+.5)/w*view.width,(row+.5)/h*view.height);if(p){const i=(row*w+x)*2;coords[i]=p.lon;coords[i+1]=p.lat;}}row++;}while(row<h&&performance.now()-started<4);if(row<h)this.work=requestAnimationFrame(chunk);else{this.coords=coords;this.source.width=w;this.source.height=h;this.image=this.source.getContext('2d')!.createImageData(w,h);this.view=view;this.request(view);}};this.work=requestAnimationFrame(chunk);
 }
 private async request(view:View){if(!this.coords)return;this.controller.abort();this.controller=new AbortController();const signal=this.controller.signal,generation=this.generation;
  this.status={loading:true,loaded:0,total:0,local:0,error:'',level:0};this.levels.clear();const jobs:{kind:HumanKind;z:number;x:number;y:number}[]=[];
  for(const kind of ['lights','population','urban'] as HumanKind[]){if(!this.options[kind])continue;
   const meters=view.mode==='ae'?Math.abs(view.right-view.left)/view.width:Math.max(20,Math.abs(view.right-view.left)*1.5/view.width);
   let z=Math.min(sources[kind].max,Math.max(0,Math.ceil(Math.log2(62617/Math.max(1,meters))))),needed=new Map<string,{x:number;y:number}>();
   do{needed.clear();for(let i=0;i<this.coords.length;i+=2){if(!Number.isFinite(this.coords[i]))continue;const p=tilePoint(this.coords[i],this.coords[i+1],z);needed.set(`${p.x}/${p.y}`,p);}if(needed.size<=18||z===0)break;z--;}while(z>=0);
   this.levels.set(kind,z);this.status.level=Math.max(this.status.level,z);for(const p of needed.values())jobs.push({kind,z,x:p.x,y:p.y});
  }
  this.status.total=jobs.length;this.publish();this.paint();let index=0;
  const worker=async()=>{while(index<jobs.length&&!signal.aborted&&!this.destroyed){const job=jobs[index++];try{const t=await loadTile(job.kind,job.z,job.x,job.y,signal);if(signal.aborted||generation!==this.generation)return;this.status.loaded++;if(t.local)this.status.local++;}catch(e){if(signal.aborted)return;this.status.error=e instanceof Error?e.message:'Rasterabruf fehlgeschlagen.';}this.publish();clearTimeout(this.paintTimer);this.paintTimer=setTimeout(()=>this.paint(),100);}};
  await Promise.all(Array.from({length:Math.min(4,jobs.length)},worker));if(signal.aborted||this.destroyed||generation!==this.generation)return;clearTimeout(this.paintTimer);this.status.loading=false;this.publish();this.paint();
 }
 private paint(){if(!this.coords||!this.image||!this.view||this.destroyed)return;const d=this.image.data;d.fill(0);
  for(const kind of ['lights','population','urban'] as HumanKind[]){if(!this.options[kind])continue;const z=this.levels.get(kind);if(z===undefined)continue;const opacity=this.options[`${kind}Opacity`];
   for(let i=0,j=0;i<this.coords.length;i+=2,j+=4){const lon=this.coords[i];if(!Number.isFinite(lon))continue;const lat=this.coords[i+1];let sample:null|{paint:Uint8ClampedArray;p:ReturnType<typeof tilePoint>}=null;
    for(let level=z;level>=Math.max(0,z-3);level--){const p=tilePoint(lon,lat,level),t=peekTile(kind,level,p.x,p.y);if(t){sample={paint:t.paint,p};break;}}
    if(!sample)continue;const a=sample.paint,k=(sample.p.py*512+sample.p.px)*4,alpha=a[k+3]/255*opacity;if(!alpha)continue;
    const old=d[j+3]/255,total=alpha+old*(1-alpha);for(let c=0;c<3;c++)d[j+c]=(a[k+c]*alpha+d[j+c]*old*(1-alpha))/total;d[j+3]=Math.round(total*255);
   }
  }
  this.source.getContext('2d')!.putImageData(this.image,0,0);this.draw(this.engine.weatherViewport()??this.view);
 }
 private draw(next:View){if(!this.view||!this.image)return;if(this.canvas.width!==next.width||this.canvas.height!==next.height){this.canvas.width=next.width;this.canvas.height=next.height;}this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.ctx.imageSmoothingEnabled=true;const a=this.view;
  if(a.mode==='ae'&&next.mode==='ae')this.ctx.drawImage(this.source,(a.left-next.left)/(next.right-next.left)*next.width,(next.top-a.top)/(next.top-next.bottom)*next.height,(a.right-a.left)/(next.right-next.left)*next.width,(a.top-a.bottom)/(next.top-next.bottom)*next.height);
  else if(sameHumanView(a,next))this.ctx.drawImage(this.source,0,0,next.width,next.height);
 }
 destroy(){this.destroyed=true;this.generation++;clearTimeout(this.timer);clearTimeout(this.paintTimer);cancelAnimationFrame(this.work);this.controller.abort();this.removeRender();this.observer.disconnect();this.canvas.remove();this.coords=null;this.image=null;if(import.meta.env.DEV)delete(this.host as HTMLDivElement&{__humanDiagnostics?:unknown}).__humanDiagnostics;}
}
