import {Cartesian2,BoundingSphere,ComponentDatatype,Geometry,GeometryAttribute,GeometryAttributes,GeometryInstance,Material,MaterialAppearance,Primitive,PrimitiveCollection,PrimitiveType,PerspectiveFrustum,Viewer,Cartesian3} from 'cesium';
import {ae} from '../geo/AzimuthalEquidistant';
import {mercatorLatitude,satelliteUrl,worldImageryUrl} from './ImagerySources';
import {selectTiles,tileKey,type Bounds,type ImageryTile} from './TileSelection';
import {ancestorUV,overlaps,planRequests} from './TileRequests';
interface Tile{key:string;level:number;x:number;y:number;base:boolean;primitive?:Primitive;image?:ImageBitmap;last:number;retryAt:number;attempts:number;bounds:Bounds;}
interface Download{controller:AbortController;started:number;}
interface Patch{primitive:Primitive;source:string;previous?:string;fadeStart?:number;}
const FADE_MS=220;
const BUILDS_PER_FRAME=2;
const CACHE_LIMIT=512;
/** One Cesium scene, two real raster sources: NASA geographic polar fallback,
 * Esri Web Mercator pyramid reprojected into tessellated AE meshes.
 * Textures are sampled in their SOURCE projection, not linear geographic latitude. */
export class ImageryTiles{
 readonly collection:PrimitiveCollection;
 private tiles=new Map<string,Tile>();private queue:Tile[]=[];private active=new Map<string,Download>();private wanted=new Set<string>();
 private patches=new Map<string,Patch>();private visibleLeaves:ImageryTile[]=[];private refreshing=false;
 private interacting=false;private dirty=true;private created=0;private commits=0;private displayedLevel=-1;
 setInteracting(value:boolean){if(this.interacting===value)return;this.interacting=value;if(!value){this.dirty=true;this.viewer.scene.requestRender();}}
 private bestSource(leaf:ImageryTile){
  for(let z=leaf.level;z>=0;z--){const d=2**(leaf.level-z),candidate=this.tiles.get(tileKey(z,Math.floor(leaf.x/d),Math.floor(leaf.y/d)));if(candidate?.image)return candidate;}
  return undefined;
 }
 private disposed=false;private enabled=true;private clock=0;private lastViewKey='';private retryTimer:ReturnType<typeof setTimeout>|undefined;
 private retryWake=0;private failures=0;private leaves:ImageryTile[]=[];private removePostRender:()=>void;
 private refreshVisibility(){
  if(this.refreshing||this.disposed||!this.enabled||this.interacting)return;
  this.refreshing=true;
  try{
   const now=performance.now();let animating=false,preparing=false;
   for(const patch of this.patches.values())if(patch.fadeStart!==undefined){
    const uniforms=(patch.primitive.appearance as MaterialAppearance).material.uniforms;
    const t=Math.min(1,(now-patch.fadeStart)/(window.matchMedia('(prefers-reduced-motion: reduce)').matches?1:FADE_MS));uniforms.blend=t*t*(3-2*t);
    if(t===1){patch.fadeStart=undefined;patch.previous=undefined;uniforms.previousImage=uniforms.image;uniforms.previousScale=uniforms.uvScale;uniforms.previousOffset=uniforms.uvOffset;}else animating=true;
   }
   if(this.dirty){
    const keep=new Set(this.leaves.map(t=>t.key));let built=0,changed=0,waiting=false;
    // Build at most two small meshes per render. Old coverage stays visible.
    for(const leaf of this.leaves){
     const old=this.patches.get(leaf.key),source=this.bestSource(leaf);
     if(!source){waiting=true;continue;}
     if(!old){
      if(built>=BUILDS_PER_FRAME){waiting=true;preparing=true;continue;}
      let initial=source;
      for(let level=leaf.level-1;level>=0;level--){
       const d=2**(leaf.level-level),parent=this.patches.get(tileKey(level,Math.floor(leaf.x/d),Math.floor(leaf.y/d)));
       const candidate=parent?.primitive.show?this.tiles.get(parent.source):undefined;
       if(candidate?.image){initial=candidate;break;}
      }
      const primitive=this.create({...initial,...leaf,base:false},initial.image!,initial);primitive.show=false;
      this.collection.add(primitive);this.patches.set(leaf.key,{primitive,source:initial.key});built++;this.created++;waiting=true;preparing=true;
     }else if(old.source!==source.key){
      if(!old.primitive.show){waiting=true;preparing=true;continue;}
      if(old.fadeStart!==undefined||changed>=2){waiting=true;animating=true;continue;}
      const uv=ancestorUV(leaf,source),uniforms=(old.primitive.appearance as MaterialAppearance).material.uniforms;
      uniforms.previousImage=uniforms.image;uniforms.previousScale=uniforms.uvScale;uniforms.previousOffset=uniforms.uvOffset;
      uniforms.image=source.image;uniforms.uvScale=new Cartesian2(uv.scale,uv.scale);uniforms.uvOffset=new Cartesian2(uv.x,uv.y);
      old.previous=old.source;old.source=source.key;old.fadeStart=now;uniforms.blend=0;changed++;animating=true;
     }
    }
    const ready=this.leaves.every(leaf=>this.patches.get(leaf.key)?.primitive.ready);
    if(ready){
     let committed=false;
     for(const [key,patch] of this.patches){if(!keep.has(key)){this.collection.remove(patch.primitive);this.patches.delete(key);committed=true;}else if(!patch.primitive.show){patch.primitive.show=true;committed=true;}}
     if(committed)this.commits++;
    }else{waiting=true;preparing||=this.leaves.some(leaf=>{const patch=this.patches.get(leaf.key);return patch&&!patch.primitive.ready;});}
    this.dirty=waiting;
   }
   const level=this.visibleLeaves.reduce((max,leaf)=>{const p=this.patches.get(leaf.key);return p?.primitive.show?Math.max(max,this.tiles.get(p.source)?.level??-1):max;},-1);
   if(level>=0&&level!==this.displayedLevel){this.displayedLevel=level;this.status(`Esri-Luftbilder · Detailstufe ${level}`);}
   if(preparing||animating)this.viewer.scene.requestRender();
  }finally{this.refreshing=false;}
 }
 constructor(private viewer:Viewer,private status:(message:string)=>void){this.collection=viewer.scene.primitives.add(new PrimitiveCollection());this.removePostRender=viewer.scene.preRender.addEventListener(()=>this.refreshVisibility());this.update();}
 setVisible(value:boolean){if(value===this.enabled)return;this.enabled=value;this.collection.show=value;if(value){this.lastViewKey='';this.update();}else{this.queue=[];for(const d of this.active.values())d.controller.abort();}}
 update(){
  if(this.disposed||!this.enabled||this.interacting)return;this.clock++;
  const cam=this.viewer.camera,canvas=this.viewer.canvas;
  // moveEnd, settle callbacks and explicit calls often describe the same camera.
  // Re-running the full tile selection then is wasted work.
  const viewKey=[cam.position.x,cam.position.y,cam.position.z,cam.direction.x,cam.direction.y,cam.direction.z,cam.up.x,cam.up.y,cam.up.z,canvas.clientWidth,canvas.clientHeight].join(',');
  if(viewKey===this.lastViewKey&&this.leaves.length){this.pump();return;}
  this.lastViewKey=viewKey;
  const height=Math.max(60,cam.position.z);
  const span=height*Math.tan(((cam.frustum as PerspectiveFrustum).fovy??Math.PI/3)/2)*2;
  const halfY=span*.5,halfX=halfY*canvas.clientWidth/Math.max(1,canvas.clientHeight);
  let view={minX:cam.position.x-halfX,maxX:cam.position.x+halfX,minY:cam.position.y-halfY,maxY:cam.position.y+halfY};
  // Perspective footprint: clip rays to the actual AE plane, not the camera's XY position.
  const hits:Cartesian3[]=[];
  for(const [x,y] of [[0,0],[canvas.clientWidth,0],[0,canvas.clientHeight],[canvas.clientWidth,canvas.clientHeight]]){
   const ray=cam.getPickRay(new Cartesian2(x,y));if(ray&&ray.direction.z< -1e-8){const t=-ray.origin.z/ray.direction.z;if(t>0)hits.push(Cartesian3.add(ray.origin,Cartesian3.multiplyByScalar(ray.direction,t,new Cartesian3()),new Cartesian3()));}
  }
  if(hits.length===4)view={minX:Math.min(...hits.map(p=>p.x)),maxX:Math.max(...hits.map(p=>p.x)),minY:Math.min(...hits.map(p=>p.y)),maxY:Math.max(...hits.map(p=>p.y))};
  else if(cam.direction.z>-.999)view={minX:-21000000,maxX:21000000,minY:-21000000,maxY:21000000};
  const buffer={minX:view.minX-halfX*.35,maxX:view.maxX+halfX*.35,minY:view.minY-halfY*.35,maxY:view.maxY+halfY*.35};
  // A phone does not need the same number of 256px meshes as a desktop. Fewer
  // primitives mean fewer synchronous Cesium geometry batches during zoom.
  const maxLeaves=Math.max(40,Math.min(104,Math.ceil(canvas.clientWidth*canvas.clientHeight/7200)));
  const selection=selectTiles(buffer,span/Math.max(1,canvas.height),maxLeaves);
  const nextKeys=new Set(selection.leaves.map(t=>t.key));
  for(const [key,patch] of this.patches)if(!patch.primitive.show&&!nextKeys.has(key)){this.collection.remove(patch.primitive);this.patches.delete(key);}
  this.leaves=selection.leaves;this.visibleLeaves=this.leaves.filter(t=>overlaps(t.bounds,view));
  const wanted:Tile[]=[];
  // GIBS L0: 288-degree geographic matrix, two clipped columns, one row.
  for(let x=0;x<2;x++){const base=this.tiles.get(`nasa/0/${x}/0`);wanted.push(base??{key:`nasa/0/${x}/0`,level:0,x,y:0,base:true,primitive:undefined,last:this.clock,retryAt:0,attempts:0,bounds:{minX:-Infinity,maxX:Infinity,minY:-Infinity,maxY:Infinity}});}
  for(const t of selection.tiles){const existing=this.tiles.get(t.key);if(existing){wanted.push(existing);}else{wanted.push({key:t.key,level:t.level,x:t.x,y:t.y,base:false,primitive:undefined,last:this.clock,retryAt:0,attempts:0,bounds:t.bounds});}}
  this.wanted=new Set(wanted.map(t=>t.key));
  for(const t of wanted){t.last=this.clock;this.tiles.set(t.key,t);}
  for(const [key,d]of this.active){const t=this.tiles.get(key);if(!this.wanted.has(key)&&t&&!overlaps(t.bounds,buffer)&&performance.now()-d.started>500)d.controller.abort();}
  const order=[...wanted.filter(t=>t.base),...planRequests(selection.tiles,this.leaves,view).map(t=>this.tiles.get(t.key)!)];
  this.queue=order.filter(t=>!t.image&&!this.active.has(t.key)&&t.retryAt<=Date.now());
  this.dirty=true;
  // Protect this frame's parents/leaves; evict least recently used stale GPU tiles.
  const protectedSources=new Set([...this.patches.values()].flatMap(p=>p.previous?[p.source,p.previous]:[p.source]));
  const stale=[...this.tiles.values()].filter(t=>!this.wanted.has(t.key)&&!this.active.has(t.key)&&!protectedSources.has(t.key)).sort((a,b)=>a.last-b.last);
  for(const t of stale){if(this.tiles.size<=CACHE_LIMIT)break;if(t.primitive)this.collection.remove(t.primitive);t.image?.close();this.tiles.delete(t.key);}
  this.viewer.scene.requestRender();this.pump();
 }
 private pump(){
  if(this.disposed||!this.enabled)return;
  while(this.active.size<10&&this.queue.length){const tile=this.queue.shift()!;if(!this.wanted.has(tile.key)||tile.image||this.active.has(tile.key))continue;
   const controller=new AbortController();this.active.set(tile.key,{controller,started:performance.now()});void this.load(tile,controller);
  }
 }
 private async load(tile:Tile,controller:AbortController){
  const timeout=setTimeout(()=>controller.abort('timeout'),18000);let bitmap:ImageBitmap|undefined;
  try{
   let response:Response;
   if(tile.base){
    let online:Response|undefined;
    if(navigator.onLine)try{const r=await fetch(satelliteUrl(0,tile.x,0),{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(5000)])});if(r.ok)online=r;}catch{/* Use bundled geographic outlines when the public source is unavailable. */}
    response=online??await fetch(`/offline-map/base-${tile.x}.png`,{signal:controller.signal});
   }else response=await fetch(worldImageryUrl(tile.level,tile.x,tile.y),{signal:controller.signal});
   if(!response.ok)throw Error(`Imagery HTTP ${response.status}`);
   bitmap=await createImageBitmap(await response.blob(),{imageOrientation:'flipY'});
   if(this.disposed)return;
   tile.image=bitmap;bitmap=undefined;
   if(tile.base){tile.primitive=this.create(tile,tile.image);this.collection.add(tile.primitive);}
   this.dirty=true;
   tile.attempts=0;tile.retryAt=0;
   if(tile.base&&this.displayedLevel<0)this.status('Grundkarte bereit · Detailbilder werden geladen');
   this.viewer.scene.requestRender();
  }catch{
   if(!this.disposed&&this.enabled&&this.wanted.has(tile.key)&&(!controller.signal.aborted||controller.signal.reason==='timeout')){
    tile.attempts++;tile.retryAt=Date.now()+Math.min(60000,2000*2**Math.min(tile.attempts,5));this.failures++;
    this.status('Bildkachel nicht erreichbar · Grundkarte bleibt verfügbar');this.scheduleRetry(tile.retryAt);
   }
  }finally{
   bitmap?.close();clearTimeout(timeout);this.active.delete(tile.key);
   // If a canceled request became relevant again, do not lose it from the queue.
   if(!this.disposed&&this.enabled&&this.wanted.has(tile.key)&&!tile.image&&tile.retryAt<=Date.now())this.queue.push(tile);
   this.pump();
  }
 }
 private scheduleRetry(at:number){if(this.retryTimer&&this.retryWake<=at)return;clearTimeout(this.retryTimer);this.retryWake=at;this.retryTimer=setTimeout(()=>{this.retryTimer=undefined;this.update();},Math.max(100,at-Date.now()));}
 /** Diagnostics used by the real-browser navigation regression test. */
 diagnostics(){return{interacting:this.interacting,created:this.created,commits:this.commits,patches:this.patches.size,pending:this.leaves.filter(t=>!this.patches.get(t.key)?.primitive.ready).length,hidden:[...this.patches.values()].filter(p=>!p.primitive.show).length,fading:[...this.patches.values()].filter(p=>p.fadeStart!==undefined).length,dirty:this.dirty,active:this.active.size,queued:this.queue.length,cached:[...this.tiles.values()].filter(t=>t.image).length,leaves:this.leaves.length,visible:this.visibleLeaves.length,detail:this.visibleLeaves.filter(t=>{const p=this.patches.get(t.key);return p?.source===t.key&&p.primitive.show&&p.primitive.ready&&p.fadeStart===undefined;}).length,levels:[...new Set(this.visibleLeaves.map(t=>t.level))]};}
 private create(tile:Tile,image:ImageBitmap,source:Tile=tile){
  const angular=tile.base?288:360/2**tile.level;
  // Adaptive tessellation: 1.5° in base, 0.5° in high LOD (level >= 12).
  const angularStep=tile.base?1.5:(tile.level>=12?0.5:1.5);
  const n=Math.max(2,Math.ceil(Math.min(angular,360)/angularStep));
  const positions:number[]=[],normals:number[]=[],st:number[]=[],indices:number[]=[];
  const count=2**tile.level;
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   const u=i/n,v=j/n;
   const west=tile.base?-180+tile.x*288:0;
   const lon=tile.base?west+(Math.min(180,west+288)-west)*u:(tile.x+u)/count*360-180;
   const lat=tile.base?90-180*v:mercatorLatitude((tile.y+v)/count);
   // All imagery lies within 3cm of the AE plane, independent of camera height.
   // Base map at z=.001, Esri tiles layered above it (z=.01 + level*.001).
   const p=ae.forward(lon,lat,tile.base?.001:.01+tile.level*.001);
   positions.push(p.x,p.y,p.z);normals.push(0,0,1);
   st.push(tile.base?(lon-west)/288:u,tile.base?1-(90-lat)/288:1-v);
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;indices.push(a,c,b,b,c,d);}
  const values=new Float64Array(positions);
  const geometry=new Geometry({attributes:{position:new GeometryAttribute({componentDatatype:ComponentDatatype.DOUBLE,componentsPerAttribute:3,values}),normal:new GeometryAttribute({componentDatatype:ComponentDatatype.FLOAT,componentsPerAttribute:3,values:new Float32Array(normals)}),st:new GeometryAttribute({componentDatatype:ComponentDatatype.FLOAT,componentsPerAttribute:2,values:new Float32Array(st)})}as GeometryAttributes,indices:new Uint32Array(indices),primitiveType:PrimitiveType.TRIANGLES,boundingSphere:BoundingSphere.fromVertices(values)});
  const uv=tile.base?{scale:1,x:0,y:0}:ancestorUV(tile,source);
  const material=new Material({fabric:{type:'AeRasterBlend',uniforms:{image:Material.DefaultImageId,previousImage:Material.DefaultImageId,blend:1,uvScale:new Cartesian2(uv.scale,uv.scale),uvOffset:new Cartesian2(uv.x,uv.y),previousScale:new Cartesian2(uv.scale,uv.scale),previousOffset:new Cartesian2(uv.x,uv.y)},source:'czm_material czm_getMaterial(czm_materialInput materialInput) { czm_material m = czm_getDefaultMaterial(materialInput); vec4 beforeColor = texture(previousImage, materialInput.st * previousScale + previousOffset); vec4 afterColor = texture(image, materialInput.st * uvScale + uvOffset); m.diffuse = mix(beforeColor.rgb, afterColor.rgb, blend); m.alpha = 1.0; return m; }'}});
  material.uniforms.image=image;material.uniforms.previousImage=image;
  return new Primitive({geometryInstances:new GeometryInstance({geometry}),appearance:new MaterialAppearance({material,flat:true,faceForward:true,translucent:false,closed:false,renderState:{depthTest:{enabled:true},polygonOffset:{enabled:!tile.base,factor:0,units:-4},cull:{enabled:false}}}),asynchronous:false,allowPicking:false});
 }
 destroy(){this.disposed=true;this.removePostRender();clearTimeout(this.retryTimer);this.queue=[];for(const d of this.active.values())d.controller.abort();for(const tile of this.tiles.values())tile.image?.close();this.tiles.clear();this.patches.clear();this.viewer.scene.primitives.remove(this.collection);}
}
