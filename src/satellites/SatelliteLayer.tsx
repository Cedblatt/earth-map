import {useEffect,useRef} from 'react';
import * as C from 'cesium';
import type {EarthEngine} from '../engine/EarthEngine';
import {splitPath,type Position,type Snapshot,type CatalogEntry} from './orbits';
import type {ViewMode} from '../types';
interface Props{engine:EarthEngine|null;enabled:boolean;mode:ViewMode;snapshot:Snapshot|null;selectedId:number|null;catalog:CatalogEntry[];orbit:boolean;ground:boolean;labels:boolean;onSelect:(id:number)=>void}
class SatelliteRenderer{
 private points:C.PointPrimitiveCollection;private labels:C.LabelCollection;private lines:C.PolylineCollection;
 private markers=new Map<number,C.PointPrimitive>();private label:C.Label;private lineKey='';
 constructor(private engine:EarthEngine){const scene=engine.viewer.scene;this.points=scene.primitives.add(new C.PointPrimitiveCollection());this.labels=scene.primitives.add(new C.LabelCollection({scene}));this.lines=scene.primitives.add(new C.PolylineCollection());this.label=this.labels.add({position:engine.satellitePosition(0,0,400000),text:'',show:false,font:'12px system-ui',fillColor:C.Color.WHITE,outlineColor:C.Color.BLACK,outlineWidth:2,style:C.LabelStyle.FILL_AND_OUTLINE,pixelOffset:new C.Cartesian2(12,-12)});}
 update(props:Props){const {snapshot,selectedId,mode}=props;if(!snapshot)return;
 const ids=new Set(snapshot.positions.map(p=>p.id));if(snapshot.selected)ids.add(snapshot.selected.id);
 for(const [id,marker]of this.markers)if(!ids.has(id)){this.points.remove(marker);this.markers.delete(id);}
 const all=snapshot.selected&&!snapshot.positions.some(p=>p.id===snapshot.selected!.id)?[...snapshot.positions,snapshot.selected]:snapshot.positions;
 for(const p of all){let marker=this.markers.get(p.id);if(!marker){marker=this.points.add({id:'satellite:'+p.id,pixelSize:5,color:C.Color.fromCssColorString('#80d4ee'),outlineWidth:1,outlineColor:C.Color.fromCssColorString('#0c1825')});this.markers.set(p.id,marker);}marker.position=this.engine.satellitePosition(p.lon,p.lat,p.altitude);marker.pixelSize=p.id===selectedId?11:5;marker.color=C.Color.fromCssColorString(p.id===selectedId?'#ffe1a1':'#80d4ee');}
 const selected=snapshot.selected;this.label.show=!!selected;
 if(selected){this.label.position=this.engine.satellitePosition(selected.lon,selected.lat,selected.altitude);this.label.text=props.catalog.find(e=>Number(e.elements.NORAD_CAT_ID)===selected.id)?.elements.OBJECT_NAME??String(selected.id);this.label.id='satellite:'+selected.id;}
 // Optional labels are bounded separately from the marker count.
 while(this.labels.length>1)this.labels.remove(this.labels.get(this.labels.length-1));
 if(props.labels)for(const p of all.slice(0,35)){if(p.id===selectedId)continue;this.labels.add({position:this.engine.satellitePosition(p.lon,p.lat,p.altitude),text:props.catalog.find(e=>Number(e.elements.NORAD_CAT_ID)===p.id)?.elements.OBJECT_NAME??String(p.id),font:'10px system-ui',fillColor:C.Color.fromCssColorString('#b0d5df'),pixelOffset:new C.Cartesian2(7,0),id:'satellite:'+p.id});}
 const key=[mode,props.orbit,props.ground,selectedId,snapshot.paths?.orbit[0]?.time,snapshot.paths?.future.at(-1)?.time].join(':');
 if(key!==this.lineKey){this.lines.removeAll();this.lineKey=key;const paths=snapshot.paths;if(paths){if(props.orbit)this.draw(paths.orbit,'#f4d28a',2,false,mode);if(props.ground){this.draw(paths.past,'#7c9aa8',1.5,true,mode);this.draw(paths.future,'#65dfcb',2,true,mode);}}}
 this.engine.viewer.scene.requestRender();
 }
 private draw(path:Position[],color:string,width:number,ground:boolean,mode:ViewMode){for(const segment of splitPath(path,mode)){this.lines.add({positions:segment.map(p=>this.engine.satellitePosition(p.lon,p.lat,p.altitude,ground)),width,material:C.Material.fromType('Color',{color:C.Color.fromCssColorString(color).withAlpha(.85)})});}}
 diagnostics(){const point=[...this.markers.entries()].map(([id,p])=>{const screen=C.SceneTransforms.worldToWindowCoordinates(this.engine.viewer.scene,p.position);return{id,position:{x:p.position.x,y:p.position.y,z:p.position.z},screen:screen?{x:screen.x,y:screen.y}:null};});return{mode:this.engine.viewMode,count:this.points.length,lines:this.lines.length,markers:point};}
 destroy(){if(this.engine.viewer.isDestroyed())return;const scene=this.engine.viewer.scene;scene.primitives.remove(this.points);scene.primitives.remove(this.labels);scene.primitives.remove(this.lines);scene.requestRender();}
}
export function SatelliteLayer(props:Props){const renderer=useRef<SatelliteRenderer|null>(null),host=useRef<HTMLDivElement>(null),latest=useRef(props);latest.current=props;
 useEffect(()=>{if(!props.enabled||!props.engine)return;const engine=props.engine,value=new SatelliteRenderer(engine);renderer.current=value;engine.satellitePick=id=>latest.current.onSelect(id);
 if(import.meta.env.DEV&&host.current)Object.defineProperty(host.current,'__satelliteDiagnostics',{configurable:true,value:()=>({...value.diagnostics(),snapshot:latest.current.snapshot})});
 return()=>{engine.satellitePick=null;renderer.current=null;value.destroy();if(host.current)delete(host.current as unknown as Record<string,unknown>).__satelliteDiagnostics;};},[props.engine,props.enabled]);
 useEffect(()=>{renderer.current?.update(props);},[props.snapshot,props.mode,props.orbit,props.ground,props.labels,props.selectedId,props.catalog,props.enabled]);
 return <div className="satellite-layer" data-testid="satellite-layer" ref={host}/>;
}
