import type { EarthEngine } from '../engine/EarthEngine';
import { ae, DISC_RADIUS, type LonLat } from '../geo/AzimuthalEquidistant';
import { color, scalar, windStep, type WeatherFrame, type WeatherOptions } from './fields';
export type WeatherViewport = { width:number; height:number; left:number; right:number; top:number; bottom:number; mode?:'ae'|'globe'|'columbus'|'perspective-ae'; key?:string };
export interface FieldRendering {
  scalar?: typeof scalar; color?: typeof color; step?: typeof windStep;
  raster?: boolean; animated?: boolean; acceleration?: number;
  intensity?: (frame:WeatherFrame,p:LonLat)=>number;
}
interface Particle { point: LonLat; age: number; life: number }
export function screenPoint(p: LonLat, view: WeatherViewport) {
  const world=ae.forward(p.lon,p.lat);
  return { x:(world.x-view.left)/(view.right-view.left)*view.width, y:(view.top-world.y)/(view.top-view.bottom)*view.height };
}
export function geographicPoint(x: number, y: number, view: WeatherViewport): LonLat | null {
  const px=view.left+x/view.width*(view.right-view.left), py=view.top-y/view.height*(view.top-view.bottom);
  if(Math.hypot(px,py)>=DISC_RADIUS-1)return null;
  return ae.inverse(px,py);
}
function same(a: WeatherViewport | null,b: WeatherViewport) {
  if(!a||a.mode!==b.mode||a.width!==b.width||a.height!==b.height)return false;
  if(b.mode&&b.mode!=='ae'){
    const x=(a.key||'').split(',').map(Number),y=(b.key||'').split(',').map(Number);
    return x.length===16&&y.length===16&&x.every((v,i)=>Math.abs(v-y[i])<(i>=12&&i<=14?.25:1e-7));
  }
  return Math.abs(a.left-b.left)<.001 && Math.abs(a.top-b.top)<.001 && Math.abs(a.right-b.right)<.001 && Math.abs(a.bottom-b.bottom)<.001;
}
/** Canvas only: Cesium remains the sole camera and projection authority.
 * Scalar work is chunked, particles live in lon/lat, and all trails are cleared
 * when the camera changes (no screen-space trails drifting away from geography). */
export class WeatherRenderer {
  private field=document.createElement('canvas');
  private wind=document.createElement('canvas');
  private fieldContext: CanvasRenderingContext2D;
  private windContext: CanvasRenderingContext2D;
  private raster=document.createElement('canvas');
  private rasterView: WeatherViewport | null=null;
  private view: WeatherViewport | null=null;
  private particles: Particle[]=[];
  private frame: WeatherFrame;
  private options: WeatherOptions;
  private raf=0;
  private work=0;
  private generation=0;
  private rasterRow=0;
  private settle: ReturnType<typeof setTimeout> | undefined;
  private cleanup: () => void;
  private disposed=false;
  private previous=0;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private drawn=0;
  private lastStepMs=0;
  private maxStepMs=0;
  private lastLayer='';
  private fieldPulse=false;
  constructor(private host: HTMLElement,private engine: EarthEngine,frame: WeatherFrame,options: WeatherOptions,private rendering:FieldRendering={}) {
    this.frame=frame;this.options=options;
    this.field.className='weather-field';this.wind.className='weather-particles';
    this.field.setAttribute('aria-hidden','true');this.wind.setAttribute('aria-hidden','true');
    this.fieldContext=this.field.getContext('2d')!;this.windContext=this.wind.getContext('2d')!;
    host.append(this.field,this.wind);
    this.cleanup=engine.viewer.scene.postRender.addEventListener(()=>this.camera());
    this.reduced.addEventListener('change',this.onMotion);
    document.addEventListener('visibilitychange',this.visibility);
    if(import.meta.env.DEV)Object.defineProperty(host,'__weatherDiagnostics',{configurable:true,value:()=>({particles:this.particles.length,drawn:this.drawn,animation:!!this.raf,raster:!!this.rasterView,rasterView:this.rasterView,work:!!this.work,generation:this.generation,row:this.rasterRow,view:this.view,layer:this.frame.layer,stepMs:this.lastStepMs,maxStepMs:this.maxStepMs})});
    this.camera();this.scheduleWind();
  }
  private onMotion=()=>{cancelAnimationFrame(this.raf);this.raf=0;this.previous=0;this.windContext.clearRect(0,0,this.wind.width,this.wind.height);this.scheduleWind();};
  private visibility=()=>{if(document.hidden){cancelAnimationFrame(this.raf);this.raf=0;}else{this.previous=0;this.scheduleWind();}};
  set(frame: WeatherFrame, options: WeatherOptions) {
    const changed=this.frame!==frame;
    this.frame=frame;this.options=options;
    if(frame.layer!==this.lastLayer){this.lastLayer=frame.layer;this.fieldPulse=true;}
    this.field.style.opacity=String(options.opacity*(frame.layer==='wind'?.65:1));
    this.wind.style.opacity=String(options.opacity);
    if(changed){this.particles=[];this.windContext.clearRect(0,0,this.wind.width,this.wind.height);this.rasterView=null;this.fieldContext.clearRect(0,0,this.field.width,this.field.height);this.requestRaster();}
    if(frame.layer!=='wind'){cancelAnimationFrame(this.raf);this.raf=0;this.windContext.clearRect(0,0,this.wind.width,this.wind.height);}else this.scheduleWind();
  }
  private geographic(x:number,y:number,view:WeatherViewport){return !view.mode||view.mode==='ae'?geographicPoint(x,y,view):this.engine.weatherGeographic(x,y);}
  private screen(p:LonLat,view:WeatherViewport){return !view.mode||view.mode==='ae'?screenPoint(p,view):this.engine.weatherScreen(p);}
  private camera() {
    if(this.disposed)return;
    const next=this.engine.weatherViewport();if(!next)return;
    if(!same(this.view,next)){
      this.view=next;
      if(this.field.width!==next.width||this.field.height!==next.height){for(const c of [this.field,this.wind]){c.width=next.width;c.height=next.height;}}
      this.windContext.clearRect(0,0,next.width,next.height);
      this.drawRaster();
      this.generation++;cancelAnimationFrame(this.work);this.work=0;
      clearTimeout(this.settle);this.settle=setTimeout(()=>this.requestRaster(),140);
      if(this.reduced.matches)this.scheduleWind();
    }
    this.field.style.opacity=String(this.options.opacity*(this.frame.layer==='wind'?.65:1));
    this.wind.style.opacity=String(this.options.opacity);
  }
  private drawRaster(){
    const view=this.view,old=this.rasterView;if(!view)return;
    const ctx=this.fieldContext;ctx.clearRect(0,0,view.width,view.height);
    if(!old)return;
    if(view.mode&&view.mode!=='ae'){if(same(old,view))ctx.drawImage(this.raster,0,0,view.width,view.height);return;}
    const sx=view.width/(view.right-view.left),sy=view.height/(view.top-view.bottom);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(this.raster,(old.left-view.left)*sx,(view.top-old.top)*sy,(old.right-old.left)*sx,(old.top-old.bottom)*sy);
  }
  private requestRaster(){
    if(this.disposed||!this.view)return;
    if(this.rendering.raster===false){this.rasterView={...this.view};return;}
    clearTimeout(this.settle);cancelAnimationFrame(this.work);
    const view={...this.view},frame=this.frame,token=++this.generation;
    // At most 75k samples, independent of display DPR. Bilinear field sampling
    // and canvas filtering avoid a square-per-model-cell presentation.
    const native=view.mode&&view.mode!=='ae';
    const scale=Math.min(native?.16:.25,(native?180:360)/view.width,Math.sqrt((native?22000:75000)/(view.width*view.height)));
    const width=Math.max(1,Math.round(view.width*scale)),height=Math.max(1,Math.round(view.height*scale));
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d')!,image=ctx.createImageData(width,height),values=new Float32Array(width*height).fill(NaN);
    let row=0;
    const chunk=()=>{
      this.work=0;if(this.disposed||token!==this.generation)return;
      const start=performance.now();
      while(row<height&&performance.now()-start<4){
        for(let x=0;x<width;x++){
          const p=this.geographic((x+.5)/width*view.width,(row+.5)/height*view.height,view);if(!p)continue;
          const value=(this.rendering.scalar??scalar)(frame,p.lon,p.lat);if(value===null)continue;
          values[row*width+x]=value;const rgba=(this.rendering.color??color)(frame.layer,value),i=(row*width+x)*4;
          image.data[i]=rgba[0];image.data[i+1]=rgba[1];image.data[i+2]=rgba[2];image.data[i+3]=rgba[3];
        }row++;this.rasterRow=row;
      }
      if(row<height){this.work=requestAnimationFrame(chunk);return;}
      ctx.putImageData(image,0,0);
      if(frame.layer==='pressure')this.contours(ctx,values,width,height);
      this.raster=canvas;this.rasterView=view;this.drawRaster();
      if(this.fieldPulse){this.fieldPulse=false;this.pulseField();}
    };
    this.work=requestAnimationFrame(chunk);
  }
  /** One short settle when a new data layer is first painted. Only compositor
   * opacity is animated; the raster pixels and their colours stay untouched. */
  private pulseField(){
    if(this.disposed||this.reduced.matches)return;
    const base=this.field.style.opacity||'1',value=parseFloat(base);
    if(!Number.isFinite(value))return;
    this.field.animate([{opacity:String(Math.max(0,value*.55))},{opacity:base}],{duration:420,easing:'cubic-bezier(.2,.7,.2,1)'});
  }
  /** Marching-squares edge intersections, every 4 hPa; ambiguous saddle cells
   * are omitted instead of inventing a connection. Raster field remains valid. */
  private contours(ctx: CanvasRenderingContext2D,values: Float32Array,w: number,h: number){
    ctx.strokeStyle='rgba(240,248,255,.62)';ctx.lineWidth=.32;
    for(let level=940;level<=1060;level+=4){ctx.beginPath();let labelled=false;
      for(let y=0;y<h-1;y+=2)for(let x=0;x<w-1;x+=2){
        const right=Math.min(w-1,x+2),bottom=Math.min(h-1,y+2);
        const corners=[[x,y,values[y*w+x]],[right,y,values[y*w+right]],[right,bottom,values[bottom*w+right]],[x,bottom,values[bottom*w+x]]];
        if(corners.some(p=>!Number.isFinite(p[2])))continue;
        const hits:number[][]=[];
        for(let e=0;e<4;e++){const a=corners[e],b=corners[(e+1)%4];if((a[2]<level)===(b[2]<level))continue;const t=(level-a[2])/(b[2]-a[2]);hits.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
        if(hits.length===2){ctx.moveTo(hits[0][0],hits[0][1]);ctx.lineTo(hits[1][0],hits[1][1]);if(!labelled&&x>w*.2&&x<w*.8&&y>h*.2&&y<h*.8){ctx.font='3px sans-serif';ctx.fillStyle='#fff';ctx.fillText(String(level),hits[0][0]+1,hits[0][1]);labelled=true;}}
      }ctx.stroke();
    }
  }
  private spawn(view: WeatherViewport): Particle | null {
    for(let tries=0;tries<8;tries++){
      const point=this.geographic(Math.random()*view.width,Math.random()*view.height,view);
      if(point&&Math.abs(point.lat)<89.6&&(this.rendering.scalar??scalar)(this.frame,point.lon,point.lat)!==null)return{point,age:Math.random()*60,life:70+Math.random()*80};
    }return null;
  }
  private scheduleWind(){
    if(this.disposed||this.raf||this.frame.layer!=='wind'||document.hidden||this.rendering.animated===false)return;
    this.raf=requestAnimationFrame(this.animate);
  }
  private animate=(now: number)=>{
    this.raf=0;if(this.disposed||!this.view||document.hidden||this.frame.layer!=='wind')return;
    const dt=this.previous?Math.min(.065,(now-this.previous)/1000):1/30;
    if(this.previous&&now-this.previous<30){this.scheduleWind();return;}this.previous=now;
    const started=performance.now();
    this.camera();const view=this.view,ctx=this.windContext;
    if(view.mode&&view.mode!=='ae'&&(!this.rasterView||!same(this.rasterView,view))){this.scheduleWind();return;}
    ctx.globalCompositeOperation='destination-in';ctx.fillStyle=`rgba(0,0,0,${Math.exp(-dt*2.8)})`;ctx.fillRect(0,0,view.width,view.height);ctx.globalCompositeOperation='source-over';
    const count=Math.min(this.options.density,view.mode&&view.mode!=='ae'?700:4200,Math.round(view.width*view.height/170));
    while(this.particles.length<count){const p=this.spawn(view);if(!p)break;this.particles.push(p);}
    this.particles.length=Math.min(count,this.particles.length);
    const intensity=this.rendering.intensity,glowPath=new Path2D(),corePath=new Path2D();
    ctx.globalCompositeOperation='lighter';this.drawn=0;
    // Visualization time is accelerated and adapted to viewport scale. Wind
    // velocity itself is never normalized; stronger winds travel further.
    const seconds=dt*this.options.speed*(this.rendering.acceleration??1)*Math.max(.0001,Math.min(200000,(view.right-view.left)/view.width*3));
    for(let i=0;i<this.particles.length;i++){
      let p=this.particles[i];
      if(p.age>p.life){const replacement=this.spawn(view);if(!replacement)continue;p=this.particles[i]=replacement;}
      const next=(this.rendering.step??windStep)(this.frame,p.point,seconds);if(!next||Math.abs(next.lat)>89.6){p.age=Infinity;continue;}
      const a=this.screen(p.point,view),b=this.screen(next,view);
      if(!a||!b){p.age=Infinity;continue;}
      const length=Math.hypot(b.x-a.x,b.y-a.y);
      if(b.x<0||b.y<0||b.x>view.width||b.y>view.height||length>24){p.age=Infinity;continue;}
      if(intensity){
        const alpha=Math.min(.95,Math.max(.15,intensity(this.frame,p.point)));
        ctx.beginPath();ctx.strokeStyle=`rgba(205,246,255,${alpha})`;ctx.lineWidth=1.15;
        ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        glowPath.moveTo(a.x,a.y);glowPath.lineTo(b.x,b.y);
      }else{
        glowPath.moveTo(a.x,a.y);glowPath.lineTo(b.x,b.y);
        corePath.moveTo(a.x,a.y);corePath.lineTo(b.x,b.y);
      }
      this.drawn++;p.point=next;p.age+=dt*30;
    }
    // A wide, faint cyan pass plus a thin bright core: additive blending turns
    // the existing particle trails into light filaments without changing data.
    ctx.strokeStyle='rgba(105,200,255,.12)';ctx.lineWidth=3.6;ctx.stroke(glowPath);
    if(!intensity){ctx.strokeStyle='rgba(232,252,255,.76)';ctx.lineWidth=1.05;ctx.stroke(corePath);}
    ctx.globalCompositeOperation='source-over';
    this.lastStepMs=performance.now()-started;this.maxStepMs=Math.max(this.maxStepMs,this.lastStepMs);
    if(!this.reduced.matches)this.scheduleWind();
  };
  destroy(){
    this.disposed=true;this.generation++;cancelAnimationFrame(this.raf);cancelAnimationFrame(this.work);clearTimeout(this.settle);this.cleanup();
    this.reduced.removeEventListener('change',this.onMotion);document.removeEventListener('visibilitychange',this.visibility);
    delete (this.host as HTMLElement&{__weatherDiagnostics?:unknown}).__weatherDiagnostics;
    this.field.remove();this.wind.remove();this.particles=[];
  }
}
