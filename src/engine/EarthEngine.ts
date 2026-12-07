import * as C from 'cesium';
import {ae,DISC_RADIUS,EARTH_RADIUS,DEG,type LonLat} from '../geo/AzimuthalEquidistant';
import {densify} from '../data/geojson';
import type {FeatureCollection,GeoGeometry,MapState,Place,ViewMode} from '../types';
import {ImageryTiles} from './ImageryTiles';
import {WORLD_IMAGERY_URL,WORLD_IMAGERY_MAX_LEVEL,WORLD_IMAGERY_CREDIT} from './ImagerySources';
interface Events{status:(s:string)=>void;hover:(p:LonLat|null)=>void;select:(p:Place)=>void;scale:(km:number)=>void;error:(s:string)=>void;}
/** Cached affine screen→AE-plane mapping for a top-down, possibly rotated camera. */
interface AEBasis{key:string;x0:number;y0:number;ax:number;ay:number;bx:number;by:number;ixx:number;ixy:number;iyx:number;iyy:number;}
export class EarthEngine{
 celestialPick:((id:'sun'|'moon')=>void)|null=null;
 aircraftPick:((id:string)=>void)|null=null;
 observerPick:(()=>void)|null=null;
 aircraftPosition(lon:number,lat:number,height:number){return this.state.mode==='ae'?ae.forward(lon,lat,.15):C.Cartesian3.fromDegrees(lon,lat,this.state.mode==='globe'?height:1200);}
 followAircraft(lon:number,lat:number){
  if(this.state.mode==='ae'){const p=ae.forward(lon,lat);this.viewer.camera.setView({destination:new C.Cartesian3(p.x,p.y,this.viewer.camera.position.z),orientation:{direction:new C.Cartesian3(0,0,-1),up:new C.Cartesian3(0,1,0)}});this.refreshTilesSoon();}
  else{const camera=this.viewer.camera;camera.setView({destination:C.Cartesian3.fromDegrees(lon,lat,Math.max(5000,camera.positionCartographic.height)),orientation:{heading:camera.heading,pitch:camera.pitch,roll:camera.roll}});}
  this.viewer.scene.requestRender();
 }
 satellitePick:((id:number)=>void)|null=null;
 humanPick:((id:number)=>void)|null=null;
 private modelTilt=0;private modelBearing=0;
 private rotationMode=false;
 private touchOrbit=false;
 private observerCamera:{point:LonLat;azimuth:number;elevation:number}|null=null;
 get modelObserverCamera(){return this.observerCamera?{...this.observerCamera,point:{...this.observerCamera.point}}:null;}
 private leaveObserverCamera(){if(this.observerCamera){this.observerCamera=null;const f=this.viewer.camera.frustum;if('fov' in f)f.fov=Math.PI/3;}}
 modelSceneView(tilt:number,bearing:number,zoom:number){
  if(this.state.mode!=='ae')return;
  this.home(false);this.viewer.camera.position.z=DISC_RADIUS*2.0/Math.max(.5,Math.min(5,zoom));this.setModelCamera(tilt,bearing);
 }
 get modelCamera(){return {tilt:this.modelTilt,bearing:this.modelBearing};}
 setModelCamera(tilt:number,bearing:number){
  if(this.state.mode!=='ae'||!Number.isFinite(tilt)||!Number.isFinite(bearing))return;
  this.leaveObserverCamera();this.cancelZoom();const camera=this.viewer.camera,w=this.viewer.canvas.clientWidth,h=this.viewer.canvas.clientHeight;
  const target=this.planeAt(w/2,h/2)??new C.Cartesian3(0,0,0);
  this.modelTilt=Math.max(0,Math.min(60,tilt));this.modelBearing=bearing;
  const a=this.modelTilt*DEG,b=bearing*DEG,z=camera.position.z;
  const direction=new C.Cartesian3(Math.sin(a)*Math.sin(b),Math.sin(a)*Math.cos(b),-Math.cos(a));
  const up=new C.Cartesian3(Math.cos(a)*Math.sin(b),Math.cos(a)*Math.cos(b),Math.sin(a));
  const position=C.Cartesian3.subtract(target,C.Cartesian3.multiplyByScalar(direction,z/Math.cos(a),new C.Cartesian3()),new C.Cartesian3());
  camera.setView({destination:position,orientation:{direction,up}});this.limitCamera();this.tiles.update();this.viewer.scene.requestRender();
 }
 modelDomeView(point:LonLat,radius:number){
  if(this.state.mode!=='ae'||![point.lon,point.lat,radius].every(Number.isFinite)||Math.abs(point.lat)>90||radius<=0)return;
  this.leaveObserverCamera();this.cancelZoom();const p=ae.forward(point.lon,point.lat),direction=new C.Cartesian3(0,Math.SQRT1_2,-Math.SQRT1_2),up=new C.Cartesian3(0,Math.SQRT1_2,Math.SQRT1_2);
  const target=new C.Cartesian3(p.x,p.y,radius*.35),position=C.Cartesian3.subtract(target,C.Cartesian3.multiplyByScalar(direction,radius*3.5,new C.Cartesian3()),new C.Cartesian3());
  this.modelTilt=45;this.modelBearing=0;this.viewer.camera.setView({destination:position,orientation:{direction,up}});this.tiles.update();this.viewer.scene.requestRender();
 }
 modelObserverView(point:LonLat,azimuth:number,elevation:number){
  if(this.state.mode!=='ae'||![point.lon,point.lat,azimuth,elevation].every(Number.isFinite)||Math.abs(point.lat)>90)return;
  this.cancelZoom();azimuth=((azimuth%360)+360)%360;elevation=Math.max(-20,Math.min(85,elevation));this.observerCamera={point:{...point},azimuth,elevation};const p=ae.forward(point.lon,point.lat),lon=point.lon*DEG,a=azimuth*DEG,e=Math.max(-30,Math.min(85,elevation))*DEG;
  const east=new C.Cartesian3(Math.cos(lon),Math.sin(lon),0),north=new C.Cartesian3(-Math.sin(lon),Math.cos(lon),0);
  const direction=new C.Cartesian3(east.x*Math.sin(a)*Math.cos(e)+north.x*Math.cos(a)*Math.cos(e),east.y*Math.sin(a)*Math.cos(e)+north.y*Math.cos(a)*Math.cos(e),Math.sin(e));
  const up=new C.Cartesian3(-direction.x*Math.tan(e),-direction.y*Math.tan(e),Math.cos(e));
  this.modelTilt=90-elevation;this.modelBearing=azimuth;this.viewer.camera.setView({destination:new C.Cartesian3(p.x,p.y,2000),orientation:{direction,up}});this.tiles.update();this.viewer.scene.requestRender();
 }
 get viewMode(){return this.state.mode;}
 satellitePosition(lon:number,lat:number,height:number,ground=false){return this.state.mode==='ae'?ae.forward(lon,lat,ground?.08:.12):C.Cartesian3.fromDegrees(lon,lat,this.state.mode==='globe'&&!ground?height:1200);}
 readonly viewer:C.Viewer;private tiles:ImageryTiles;private state:MapState;private countries:FeatureCollection|null=null;private cityData:FeatureCollection|null=null;
 private lines:C.PolylineCollection;private labels:C.LabelCollection;private points:C.PointPrimitiveCollection;private fills:C.PrimitiveCollection;
 private weatherOccluder=new C.EllipsoidalOccluder(C.Ellipsoid.WGS84,C.Cartesian3.ZERO);
 private flightFrame=0;private zoomFrame=0;private zoomTarget:number|null=null;private zoomX=0;private zoomY=0;private hoverAt=0;private disposed=false;private cleanups:(()=>void)[]=[];private timer:ReturnType<typeof setTimeout>|undefined;private terrainLoaded=false;private generation=0;private aeBearing=0;private aeBasisCache:AEBasis|null=null;
 private chrome:HTMLCanvasElement|null=null;private lock:{x:number;y:number;start:number}|null=null;private lockFrame=0;
 constructor(container:HTMLElement,state:MapState,private events:Events){
  this.state=state;C.CreditDisplay.cesiumCredit=new C.Credit('');C.Ion.defaultAccessToken=import.meta.env.VITE_CESIUM_ION_TOKEN||'';
  this.viewer=new C.Viewer(container,{animation:false,timeline:false,baseLayerPicker:false,geocoder:false,homeButton:false,sceneModePicker:false,navigationHelpButton:false,fullscreenButton:false,infoBox:false,selectionIndicator:false,baseLayer:false,skyBox:false,skyAtmosphere:false,requestRenderMode:true,maximumRenderTimeChange:Infinity,contextOptions:{webgl:{alpha:true,antialias:true,preserveDrawingBuffer:false}}});
  const s=this.viewer.scene;s.backgroundColor=C.Color.TRANSPARENT;s.globe.baseColor=C.Color.fromCssColorString('#163341');s.globe.enableLighting=false;s.fog.enabled=false;if(s.sun)s.sun.show=false;if(s.moon)s.moon.show=false;s.highDynamicRange=false;s.msaaSamples=1;this.viewer.resolutionScale=Math.min(window.devicePixelRatio,1.5);
  this.lines=s.primitives.add(new C.PolylineCollection());this.labels=s.primitives.add(new C.LabelCollection({scene:s}));this.points=s.primitives.add(new C.PointPrimitiveCollection());this.fills=s.primitives.add(new C.PrimitiveCollection());
  void C.SingleTileImageryProvider.fromUrl('/offline-map/world.png',{credit:'Natural Earth · Offline-Weltkarte'}).then(provider=>{if(!this.viewer.isDestroyed()){const layer=this.viewer.imageryLayers.addImageryProvider(provider,0);layer.show=this.state.layers.imagery;this.viewer.scene.requestRender();}}).catch(()=>events.status('Offline-Grundkarte konnte nicht geladen werden'));
const provider=new C.UrlTemplateImageryProvider({url:WORLD_IMAGERY_URL,maximumLevel:WORLD_IMAGERY_MAX_LEVEL,credit:WORLD_IMAGERY_CREDIT});this.viewer.imageryLayers.addImageryProvider(provider);provider.errorEvent.addEventListener(()=>events.status('Globus-Bilddienst meldet eine fehlende Kachel'));
  this.configureMode('ae');this.tiles=new ImageryTiles(this.viewer,events.status);this.bindInput();
  // A transparent 2D canvas for instrument chrome. It lives above the Cesium
  // canvas but below the React UI, so the ring can follow the projected disc
  // without touching the WebGL render loop or intercepting input.
  const chrome=document.createElement('canvas');chrome.className='map-chrome';chrome.setAttribute('aria-hidden','true');container.appendChild(chrome);this.chrome=chrome;
  this.cleanups.push(()=>chrome.remove());
  this.cleanups.push(s.postRender.addEventListener(()=>this.paintChrome()));
  this.cleanups.push(this.viewer.camera.moveEnd.addEventListener(()=>{if(this.state.mode==='ae'&&!this.zoomFrame&&!this.flightFrame)this.tiles.update();this.updateScale();}));
  this.cleanups.push(s.renderError.addEventListener((_scene:unknown,e:Error)=>events.error(`Darstellungsfehler: ${e.message}`)));
  this.home(false);this.loadData();
  if(import.meta.env.DEV)Object.defineProperty(container,'__mapDiagnostics',{value:(x?:number,y?:number)=>this.diagnostics(x,y),configurable:true});
 }
 private async loadData(){try{const [countries,cities]=await Promise.all(['countries','cities'].map(async n=>{const r=await fetch(`/data/${n}.geojson`);if(!r.ok)throw Error('Kartendaten konnten nicht geladen werden');return r.json() as Promise<FeatureCollection>;}));if(this.disposed)return;this.countries=countries;this.cityData=cities;this.rebuild();}catch(e){if(!this.disposed)this.events.error(String(e));}}
 private position(lon:number,lat:number,z=1200){return this.state.mode==='ae'?ae.forward(lon,lat,.1+z*.00001):C.Cartesian3.fromDegrees(lon,lat,z);}
 private configureMode(mode:ViewMode){this.leaveObserverCamera();this.modelTilt=0;this.modelBearing=0;this.aeBearing=0;this.aeBasisCache=null;this.cancelZoom();
  // The AE map is a flat textured plane; rendering it at full phone DPR costs
  // fill-rate without adding real detail. Globe/Columbus keep a sharper scale.
  this.viewer.resolutionScale=Math.min(window.devicePixelRatio,mode==='ae'?1.15:1.5);if(mode!=='ae'){this.rotationMode=false;this.viewer.canvas.style.cursor='';}this.viewer.camera.cancelFlight();const s=this.viewer.scene;s.globe.show=mode!=='ae';s.screenSpaceCameraController.enableInputs=mode!=='ae';if(mode==='columbus')s.morphToColumbusView(0);else if(s.mode!==C.SceneMode.SCENE3D)s.morphTo3D(0);if(mode==='ae'){this.viewer.camera.setView({destination:new C.Cartesian3(0,0,DISC_RADIUS*2.35),orientation:{direction:new C.Cartesian3(0,0,-1),up:new C.Cartesian3(0,1,0)}});}s.requestRender();}
 setState(next:MapState){const old=this.state;this.state=next;if(old.mode!==next.mode){this.generation++;this.configureMode(next.mode);this.tiles.collection.show=next.mode==='ae'&&next.layers.imagery;this.home(false);if(next.selected)this.flyTo(next.selected);}this.tiles.setVisible(next.mode==='ae'&&next.layers.imagery);for(let i=0;i<this.viewer.imageryLayers.length;i++)this.viewer.imageryLayers.get(i).show=next.layers.imagery;this.updateTerrain();this.rebuild();}
 private async updateTerrain(){const enabled=this.state.layers.terrain&&this.state.mode!=='ae';if(!enabled){if(this.terrainLoaded){this.viewer.terrainProvider=new C.EllipsoidTerrainProvider();this.terrainLoaded=false;}return;}if(this.terrainLoaded||!import.meta.env.VITE_CESIUM_ION_TOKEN)return;this.terrainLoaded=true;try{const terrain=await C.createWorldTerrainAsync();if(!this.disposed&&this.state.layers.terrain&&this.state.mode!=='ae')this.viewer.terrainProvider=terrain;else this.terrainLoaded=false;}catch{this.terrainLoaded=false;this.events.error('Cesium World Terrain ist nicht verfügbar. Token und Freigaben prüfen.');}}
 private rebuild(){if(this.disposed)return;this.lines.removeAll();this.labels.removeAll();this.points.removeAll();this.fills.removeAll();const {layers,mode}=this.state;
  if(mode==='ae'){const rim:Array<number[]>=[];for(let lon=-180;lon<=180;lon++)rim.push([lon,-90]);this.line(rim,'#486e7b',1,100);}
  if(layers.grid){for(let lat=-60;lat<=60;lat+=30){const coords:number[][]=[];for(let lon=-180;lon<=180;lon+=2)coords.push([lon,lat]);this.line(coords,'#507783',.7,300);}for(let lon=-180;lon<180;lon+=30)this.line([[lon,-89.99],[lon,90]],'#507783',.7,300);if(mode==='ae')for(const lat of [0,30,60])this.label(0,lat,`${lat}°`, '#8eaaaf',11,1000);}
  if(this.countries&&(layers.borders||!layers.imagery)){for(const f of this.countries.features){if(f.geometry){if(!layers.imagery&&mode==='ae')this.drawGeometry(f.geometry,'#233e47',true);if(layers.borders)this.outlineGeometry(f.geometry,'#a4b7a2',.75);}}}
  if(layers.cities&&this.cityData){const height=mode==='ae'?this.viewer.camera.position.z:20000000;const limit=height<8000000?65:22;const fs=[...this.cityData.features].sort((a,b)=>Number(b.properties?.POP_MAX??0)-Number(a.properties?.POP_MAX??0)).slice(0,limit);for(const f of fs){const p=f.properties??{},coords=f.geometry?.coordinates as number[];if(coords){this.point(coords[0],coords[1],3,'#d2d9d3');this.label(coords[0],coords[1],String(p.NAME_DE??p.NAME),'#e0e4df',11,1600);}}}
  if(this.state.selected){const p=this.state.selected;this.point(p.lon,p.lat,15,'#f1c583',p.id);this.point(p.lon,p.lat,5,'#17212a',p.id);this.label(p.lon,p.lat,p.name,'#fff0d3',13,2600);}
  this.viewer.scene.requestRender();
 }
 private line(coords:number[][],color:string,width=1,height=900){if(coords.length<2)return;const positions=densify(coords,1.5).map(c=>this.position(c[0],c[1],height));this.lines.add({positions,width,material:C.Material.fromType('Color',{color:C.Color.fromCssColorString(color).withAlpha(.55)})});}
 private point(lon:number,lat:number,size:number,color:string,id?:string){this.points.add({position:this.position(lon,lat,2500),pixelSize:size,color:C.Color.fromCssColorString(color),outlineWidth:2,outlineColor:C.Color.fromCssColorString('#0b1721'),id,disableDepthTestDistance:this.state.mode==='ae'?Number.POSITIVE_INFINITY:0});}
 private label(lon:number,lat:number,text:string,color:string,size:number,height:number){this.labels.add({position:this.position(lon,lat,height),text,font:`500 ${size}px sans-serif`,fillColor:C.Color.fromCssColorString(color),outlineColor:C.Color.fromCssColorString('#07111b'),outlineWidth:3,style:C.LabelStyle.FILL_AND_OUTLINE,pixelOffset:new C.Cartesian2(0,-15),horizontalOrigin:C.HorizontalOrigin.CENTER,verticalOrigin:C.VerticalOrigin.BOTTOM,disableDepthTestDistance:this.state.mode==='ae'?Number.POSITIVE_INFINITY:0});}
 private outlineGeometry(g:GeoGeometry,color:string,width=1){const c=g.coordinates as number[][][][];switch(g.type){case'LineString':this.line(g.coordinates as number[][],color,width);break;case'MultiLineString':case'Polygon':for(const line of g.coordinates as number[][][])this.line(line,color,width);break;case'MultiPolygon':for(const polygon of c)for(const line of polygon)this.line(line,color,width);break;case'GeometryCollection':g.geometries?.forEach(v=>this.outlineGeometry(v,color,width));}}
 private drawGeometry(g:GeoGeometry,color:string,fill=false){if(g.type==='GeometryCollection'){g.geometries?.forEach(v=>this.drawGeometry(v,color,fill));return;}if(g.type==='Point'){const c=g.coordinates as number[];this.point(c[0],c[1],8,color);return;}if(g.type==='MultiPoint'){for(const c of g.coordinates as number[][])this.point(c[0],c[1],7,color);return;}this.outlineGeometry(g,color,2);if(!fill||!['Polygon','MultiPolygon'].includes(g.type))return;
  const polygons=g.type==='Polygon'?[g.coordinates as number[][][]]:g.coordinates as number[][][][];
  for(const rings of polygons){if(this.state.mode==='ae'){const vertices:C.Cartesian3[]=[],holes:number[]=[];for(let r=0;r<rings.length;r++){if(r)holes.push(vertices.length);for(const c of densify(rings[r],1)){vertices.push(this.position(c[0],c[1],500));}}if(vertices.length<3)continue;const idx=C.PolygonPipeline.triangulate(vertices.map(p=>new C.Cartesian2(p.x,p.y)),holes);if(!idx.length)continue;const values=new Float64Array(vertices.flatMap(p=>[p.x,p.y,p.z]));const geometry=new C.Geometry({attributes:{position:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.DOUBLE,componentsPerAttribute:3,values})} as C.GeometryAttributes,indices:new Uint32Array(idx),primitiveType:C.PrimitiveType.TRIANGLES,boundingSphere:C.BoundingSphere.fromVertices(values)});this.fills.add(new C.Primitive({geometryInstances:new C.GeometryInstance({geometry,attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(C.Color.fromCssColorString(color).withAlpha(.35))}}),appearance:new C.PerInstanceColorAppearance({flat:true,translucent:true,renderState:{cull:{enabled:false},depthTest:{enabled:true}}}),asynchronous:false}));}
   else{const hierarchy=new C.PolygonHierarchy(rings[0].map(c=>this.position(c[0],c[1],500)),rings.slice(1).map(r=>new C.PolygonHierarchy(r.map(c=>this.position(c[0],c[1],500)))));this.fills.add(new C.Primitive({geometryInstances:new C.GeometryInstance({geometry:new C.PolygonGeometry({polygonHierarchy:hierarchy,vertexFormat:C.PerInstanceColorAppearance.VERTEX_FORMAT,height:500}),attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(C.Color.fromCssColorString(color).withAlpha(.35))}}),appearance:new C.PerInstanceColorAppearance({flat:true,translucent:true}),asynchronous:false}));}}
 }
 private planeAt(x:number,y:number){const ray=this.viewer.camera.getPickRay(new C.Cartesian2(x,y));if(!ray||Math.abs(ray.direction.z)<1e-10)return null;const t=-ray.origin.z/ray.direction.z;if(t<0)return null;return C.Cartesian3.add(ray.origin,C.Cartesian3.multiplyByScalar(ray.direction,t,new C.Cartesian3()),new C.Cartesian3());}
 coordinates(x:number,y:number):LonLat|null{if(this.state.mode==='ae'){const p=this.planeAt(x,y);if(!p||Math.hypot(p.x,p.y)>DISC_RADIUS)return null;return ae.inverse(p.x,p.y);}const ray=this.viewer.camera.getPickRay(new C.Cartesian2(x,y));if(!ray)return null;const hit=this.viewer.scene.globe.pick(ray,this.viewer.scene);if(!hit)return null;const c=C.Cartographic.fromCartesian(hit);return{lon:c.longitude/DEG,lat:c.latitude/DEG};}
 private bindInput(){const canvas=this.viewer.canvas;let down=false,moved=false,lastX=0,lastY=0,startX=0,startY=0;const pointers=new Map<number,{x:number;y:number}>();let pinch=0,lastMidX=0,lastMidY=0,startMidX=0,startMidY=0,startPinch=0,startAngle=0,lastAngle=0,gesture=false,gesturePivot:C.Cartesian3|null=null;let twoFinger:'none'|'pinch'|'drag'|'twist'='none';const gestureMoved=new Set<number>();
   const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
  const onDown=(e:PointerEvent)=>{const rect=canvas.getBoundingClientRect();pointers.set(e.pointerId,{x:e.clientX-rect.left,y:e.clientY-rect.top});if(this.state.mode==='ae'){this.cancelZoom();down=true;moved=pointers.size>1;if(pointers.size===2){const [a,b]=[...pointers.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);lastAngle=startAngle=Math.atan2(b.y-a.y,b.x-a.x);lastMidX=startMidX=(a.x+b.x)/2;lastMidY=startMidY=(a.y+b.y)/2;pinch=startPinch=d;gesture=false;gesturePivot=this.planeAt(startMidX,startMidY);twoFinger='none';gestureMoved.clear();}else gesturePivot=null;lastX=startX=e.offsetX;lastY=startY=e.offsetY;canvas.setPointerCapture(e.pointerId);this.viewer.camera.cancelFlight();}};
  const onMove=(e:PointerEvent)=>{const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;if(pointers.has(e.pointerId))pointers.set(e.pointerId,{x,y});if(this.state.mode==='ae'&&pointers.size===2){const [a,b]=[...pointers.values()];const dist=Math.hypot(a.x-b.x,a.y-b.y),angle=Math.atan2(b.y-a.y,b.x-a.x),midX=(a.x+b.x)/2,midY=(a.y+b.y)/2,dx=midX-lastMidX,dy=midY-lastMidY,turn=wrap(angle-lastAngle);
    // Zwei Finger wirken gleichzeitig: Pinch zoomt, Verdrehen dreht, Ziehen
    // verschiebt. Eine kleine Totzone verhindert, dass das Aufsetzen des
    // zweiten Fingers die Karte springen lässt.
    if(!gesture){
     const movedEnough=Math.hypot(midX-startMidX,midY-startMidY)>6;
     const turnedEnough=Math.abs(wrap(angle-startAngle))>.045;
     const scaledEnough=Math.abs(dist-startPinch)>Math.max(4,startPinch*.05);
     if(movedEnough||turnedEnough||scaledEnough){gesture=true;pinch=dist;lastAngle=angle;lastMidX=midX;lastMidY=midY;}
     moved=pointers.size>1;return;
    }
    const factor=pinch>0&&dist>0?pinch/dist:1;
    if(this.touchOrbit){
     // Im Modellmodus entscheidet die Geste einmalig, ob gezoomt, gekippt
     // oder gedreht wird. Nur die AE-Karte verarbeitet alles gleichzeitig.
     if(twoFinger==='none'){
      gestureMoved.add(e.pointerId);
      const scale=startPinch>0?Math.abs(dist/startPinch-1):0;
      if(gestureMoved.size>=pointers.size){
       const total=Math.hypot(midX-startMidX,midY-startMidY);
       if(scale>.05)twoFinger='pinch';
       else if(Math.abs(wrap(angle-startAngle))>.08)twoFinger='twist';
       else if(total>8)twoFinger='drag';
       gestureMoved.clear();
      }else if(scale>.12)twoFinger='pinch';
     }
     if(twoFinger==='pinch'){if(pinch>0&&dist>0)this.zoom(pinch/dist,midX,midY);}
     else if(twoFinger==='drag'){if(dx||dy)this.orbitModel(dx,dy);}
     else if(twoFinger==='twist'){if(turn)this.orbitModel(turn*120,0);}
    }else if(this.observerCamera){
     if(Math.abs(factor-1)>1e-4)this.zoom(factor,midX,midY);
    }else this.gestureAE(gesturePivot,factor,turn,midX,midY);
    pinch=dist;lastAngle=angle;lastMidX=midX;lastMidY=midY;moved=true;return;}pinch=0;if(down&&this.state.mode==='ae'&&this.observerCamera){const o=this.observerCamera;this.modelObserverView(o.point,o.azimuth-(x-lastX)*.3,o.elevation+(y-lastY)*.2);if(Math.hypot(x-startX,y-startY)>3)moved=true;lastX=x;lastY=y;return;}if(down&&this.state.mode==='ae'&&(e.shiftKey||this.rotationMode)){if(this.observerCamera)this.modelObserverView(this.observerCamera.point,this.observerCamera.azimuth-(x-lastX)*.3,this.observerCamera.elevation+(y-lastY)*.2);else this.rotateAE((x-lastX)*.006);moved=true;lastX=x;lastY=y;return;}if(down&&this.state.mode==='ae'){const a=this.planeAt(lastX,lastY),b=this.planeAt(x,y);if(a&&b){const cam=this.viewer.camera;cam.position.x+=a.x-b.x;cam.position.y+=a.y-b.y;this.limitCamera();this.viewer.scene.requestRender();this.refreshTilesSoon();}if(Math.hypot(x-startX,y-startY)>5)moved=true;lastX=x;lastY=y;}if(pointers.size===0){const now=performance.now();if(now-this.hoverAt>=90){this.hoverAt=now;this.events.hover(this.coordinates(x,y));}}};
  const onUp=(e:PointerEvent)=>{const canceled=e.type==='pointercancel';pointers.delete(e.pointerId);pinch=0;startPinch=0;gesture=false;if(pointers.size<2)gesturePivot=null;twoFinger='none';gestureMoved.clear();if(pointers.size===1){const remaining=[...pointers.values()][0];lastX=remaining.x;lastY=remaining.y;moved=true;}if(this.state.mode==='ae'){down=pointers.size>0;if(!moved&&!canceled&&e.button===0){const r=canvas.getBoundingClientRect();this.pick(e.clientX-r.left,e.clientY-r.top);}this.tiles.update();this.updateScale();}};
  const wheel=(e:WheelEvent)=>{if(this.state.mode!=='ae')return;e.preventDefault();const r=canvas.getBoundingClientRect();this.zoom(Math.exp(Math.max(-350,Math.min(350,e.deltaY))*.0018),e.clientX-r.left,e.clientY-r.top);};
  canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);canvas.addEventListener('wheel',wheel,{passive:false});
  const handler=new C.ScreenSpaceEventHandler(canvas);handler.setInputAction((e:{position:C.Cartesian2})=>{if(this.state.mode!=='ae')this.pick(e.position.x,e.position.y);},C.ScreenSpaceEventType.LEFT_CLICK);
  this.cleanups.push(()=>{canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointermove',onMove);canvas.removeEventListener('pointerup',onUp);canvas.removeEventListener('pointercancel',onUp);canvas.removeEventListener('wheel',wheel);handler.destroy();});
 }
 private pick(x:number,y:number){const screen=new C.Cartesian2(x,y);if(this.aircraftPick){const aircraft=this.viewer.scene.drillPick(screen,16,9,9).find((item:{id?:unknown})=>typeof item.id==='string'&&item.id.startsWith('aircraft:'));if(aircraft){this.aircraftPick(aircraft.id.slice(9));return;}}if(this.satellitePick){const satellite=this.viewer.scene.drillPick(screen,16,9,9).find((item:{id?:unknown})=>typeof item.id==='string'&&item.id.startsWith('satellite:'));if(satellite){this.satellitePick(Number(satellite.id.slice(10)));return;}}if(this.celestialPick){const body=this.viewer.scene.drillPick(screen,16,11,11).find((item:{id?:unknown})=>item.id==='celestial:sun'||item.id==='celestial:moon');if(body){this.celestialPick(body.id.slice(10) as 'sun'|'moon');return;}}if(this.humanPick){const city=this.viewer.scene.drillPick(screen,16,9,9).find((item:{id?:unknown})=>typeof item.id==='string'&&item.id.startsWith('human-city:'));if(city){this.humanPick(Number(city.id.slice(11)));return;}}const picked=this.viewer.scene.pick(screen);if(picked?.id==='model-observer'&&this.observerPick){this.observerPick();return;}const c=this.coordinates(x,y);if(c){this.events.select({id:crypto.randomUUID(),name:'Ausgewählter Ort',...c,description:''});this.lockAt(x,y);}}
 private refreshTilesSoon(){if(this.timer||this.flightFrame||this.zoomFrame)return;this.timer=setTimeout(()=>{this.timer=undefined;if(!this.disposed&&this.state.mode==='ae'&&!this.flightFrame&&!this.zoomFrame){this.tiles.update();this.updateScale();}},60);}
 private limitCamera(){
  if(this.state.mode!=='ae'||this.observerCamera)return;
  const p=this.viewer.camera.position;
  p.z=Math.max(60,Math.min(DISC_RADIUS*4,p.z));
  const w=this.viewer.canvas.clientWidth,h=this.viewer.canvas.clientHeight;
  const center=this.planeAt(w/2,h/2);if(!center)return;
  // Zoomen und Verschieben dürfen die Scheibe an den Rand drücken, aber nicht
  // ganz aus dem Bild schieben: Der Blickpunkt bleibt höchstens knapp hinter
  // dem Scheibenrand, abhängig von der aktuellen Bildgröße.
  const fovy=(this.viewer.camera.frustum as C.PerspectiveFrustum).fovy??Math.PI/3;
  const halfH=p.z*Math.tan(fovy/2),halfW=halfH*w/Math.max(1,h);
  const margin=Math.min(DISC_RADIUS*.5,Math.max(halfW,halfH)*.9);
  const limit=DISC_RADIUS+margin;
  const nx=Math.max(-limit,Math.min(limit,center.x)),ny=Math.max(-limit,Math.min(limit,center.y));
  if(nx!==center.x||ny!==center.y){p.x+=nx-center.x;p.y+=ny-center.y;}
 }
 private cancelZoom(){cancelAnimationFrame(this.flightFrame);this.flightFrame=0;cancelAnimationFrame(this.zoomFrame);this.zoomFrame=0;this.zoomTarget=null;this.tiles?.setInteracting(false);}
 setRotationMode(value:boolean){this.rotationMode=value;this.cancelZoom();this.viewer.canvas.style.cursor=value?'grab':'';this.viewer.scene.requestRender();}
 /** Modell-Touchmodus: Ein Finger verschiebt die Karte, zwei Finger drehen/neigen. */
 setTouchOrbit(value:boolean){this.touchOrbit=value;this.cancelZoom();if(value&&this.state.mode==='ae')this.viewer.canvas.style.cursor='grab';this.viewer.scene.requestRender();}
 orbitModel(dx:number,dy:number){
  if(this.state.mode!=='ae'||this.observerCamera||!Number.isFinite(dx)||!Number.isFinite(dy))return;
  // Zwei-Finger-Drehen/Neigen im Modellmodus: horizontal dreht, vertikal kippt.
  // Etwas ruhiger als die Mausbedienung, damit Länder präzise erreichbar bleiben.
  const tilt=Math.max(0,Math.min(60,this.modelTilt-dy*.22));
  const bearing=this.modelBearing+dx*.28;
  this.setModelCamera(tilt,bearing);
 }
 /** Rotate camera position, direction and up around a world-plane pivot. */
 private rotateCameraAbout(pivot:C.Cartesian3,angle:number){
  if(!Number.isFinite(angle)||!angle)return;
  const c=Math.cos(angle),s=Math.sin(angle),cam=this.viewer.camera,dx=cam.position.x-pivot.x,dy=cam.position.y-pivot.y;
  cam.position.x=pivot.x+dx*c-dy*s;cam.position.y=pivot.y+dx*s+dy*c;
  const dir=cam.direction,up=cam.up,right=cam.right;
  cam.direction=new C.Cartesian3(dir.x*c-dir.y*s,dir.x*s+dir.y*c,dir.z);
  cam.up=new C.Cartesian3(up.x*c-up.y*s,up.x*s+up.y*c,up.z);
  // Right must be rotated as well: Cesium only re-orthonormalizes the axes
  // when their determinant drifts noticeably, so leaving it stale would skew
  // the view ray basis during slow continuous rotations.
  cam.right=new C.Cartesian3(right.x*c-right.y*s,right.x*s+right.y*c,right.z);
  let bearing=this.aeBearing+angle;bearing=Math.atan2(Math.sin(bearing),Math.cos(bearing));
  this.aeBearing=Math.abs(bearing)<1e-5?0:bearing;
 }
 /** One frame of a two-finger AE gesture. Zoom, rotation and translation are
  * applied together around the world point grabbed when the second finger
  * landed, so the point under the fingers stays put instead of jumping when
  * the gesture changes between pinch, twist and drag. */
 private gestureAE(pivot:C.Cartesian3|null,factor:number,turn:number,toX:number,toY:number){
  if(this.state.mode!=='ae'||this.observerCamera||!pivot)return;
  const cam=this.viewer.camera;
  const nextZ=Math.max(60,Math.min(DISC_RADIUS*4,cam.position.z*Math.max(.5,Math.min(2,factor||1))));
  if(Math.abs(nextZ-cam.position.z)>1e-6)cam.position.z=nextZ;
  if(turn)this.rotateCameraAbout(pivot,turn);
  const current=this.planeAt(toX,toY);
  if(current){cam.position.x+=pivot.x-current.x;cam.position.y+=pivot.y-current.y;}
  this.limitCamera();this.viewer.scene.requestRender();this.refreshTilesSoon();
 }
 rotateAE(angle:number,x=this.viewer.canvas.clientWidth/2,y=this.viewer.canvas.clientHeight/2){if(!Number.isFinite(angle)||this.state.mode!=='ae'||this.observerCamera)return;const pivot=this.planeAt(x,y);if(!pivot)return;this.rotateCameraAbout(pivot,angle);this.limitCamera();this.viewer.scene.requestRender();this.refreshTilesSoon();}
 zoom(factor:number,x=this.viewer.canvas.clientWidth/2,y=this.viewer.canvas.clientHeight/2){
  if(!Number.isFinite(factor)||factor<=0)return;
  if(this.state.mode==='ae'&&this.observerCamera){const f=this.viewer.camera.frustum;if('fov' in f)f.fov=Math.max(.12,Math.min(1.8,(f.fov??Math.PI/3)*factor));this.viewer.scene.requestRender();return;}
  if(this.state.mode!=='ae'){if(factor<1)this.viewer.camera.zoomIn(this.viewer.camera.positionCartographic.height*.35);else this.viewer.camera.zoomOut(this.viewer.camera.positionCartographic.height*.5);this.viewer.scene.requestRender();return;}
  cancelAnimationFrame(this.flightFrame);this.flightFrame=0;this.viewer.camera.cancelFlight();
  const target=Math.max(60,Math.min(DISC_RADIUS*4,(this.zoomTarget??this.viewer.camera.position.z)*factor));
  this.zoomTarget=target;this.zoomX=x;this.zoomY=y;
  this.tiles.setInteracting(true);
  if(this.zoomFrame)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous=performance.now();
  const step=(now:number)=>{
   if(this.disposed||this.state.mode!=='ae')return;
   const dt=Math.min(150,Math.max(1,now-previous));previous=now;
   const from=this.viewer.camera.position.z,to=this.zoomTarget??from;
   const anchor=this.planeAt(this.zoomX,this.zoomY);
   const anchored=!!anchor&&Math.hypot(anchor.x,anchor.y)<=DISC_RADIUS;
   // A single time-based log-space response; wheel events never restart easing.
   const remaining=Math.log(to/from),done=reduced||Math.abs(remaining)<.0005;
   this.viewer.camera.position.z=done?to:from*Math.exp(remaining*(1-Math.exp(-dt/65)));
   const after=this.planeAt(this.zoomX,this.zoomY);
   if(anchor&&after){this.viewer.camera.position.x+=anchor.x-after.x;this.viewer.camera.position.y+=anchor.y-after.y;}
   // Liegt der Zoompunkt auf der Scheibe, bleibt sie unter dem Finger sichtbar.
   // Nur bei Zoom ins Leere wird die Scheibe zusätzlich im Bild gehalten.
   if(!anchored)this.limitCamera();this.viewer.scene.requestRender();
   if(!done)this.zoomFrame=requestAnimationFrame(step);else{this.zoomFrame=0;this.zoomTarget=null;this.tiles.setInteracting(false);this.tiles.update();this.updateScale();}
  };
  this.zoomFrame=requestAnimationFrame(step);
 }
 /** AE coordinates are planar, not ECEF: Cesium's globe flight path must not be used. */
 private flyPlane(destination:C.Cartesian3,duration:number,done?:()=>void){
  this.cancelZoom();this.viewer.camera.cancelFlight();
  const from=C.Cartesian3.clone(this.viewer.camera.position),started=performance.now();
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)duration=0;
  const step=(now:number)=>{
   if(this.disposed||this.state.mode!=='ae')return;
   const t=duration?Math.min(1,(now-started)/duration):1,k=t*t*(3-2*t);
   C.Cartesian3.lerp(from,destination,k,this.viewer.camera.position);
   this.viewer.scene.requestRender();this.refreshTilesSoon();
   if(t<1)this.flightFrame=requestAnimationFrame(step);else{this.flightFrame=0;this.tiles.update();this.updateScale();done?.();}
  };this.flightFrame=requestAnimationFrame(step);
 }
 flyTo(place:Place){this.cancelZoom();if(this.state.mode==='ae'){const p=ae.forward(place.lon,place.lat),z=Math.max(80000,Math.min(800000,this.viewer.camera.position.z*.4)),d=this.viewer.camera.direction;this.flyPlane(new C.Cartesian3(p.x+d.x*z/d.z,p.y+d.y*z/d.z,z),900,()=>this.lockTarget(place));}else this.viewer.camera.flyTo({destination:C.Cartesian3.fromDegrees(place.lon,place.lat,1800000),duration:1.35,complete:()=>this.lockTarget(place)});}
 /** True while the AE camera looks straight down (rotation is allowed). */
 private aeTopDown(){return this.state.mode==='ae'&&!this.observerCamera&&this.modelTilt===0&&this.modelBearing===0&&this.viewer.camera.direction.z<-.999;}
 /** Affine screen→plane mapping. A top-down perspective camera has constant
  * depth over the z=0 plane, so three corner picks describe every pixel even
  * when the map is rotated. */
 private aeBasis(){
  const cam=this.viewer.camera,w=this.viewer.canvas.clientWidth,h=this.viewer.canvas.clientHeight;
  if(!w||!h)return null;
  const key=`${cam.position.x},${cam.position.y},${cam.position.z},${cam.up.x},${cam.up.y},${w},${h}`;
  if(this.aeBasisCache?.key===key)return this.aeBasisCache;
  const o=this.planeAt(0,0),ex=this.planeAt(w,0),ey=this.planeAt(0,h);
  if(!o||!ex||!ey)return null;
  const ax=(ex.x-o.x)/w,ay=(ex.y-o.y)/w,bx=(ey.x-o.x)/h,by=(ey.y-o.y)/h,det=ax*by-ay*bx;
  if(!Number.isFinite(det)||Math.abs(det)<1e-9)return null;
  this.aeBasisCache={key,x0:o.x,y0:o.y,ax,ay,bx,by,ixx:by/det,ixy:-bx/det,iyx:-ay/det,iyy:ax/det};
  return this.aeBasisCache;
 }
 /** Snapshot of the real AE camera/plane intersection, in CSS-pixel coordinates.
  * The weather canvas is an overlay, not another camera or projection. */
 weatherViewport(){
  const width=this.viewer.canvas.clientWidth,height=this.viewer.canvas.clientHeight;
  if(this.state.mode!=='ae'||this.modelTilt!==0||this.modelBearing!==0||this.aeBearing!==0){
   if(!width||!height)return null;
   const span=Math.round(Math.max(100,Math.abs(this.viewer.camera.positionCartographic.height))*200)/100;
   return{width,height,left:-span/2,right:span/2,top:span*height/width/2,bottom:-span*height/width/2,mode:this.state.mode==='ae'?'perspective-ae' as const:this.state.mode,key:Array.from(this.viewer.camera.viewMatrix).join(',')};
  }
  const a=this.planeAt(0,0),b=this.planeAt(width,height);
  if(!a||!b||!width||!height)return null;
  return{width,height,left:a.x,top:a.y,right:b.x,bottom:b.y,mode:'ae' as const,key:''};
 }
 /** Weather uses the same Cesium camera in native modes, never AE coordinates. */
 weatherGeographic(x:number,y:number):LonLat|null{
  if(this.state.mode==='ae'){
   if(this.aeTopDown()){
    const b=this.aeBasis();if(!b)return null;
    const px=b.x0+b.ax*x+b.bx*y,py=b.y0+b.ay*x+b.by*y,rho=Math.hypot(px,py);
    if(rho>DISC_RADIUS)return null;
    if(rho<1e-6)return{lon:0,lat:90};
    return{lon:Math.atan2(px,-py)/DEG,lat:90-rho/EARTH_RADIUS/DEG};
   }
   return this.coordinates(x,y);
  }
  const hit=this.viewer.camera.pickEllipsoid(new C.Cartesian2(x,y),C.Ellipsoid.WGS84);
  if(!hit)return null;
  const p=C.Cartographic.fromCartesian(hit);
  return Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=Math.PI/2?{lon:p.longitude/DEG,lat:p.latitude/DEG}:null;
 }
 weatherScreen(p:LonLat):{x:number;y:number}|null{
  if(this.state.mode==='ae'&&this.aeTopDown()){
   const b=this.aeBasis();if(!b)return null;
   const w=ae.forward(p.lon,p.lat),dx=w.x-b.x0,dy=w.y-b.y0;
   return{x:b.ixx*dx+b.ixy*dy,y:b.iyx*dx+b.iyy*dy};
  }
  const world=this.position(p.lon,p.lat,0),scene=this.viewer.scene;
  if(this.state.mode==='globe'){this.weatherOccluder.cameraPosition=this.viewer.camera.positionWC;if(!this.weatherOccluder.isPointVisible(world))return null;}
  const screen=C.SceneTransforms.worldToWindowCoordinates(scene,world);
  return screen&&Number.isFinite(screen.x)&&Number.isFinite(screen.y)?{x:screen.x,y:screen.y}:null;
 }
 diagnostics(x?:number,y?:number){const w=this.viewer.canvas.clientWidth,h=this.viewer.canvas.clientHeight,px=typeof x==='number'&&Number.isFinite(x)?Math.max(0,Math.min(w,x)):w/2,py=typeof y==='number'&&Number.isFinite(y)?Math.max(0,Math.min(h,y)):h/2,center=this.state.mode==='ae'?this.planeAt(w/2,h/2):null,probe=this.state.mode==='ae'?this.planeAt(px,py):null;return{observer:this.modelObserverCamera,touchOrbit:this.touchOrbit,radius:DISC_RADIUS,modelCenter:center?{x:center.x,y:center.y}:null,probe:probe?{x:probe.x,y:probe.y}:null,disc:this.discScreenBounds(),camera:{...this.viewer.camera.position},direction:{...this.viewer.camera.direction},up:{...this.viewer.camera.up},chrome:this.chromeInfo(),tiles:this.tiles.diagnostics(),flying:!!this.flightFrame};}
 private discScreenBounds(){const scene=this.viewer.scene,points=32;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,seen=false;const add=(p:C.Cartesian3)=>{const s=C.SceneTransforms.worldToWindowCoordinates(scene,p);if(!s)return;seen=true;minX=Math.min(minX,s.x);minY=Math.min(minY,s.y);maxX=Math.max(maxX,s.x);maxY=Math.max(maxY,s.y);};add(C.Cartesian3.ZERO);for(let i=0;i<points;i++){const a=i/points*Math.PI*2;add(new C.Cartesian3(Math.cos(a)*DISC_RADIUS,Math.sin(a)*DISC_RADIUS,0));}return seen?{minX,minY,maxX,maxY}:null;}
 /** Draw the projected instrument ring and soft rim light. Called only when
  * Cesium actually renders (requestRenderMode), plus during a target lock. */
 private paintChrome(){
  if(this.disposed)return;
  const canvas=this.chrome;if(!canvas)return;
  const w=this.viewer.canvas.clientWidth,h=this.viewer.canvas.clientHeight;
  if(!w||!h)return;
  const dpr=Math.min(window.devicePixelRatio||1,1.5),pw=Math.round(w*dpr),ph=Math.round(h*dpr);
  if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.lineCap='round';
  if(this.state.mode==='ae')this.paintAERing(ctx,w,h);
  else if(this.state.mode==='globe')this.paintGlobeHalo(ctx,w,h);
  this.paintLock(ctx);
 }
 /** A longitude bezel around the AE disc: 5° ticks and labels every 30°.
  * North is the disc centre on this projection, so the labels name
  * meridians (0°, 30° O … 30° W) and a small N marks the pole. */
 private paintAERing(ctx:CanvasRenderingContext2D,w:number,h:number){
  if(!this.aeTopDown()||this.touchOrbit)return;
  const scene=this.viewer.scene,center=C.SceneTransforms.worldToWindowCoordinates(scene,C.Cartesian3.ZERO),rim=C.SceneTransforms.worldToWindowCoordinates(scene,new C.Cartesian3(DISC_RADIUS,0,0));
  if(!center||!rim)return;
  const radius=Math.hypot(rim.x-center.x,rim.y-center.y);
  if(!Number.isFinite(radius)||radius<50)return;
  if(center.x<-w*.25||center.x>w*1.25||center.y<-h*.25||center.y>h*1.25)return;
  const maxR=Math.min(w,h)*.8;
  const alpha=Math.max(0,Math.min(1,(radius-50)/36,Math.max(0,(maxR-radius)/(maxR*.16))));
  if(alpha<=.01)return;
  const cx=center.x,cy=center.y,glowOuter=radius+Math.max(18,radius*.07);
  ctx.save();ctx.globalAlpha=alpha;
  const glow=ctx.createRadialGradient(cx,cy,radius*.992,cx,cy,glowOuter);
  glow.addColorStop(0,'rgba(150,230,245,0)');
  glow.addColorStop(.28,'rgba(125,215,240,.26)');
  glow.addColorStop(.64,'rgba(65,155,230,.13)');
  glow.addColorStop(1,'rgba(45,110,205,0)');
  ctx.fillStyle=glow;ctx.beginPath();ctx.arc(cx,cy,glowOuter,0,Math.PI*2);ctx.fill();
  const ring=radius+Math.max(9,radius*.022);
  ctx.strokeStyle='rgba(160,232,236,.30)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,ring,0,Math.PI*2);ctx.stroke();
  // Longitude 0 sits at the bottom of the unrotated disc; the whole ring
  // follows aeBearing so it stays attached while the map turns.
  const base=Math.PI/2+this.aeBearing;
  for(let lon=-180;lon<180;lon+=5){
   const a=base-lon*Math.PI/180,major=((lon%30)+30)%30===0,len=major?Math.max(6,radius*.016):Math.max(2.5,radius*.008);
   ctx.strokeStyle=major?'rgba(190,240,244,.55)':'rgba(150,220,228,.28)';ctx.lineWidth=major?1:.75;
   ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*(ring+1),cy+Math.sin(a)*(ring+1));ctx.lineTo(cx+Math.cos(a)*(ring+1+len),cy+Math.sin(a)*(ring+1+len));ctx.stroke();
  }
  const labelR=ring+Math.max(14,radius*.03),step=radius<150?60:30,size=Math.max(8,Math.min(10,radius*.028));
  ctx.font=`500 ${size}px Inter,system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  for(let lon=-180;lon<180;lon+=step){
   const a=base-lon*Math.PI/180,x=cx+Math.cos(a)*labelR,y=cy+Math.sin(a)*labelR;
   const text=lon===0?'0°':lon===180||lon===-180?'180°':lon>0?`${lon}° O`:`${-lon}° W`,half=ctx.measureText(text).width/2;
   if(x-half<6||x+half>w-6||y<size||y>h-size)continue;
   ctx.fillStyle=lon===0?'rgba(220,250,252,.80)':'rgba(175,225,230,.46)';
   ctx.fillText(text,x,y);
  }
  // The pole itself: a small crosshair and an N, because north is here.
  const pole=Math.max(2.6,Math.min(5,radius*.011)),arm=pole+Math.max(4,radius*.009);
  ctx.strokeStyle='rgba(190,240,244,.52)';ctx.lineWidth=1;
  ctx.beginPath();ctx.arc(cx,cy,pole,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(cx-arm,cy);ctx.lineTo(cx-pole-1,cy);ctx.moveTo(cx+pole+1,cy);ctx.lineTo(cx+arm,cy);ctx.moveTo(cx,cy-arm);ctx.lineTo(cx,cy-pole-1);ctx.moveTo(cx,cy+pole+1);ctx.lineTo(cx,cy+arm);ctx.stroke();
  const nSize=Math.max(9,Math.min(12,radius*.03));
  ctx.font=`600 ${nSize}px Inter,system-ui,sans-serif`;ctx.fillStyle='rgba(220,250,252,.80)';ctx.fillText('N',cx,cy-arm-nSize*.7);
  ctx.restore();
 }
 /** Soft atmospheric bloom around the globe. The Cesium canvas is transparent,
  * so a projected radial gradient is enough — no post-processing stage. */
 private paintGlobeHalo(ctx:CanvasRenderingContext2D,w:number,h:number){
  const scene=this.viewer.scene,center=C.SceneTransforms.worldToWindowCoordinates(scene,C.Cartesian3.ZERO);
  if(!center)return;
  const cam=this.viewer.camera,d=C.Cartesian3.magnitude(cam.positionWC),R=C.Ellipsoid.WGS84.maximumRadius;
  if(!(d>R*1.01))return;
  const fovy=(cam.frustum as C.PerspectiveFrustum).fovy??Math.PI/3;
  const radius=Math.tan(Math.asin(Math.min(1,R/d)))/Math.tan(fovy/2)*(h/2);
  if(!Number.isFinite(radius)||radius<12)return;
  if(center.x<-w*.6||center.x>w*1.6||center.y<-h*.6||center.y>h*1.6)return;
  const outer=radius+Math.max(22,radius*.1),glow=ctx.createRadialGradient(center.x,center.y,radius*.985,center.x,center.y,outer);
  glow.addColorStop(0,'rgba(125,215,255,.20)');
  glow.addColorStop(.22,'rgba(100,185,245,.15)');
  glow.addColorStop(.62,'rgba(55,125,225,.07)');
  glow.addColorStop(1,'rgba(35,80,190,0)');
  ctx.fillStyle=glow;ctx.beginPath();ctx.arc(center.x,center.y,outer,0,Math.PI*2);ctx.fill();
 }
 /** A short target lock after a click or arrival: converging ring, four
  * brackets and a centre dot. Purely transient, never blocks input. */
 private paintLock(ctx:CanvasRenderingContext2D){
  const lock=this.lock;if(!lock)return;
  const t=Math.min(1,(performance.now()-lock.start)/820);
  if(t>=1){this.lock=null;cancelAnimationFrame(this.lockFrame);this.lockFrame=0;return;}
  const ease=1-Math.pow(1-t,3),fade=t>.72?1-(t-.72)/.28:1;
  ctx.save();ctx.translate(lock.x,lock.y);ctx.strokeStyle='rgba(160,235,240,.92)';ctx.lineWidth=1.1;
  ctx.globalAlpha=fade;ctx.beginPath();ctx.arc(0,0,32-15*ease,0,Math.PI*2);ctx.stroke();
  ctx.globalAlpha=Math.max(0,fade*(1-ease)*.65);ctx.beginPath();ctx.arc(0,0,10+31*ease,0,Math.PI*2);ctx.stroke();
  ctx.globalAlpha=fade;const b=25-4*ease,len=7;
  for(const [sx,sy] of [[1,1],[1,-1],[-1,1],[-1,-1]]){ctx.beginPath();ctx.moveTo(sx*b,sy*(b-len));ctx.lineTo(sx*b,sy*b);ctx.lineTo(sx*(b-len),sy*b);ctx.stroke();}
  ctx.fillStyle='rgba(220,252,255,.95)';ctx.beginPath();ctx.arc(0,0,1.5,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 private lockAt(x:number,y:number){
  if(this.disposed||!Number.isFinite(x)||!Number.isFinite(y))return;
  cancelAnimationFrame(this.lockFrame);
  this.lock={x,y,start:performance.now()};
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){this.lock=null;return;}
  this.paintChrome();
  const step=()=>{
   this.lockFrame=0;if(!this.lock||this.disposed){this.lock=null;return;}
   this.paintChrome();
   if(performance.now()-this.lock.start<820)this.lockFrame=requestAnimationFrame(step);
   else{this.lock=null;this.paintChrome();}
  };
  this.lockFrame=requestAnimationFrame(step);
 }
 private lockTarget(place:Place){const point=this.weatherScreen(place);if(point)this.lockAt(point.x,point.y);}
 /** Projection facts for the dev diagnostics; no effect on rendering. */
 private chromeInfo(){
  const w=this.viewer.canvas.clientWidth,h=this.viewer.canvas.clientHeight;
  const info={mode:this.state.mode,visible:false,radius:0,ring:0,bearing:this.aeBearing,lock:!!this.lock};
  if(!w||!h)return info;
  if(this.state.mode==='ae'&&this.aeTopDown()&&!this.touchOrbit){
   const scene=this.viewer.scene,center=C.SceneTransforms.worldToWindowCoordinates(scene,C.Cartesian3.ZERO),rim=C.SceneTransforms.worldToWindowCoordinates(scene,new C.Cartesian3(DISC_RADIUS,0,0));
   if(!center||!rim)return info;
   const radius=Math.hypot(rim.x-center.x,rim.y-center.y),maxR=Math.min(w,h)*.8;
   return{...info,radius,ring:radius+Math.max(9,radius*.022),visible:radius>50&&radius<maxR};
  }
  if(this.state.mode==='globe'){
   const cam=this.viewer.camera,d=C.Cartesian3.magnitude(cam.positionWC),R=C.Ellipsoid.WGS84.maximumRadius;
   if(!(d>R*1.01))return info;
   const fovy=(cam.frustum as C.PerspectiveFrustum).fovy??Math.PI/3;
   const radius=Math.tan(Math.asin(Math.min(1,R/d)))/Math.tan(fovy/2)*(h/2);
   return{...info,radius,visible:radius>12};
  }
  return info;
 }
 home(animated=true){this.leaveObserverCamera();if(this.state.mode==='ae'&&(this.modelTilt||this.modelBearing)){this.setModelCamera(0,0);}this.aeBearing=0;this.aeBasisCache=null;this.cancelZoom();if(this.state.mode==='ae'){const width=this.viewer.canvas.clientWidth,height=this.viewer.canvas.clientHeight;const aspect=width/Math.max(1,height);const fovy=((this.viewer.camera.frustum as C.PerspectiveFrustum).fovy??Math.PI/3);const z=DISC_RADIUS*1.12/(Math.tan(fovy/2)*Math.min(1,aspect));const options={destination:new C.Cartesian3(0,0,z),orientation:{direction:new C.Cartesian3(0,0,-1),up:new C.Cartesian3(0,1,0)}};if(animated)this.flyPlane(options.destination,850);else this.viewer.camera.setView(options);this.tiles?.update();}else if(this.state.mode==='globe')this.viewer.camera.flyTo({destination:C.Cartesian3.fromDegrees(10,35,25000000),duration:animated?1.2:0});else this.viewer.camera.setView({destination:C.Cartesian3.fromDegrees(0,25,25000000),orientation:{heading:0,pitch:-Math.PI/3,roll:0}});this.updateScale();}
 private updateScale(){const w=this.viewer.canvas.clientWidth,h=this.viewer.canvas.clientHeight;const a=this.coordinates(w/2,h/2),b=this.coordinates(w/2+100,h/2);if(a&&b){if(this.state.mode==='ae'){const pa=ae.forward(a.lon,a.lat),pb=ae.forward(b.lon,b.lat);this.events.scale(C.Cartesian3.distance(pa,pb)/1000);}else{const g=new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(a.lon,a.lat),C.Cartographic.fromDegrees(b.lon,b.lat));this.events.scale(g.surfaceDistance/1000);}}}
 resize(){this.viewer.resize();if(this.state.mode==='ae')this.tiles.update();this.updateScale();this.viewer.scene.requestRender();this.paintChrome();}
 destroy(){this.disposed=true;this.cancelZoom();cancelAnimationFrame(this.lockFrame);this.lockFrame=0;this.lock=null;clearTimeout(this.timer);this.cleanups.forEach(fn=>fn());this.tiles.destroy();this.viewer.destroy();}
}
