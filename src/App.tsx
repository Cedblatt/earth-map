import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {CloudSun,Earth,House,Layers,LoaderCircle,MapPin,Minus,Navigation,Plus,RotateCw,Satellite,Search,X} from 'lucide-react';
import type {Layers as LayerState,MapState,Place,ViewMode} from './types';
import {INITIAL_LAYERS} from './types';
import MapCanvas from './components/MapCanvas';
import type {EarthEngine} from './engine/EarthEngine';
import type {LonLat} from './geo/AzimuthalEquidistant';
import {validLonLat} from './geo/AzimuthalEquidistant';
import {useSolar} from './solar/useSolar';
import {SolarLayer} from './solar/SolarLayer';
import {SolarGeometry} from './solar/SolarGeometry';
import {CelestialLayer} from './solar/CelestialLayer';
import {sunPoint,moonPoint} from './solar/celestial';
import {NativeModelLayer} from './solar/NativeModelLayer';
import {ModelPanel} from './solar/ModelPanel';
import {MODEL_DEFAULTS,type NativeModelOptions} from './solar/modelMath';
import {useWeather} from './weather/useWeather';
import {WeatherCanvas} from './weather/WeatherCanvas';
import {WeatherPanel,WeatherLegend,weatherTime} from './weather/WeatherPanel';
import {useSatellites} from './satellites/useSatellites';
import {SatelliteLayer} from './satellites/SatelliteLayer';
import {SatellitePanel} from './satellites/SatellitePanel';
import {SatelliteTrailLayer} from './satellites/SatelliteTrailLayer';
import {useHuman} from './human/useHuman';
import type {City} from './human/data';
import {HumanLayer,HumanCities} from './human/HumanLayer';
import {HumanInspection,HumanCityInfo} from './human/HumanControls';
import {useOcean} from './ocean/useOcean';
import {OceanCanvas} from './ocean/OceanCanvas';
import {OceanInspection,OceanLegends} from './ocean/OceanControls';
import {useAirTraffic} from './airtraffic/useAirTraffic';
import {AirTrafficLayer} from './airtraffic/AirTrafficLayer';
import {LayersPanel,type LayersPage} from './components/LayersPanel';
import {hasApiBase,isNativeApp} from './network/api';
import './styles.css';

type Panel='layers'|'weather'|'satellites'|'model'|null;
const VIEW_MODES:{id:ViewMode;label:string}[]=[{id:'ae',label:'AE-Karte'},{id:'globe',label:'3D-Globus'},{id:'columbus',label:'Columbus'}];
const formatCoords=(p:LonLat)=>`${p.lat.toFixed(5)}°, ${p.lon.toFixed(5)}°`;

let gazetteerCache:Promise<Place[]>|null=null;
function loadGazetteer(){
 return gazetteerCache??=(async()=>{
  const [cities,countries]=await Promise.all(['cities','countries'].map(async name=>{
   const response=await fetch(`/data/${name}.geojson`);
   if(!response.ok)throw Error('Ortsdaten nicht verfügbar');
   return response.json();
  }));
  const places:Place[]=[];
  for(const feature of cities.features){
   const props=feature.properties??{},coords=feature.geometry?.coordinates;
   if(coords)places.push({id:`city-${props.NE_ID??props.ne_id??places.length}`,name:String(props.NAME_DE??props.NAME??props.name),lon:coords[0],lat:coords[1],description:String(props.ADM0NAME??props.adm0name??'Ort')});
  }
  for(const feature of countries.features){
   const props=feature.properties??{},lon=Number(props.LABEL_X),lat=Number(props.LABEL_Y);
   if(validLonLat(lon,lat))places.push({id:`country-${props.ADM0_A3}`,name:String(props.NAME_DE??props.NAME),lon,lat,description:'Land · Natural Earth'});
  }
  return places;
 })().catch(error=>{gazetteerCache=null;throw error;});
}

let lastOnlineSearch=0;
async function searchPlaces(text:string,signal?:AbortSignal):Promise<Place[]>{
 const query=text.trim();
 if(query.length<2)return [];
 const direct=query.match(/^(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)$/);
 if(direct){
  const lat=Number(direct[1]),lon=Number(direct[2]);
  if(!validLonLat(lon,lat))throw Error('Koordinaten außerhalb des gültigen Bereichs.');
  return [{id:`coord-${query}`,name:'Koordinate',lat,lon,description:'Direkte Koordinateneingabe'}];
 }
 const local=(await loadGazetteer().catch(()=>[])).filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0,8);
 if(signal?.aborted)throw new DOMException('Abgebrochen','AbortError');
 try{
  const wait=Math.max(0,1000-(Date.now()-lastOnlineSearch));
  if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
  if(signal?.aborted)throw new DOMException('Abgebrochen','AbortError');
  lastOnlineSearch=Date.now();
  const response=await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=de&q=${encodeURIComponent(query)}`,{
   signal:signal?AbortSignal.any([signal,AbortSignal.timeout(7000)]):AbortSignal.timeout(7000),
   headers:{Accept:'application/json'},
  });
  if(!response.ok)throw Error('Online-Suche nicht verfügbar');
  const online=((await response.json()) as {place_id:number;name?:string;display_name:string;lon:string;lat:string}[]).map(r=>({
   id:`osm-${r.place_id}`,name:r.name??r.display_name.split(',')[0],lon:Number(r.lon),lat:Number(r.lat),description:r.display_name,
  })).filter(p=>validLonLat(p.lon,p.lat));
  return [...online,...local.filter(p=>!online.some(o=>Math.abs(o.lon-p.lon)<0.1&&Math.abs(o.lat-p.lat)<0.1))].slice(0,10);
 }catch(error){
  if(signal?.aborted)throw error;
  if(local.length)return local;
  throw Error('Keine lokalen Treffer. Online-Suche momentan nicht erreichbar.');
 }
}

export default function App(){
 const engineRef=useRef<EarthEngine|null>(null);
 const searchAbort=useRef<AbortController|null>(null);
 const switchTimer=useRef<number|undefined>(undefined);
 const [mode,setMode]=useState<ViewMode>('ae');
 const [layers,setLayers]=useState<LayerState>(INITIAL_LAYERS);
 const [selected,setSelected]=useState<Place|null>(null);
 const [hover,setHover]=useState<LonLat|null>(null);
 const [panel,setPanel]=useState<Panel>(null);
 const [layerPage,setLayerPage]=useState<LayersPage>('home');
 const [rotationMode,setRotationMode]=useState(false);
 const [weatherLegendOpen,setWeatherLegendOpen]=useState(true);
 const [oceanLegendOpen,setOceanLegendOpen]=useState(true);
 const [engine,setEngine]=useState<EarthEngine|null>(null);
 const [booting,setBooting]=useState(true);
 useEffect(()=>{
  const timer=window.setTimeout(()=>setBooting(false),2600);
  return ()=>window.clearTimeout(timer);
 },[]);
 const native=isNativeApp();
 const [serverConfigured,setServerConfigured]=useState(hasApiBase);
 const [serverHintDismissed,setServerHintDismissed]=useState(false);
 useEffect(()=>{
  const update=()=>setServerConfigured(hasApiBase());
  window.addEventListener('earth-map:api-base',update);
  return ()=>window.removeEventListener('earth-map:api-base',update);
 },[]);
 const weather=useWeather();
 const ocean=useOcean();
 const solar=useSolar();
 const liveSun=useMemo(()=>sunPoint(solar.time),[solar.time]);
 const liveMoon=useMemo(()=>moonPoint(solar.time),[solar.time]);
 const [pickingObserver,setPickingObserver]=useState(false);
 useEffect(()=>{
  if(solar.selectedBody){setLayerPage('solar');setPanel(prev=>prev==='model'?'model':'layers');}
 },[solar.selectedBody]);
 useEffect(()=>{
  if(mode!=='ae'&&rotationMode)setRotationMode(false);
 },[mode,rotationMode]);
 useEffect(()=>{
  engine?.setRotationMode(rotationMode&&mode==='ae');
 },[engine,rotationMode,mode]);
 // Beim Ein- oder Umschalten der Ebene darf die Legende wieder erscheinen.
 useEffect(()=>{
  if(weather.options.enabled)setWeatherLegendOpen(true);
 },[weather.options.enabled,weather.options.layer]);
 useEffect(()=>{
  if(ocean.options.sst||ocean.options.currents)setOceanLegendOpen(true);
 },[ocean.options.sst,ocean.options.currents]);
 useEffect(()=>{
  const onKey=(event:KeyboardEvent)=>{
   const target=event.target as HTMLElement|null;
   if(target&&(target.tagName==='INPUT'||target.tagName==='TEXTAREA'||target.tagName==='SELECT'||target.isContentEditable))return;
   if(event.key==='r'||event.key==='R'){if(mode==='ae'){event.preventDefault();setRotationMode(value=>!value);}}
   if(event.key==='Escape')setRotationMode(false);
  };
  window.addEventListener('keydown',onKey);
  return ()=>window.removeEventListener('keydown',onKey);
 },[mode]);
 const [nativeModel,setNativeModel]=useState<NativeModelOptions>({...MODEL_DEFAULTS});
 useEffect(()=>{
  engine?.setTouchOrbit(panel==='model'||nativeModel.enabled);
 },[engine,panel,nativeModel.enabled]);
 const human=useHuman();
 const air=useAirTraffic();
 const focusCity=(city:City)=>engineRef.current?.flyTo({id:`human-city:${city.id}`,name:city.name,lon:city.lon,lat:city.lat});
 const satellites=useSatellites();
 const selectSatellite=(id:number)=>{
  satellites.select(id);
  setSelected(null);
  setPanel('satellites');
 };
 useEffect(()=>{
  if(panel!=='model')setPickingObserver(false);
 },[panel]);
 useEffect(()=>{
  if(!engine)return;
  const active=!!solar.observer&&!pickingObserver;
  engine.observerPick=active?()=>{solar.setObserver(null);setPickingObserver(false);}:null;
  return ()=>{engine.observerPick=null;};
 },[engine,solar.observer,pickingObserver]);
 const [query,setQuery]=useState('');
 const [results,setResults]=useState<Place[]>([]);
 const [searched,setSearched]=useState(false);
 const [searching,setSearching]=useState(false);
 const [error,setError]=useState('');
 const [status,setStatus]=useState('Karte wird geladen …');
 const [scale,setScale]=useState(0);
 const [switching,setSwitching]=useState(false);
 const mapState:MapState=useMemo(()=>({mode,layers,selected}),[mode,layers,selected]);
 const onReady=useCallback((next:EarthEngine|null)=>{
  engineRef.current=next;
  setEngine(next);
  if(next)window.setTimeout(()=>setBooting(false),450);
 },[]);
 useEffect(()=>()=>{
  searchAbort.current?.abort();
  if(switchTimer.current)clearTimeout(switchTimer.current);
 },[]);
 function changeMode(next:ViewMode){
  if(next===mode||switching)return;
  setSwitching(true);
  switchTimer.current=window.setTimeout(()=>{
   setMode(next);
   switchTimer.current=window.setTimeout(()=>setSwitching(false),250);
  },150);
 }
 function focusPlace(place:Place){
  setSelected(place);
  setResults([]);
  setSearched(false);
  engineRef.current?.flyTo(place);
 }
 async function submitSearch(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(query.trim().length<2||searching)return;
  searchAbort.current?.abort();
  const controller=new AbortController();
  searchAbort.current=controller;
  setSearching(true);
  setError('');
  setResults([]);
  setSearched(false);
  try{
   const found=await searchPlaces(query,controller.signal);
   if(!controller.signal.aborted){
    setResults(found);
    setSearched(true);
   }
  }catch(caught){
   if(!controller.signal.aborted)setError(caught instanceof Error?caught.message:'Suche fehlgeschlagen.');
  }finally{
   if(!controller.signal.aborted)setSearching(false);
  }
 }
 const cursor=hover??selected;
 const scaleText=scale>0?(scale>=1?`${scale.toLocaleString('de-DE',{maximumFractionDigits:1})} km`:`${Math.round(scale*1000)} m`):'';
 return <main className={`app${panel==='model'?' model-open':''}`}><div className={`boot-screen${booting?'':' done'}`} aria-hidden="true"><img src="/icons/brand-96.png" alt="" width={76} height={76}/><span className="boot-title">Weltkarte</span><span className="boot-bar"><i/></span></div><div className={`map-surface${switching?' switching':''}`}><MapCanvas state={mapState} onReady={onReady} onStatus={setStatus} onHover={setHover} onSelect={place=>{
  if(pickingObserver){
   solar.setObserver({lon:place.lon,lat:place.lat});
   const camera=engine?.modelObserverCamera;
   if(camera)engine?.modelObserverView(place,camera.azimuth,camera.elevation);
   setPickingObserver(false);
   return;
  }
  setSelected(place);
  human.setSelectedCity(null);
 }} onScale={setScale} onError={setError}/><NativeModelLayer engine={engine} options={nativeModel} time={solar.time} observer={solar.observer} mode={mode}/><SolarLayer engine={engine} state={solar}/><SolarGeometry engine={engine} state={solar} mode={mode}/><CelestialLayer engine={engine} state={solar} mode={mode} onSelect={body=>{
  solar.setSelectedBody(body);
  setPanel(prev=>prev==='model'?'model':'layers');
 }}/><AirTrafficLayer engine={engine} state={air} mode={mode} onSelect={id=>{
  air.select(id);
  setSelected(null);
  human.setSelectedCity(null);
  setPanel('layers');
 }}/><HumanLayer key={human.revision} engine={engine} options={human.options} onStatus={human.report}/><HumanCities engine={engine} enabled={human.options.cities} cities={human.cities} mode={mode} selected={human.selectedCity} onSelect={city=>{
  human.setSelectedCity(city);
  setSelected(null);
  setPanel(null);
 }}/><SatelliteTrailLayer engine={engine} mode={mode} enabled={satellites.enabled} trail={satellites.trail}/><SatelliteLayer engine={engine} enabled={satellites.enabled} mode={mode} snapshot={satellites.snapshot} selectedId={satellites.selectedId} catalog={satellites.catalog} orbit={satellites.orbit} ground={satellites.ground} labels={satellites.labels} onSelect={selectSatellite}/><OceanCanvas engine={engine} frames={ocean.frames} options={ocean.options} view={mode}/><WeatherCanvas engine={engine} frame={weather.frame} options={weather.options} active={weather.active&&!!weather.frame}/></div><header className="topbar"><div className="search-area"><form className="search-form glass" onSubmit={submitSearch} role="search"><Search size={19} aria-hidden="true"/><input aria-label="Ort oder Koordinaten suchen" placeholder="Ort oder Breitengrad, Längengrad" value={query} onChange={event=>{
  setQuery(event.target.value);
  setSearched(false);
  setResults([]);
 }} maxLength={200}/>{query&&<button type="button" className="icon-button clear" aria-label="Suche leeren" onClick={()=>{
  setQuery('');
  setResults([]);
  setSearched(false);
 }}><X size={16}/></button>}<button type="submit" className="search-submit" aria-label="Suchen" disabled={searching||query.trim().length<2}>{searching?<LoaderCircle size={18} className="spin"/>:<Navigation size={18}/>}</button></form>{(results.length>0||searched)&&<section className="search-results glass" aria-label="Suchergebnisse"><div className="panel-heading"><span>Suchergebnisse</span><button className="icon-button" aria-label="Suchergebnisse schließen" onClick={()=>{
  setResults([]);
  setSearched(false);
 }}><X size={17}/></button></div>{results.length===0?<p className="empty">Keine Treffer.</p>:results.map(place=><button key={place.id} className="result" onClick={()=>focusPlace(place)}><MapPin size={17}/><span><strong>{place.name}</strong><small>{place.description}</small></span></button>)}</section>}</div><nav className="mode-selector glass" aria-label="Kartenansicht">{VIEW_MODES.map(view=><button key={view.id} aria-pressed={mode===view.id} onClick={()=>changeMode(view.id)} disabled={switching}>{view.label}</button>)}</nav></header>{native&&!serverConfigured&&!serverHintDismissed&&<div className="server-cta glass" role="status"><span><strong>Live-Daten brauchen einen Server.</strong> Wetter, Satelliten und Ozean werden nicht in der APK erzeugt.</span><button type="button" className="server-cta-open" onClick={()=>{setLayerPage('server');setPanel('layers');}}>Server einrichten</button><button type="button" className="icon-button" aria-label="Server-Hinweis schließen" onClick={()=>setServerHintDismissed(true)}><X size={16}/></button></div>}<aside className="tools glass" aria-label="Kartenwerkzeuge"><button className="icon-button model-launch" aria-label="Modell öffnen" aria-pressed={panel==='model'} onClick={()=>{
  setPanel(panel==='model'?null:'model');
 }}><Earth size={20} aria-hidden="true"/><span>Modell</span></button><button className="icon-button" aria-label="Satelliten" aria-pressed={panel==='satellites'} onClick={()=>setPanel(panel==='satellites'?null:'satellites')}><Satellite size={21}/>{satellites.enabled&&<span className="weather-on"/>}</button><button className="icon-button" aria-label="Wetter" aria-pressed={panel==='weather'} onClick={()=>{
  setPanel(panel==='weather'?null:'weather');
 }}><CloudSun size={21}/>{weather.options.enabled&&<span className="weather-on"/>}</button><button className="icon-button" aria-label="Ebenen" aria-pressed={panel==='layers'} onClick={()=>{setLayerPage('home');setPanel(panel==='layers'?null:'layers');}}><Layers size={21}/></button></aside>{panel==='model'&&<ModelPanel engine={engine} mode={mode} solar={solar} nativeModel={nativeModel} setNativeModel={setNativeModel} selected={selected} pickingObserver={pickingObserver} onPickObserver={()=>setPickingObserver(value=>!value)} onClose={()=>{
  setPickingObserver(false);
  setPanel(null);
 }} onAE={()=>setMode('ae')}/>}{panel==='weather'&&<WeatherPanel weather={weather} onClose={()=>setPanel(null)}/>}{panel==='satellites'&&<SatellitePanel state={satellites} onClose={()=>setPanel(null)} onFocus={()=>{
  const point=satellites.snapshot?.selected;
  if(point){
   engineRef.current?.flyTo({id:'satellite-focus',name:satellites.selected?.elements.OBJECT_NAME??'',lon:point.lon,lat:point.lat});
  }
 }}/>}{panel==='layers'&&<LayersPanel page={layerPage} setPage={setLayerPage} layers={layers} setLayers={setLayers} solar={solar} weather={weather} ocean={ocean} human={human} air={air} satellites={satellites} selected={selected} onClose={()=>setPanel(null)} onOpenWeather={()=>setPanel('weather')} onOpenSatellites={()=>setPanel('satellites')} onReloadLive={()=>{weather.retry();ocean.reload();air.refresh();satellites.refresh();human.retry();}} onFocusCity={city=>{setSelected(null);focusCity(city);}} onFocusAircraft={()=>{const aircraft=air.selected;if(aircraft)engineRef.current?.flyTo({id:'aircraft:'+aircraft.id,name:aircraft.callsign||aircraft.id,lon:aircraft.lon,lat:aircraft.lat});}}/>}{selected&&<section className="selection glass" aria-label="Ausgewählter Ort"><div className="panel-heading"><h2>Ausgewählter Ort</h2><button className="icon-button" aria-label="Auswahl schließen" onClick={()=>setSelected(null)}><X size={18}/></button></div><p className="coordinate-value">{formatCoords(selected)}</p><p className="panel-note selection-hint">Kartenpunkt mit Koordinaten und Messwerten.</p><OceanInspection state={ocean} point={selected}/><HumanInspection state={human} point={selected}/></section>}{human.selectedCity&&!selected&&!panel&&<HumanCityInfo city={human.selectedCity} onClose={()=>human.setSelectedCity(null)} onFocus={()=>focusCity(human.selectedCity!)}/>}<nav className="navigation glass" aria-label="Zoom und Navigation"><button className="icon-button" aria-label="Hineinzoomen" onClick={()=>engineRef.current?.zoom(0.6)}><Plus size={21}/></button><button className="icon-button" aria-label="Herauszoomen" onClick={()=>engineRef.current?.zoom(1.65)}><Minus size={21}/></button><span className="divider"/><button className="icon-button rotate-button" aria-label={rotationMode?'Drehmodus beenden':'Karte drehen'} aria-pressed={rotationMode} title="Karte drehen (R)" disabled={mode!=='ae'} onClick={()=>setRotationMode(value=>!value)}><RotateCw size={20}/></button><button className="icon-button" aria-label="Weltansicht zurücksetzen" onClick={()=>{
  setSelected(null);
  engineRef.current?.home();
 }}><House size={20}/></button></nav>{rotationMode&&mode==='ae'&&<div className="rotation-hint glass" role="status">Drehmodus · mit der Maus ziehen zum Drehen · <kbd>R</kbd> oder <kbd>Esc</kbd> beendet</div>}<div className="celestial-live-compact glass" aria-label="Live-Standort von Sonne und Mond"><button type="button" className="live-main" aria-label="Live-Standort von Sonne und Mond öffnen" onClick={()=>{setLayerPage('solar');setPanel('layers');}}><span className="live-head"><span className={`live-dot${solar.live?' on':''}`}/>{solar.live?'Live':'Zeitreise'}<small>{new Date(solar.time).toISOString().slice(11,19)} UTC</small></span><span className="live-row"><span>☀ Sonne</span><b>{liveSun.lat.toFixed(1)}° {liveSun.lat>=0?'N':'S'} · {Math.abs(liveSun.lon).toFixed(1)}° {liveSun.lon>=0?'O':'W'}</b></span><span className="live-row"><span>☾ Mond</span><b>{liveMoon.lat.toFixed(1)}° {liveMoon.lat>=0?'N':'S'} · {Math.abs(liveMoon.lon).toFixed(1)}° {liveMoon.lon>=0?'O':'W'}</b></span></button>{!solar.live&&<button type="button" className="live-now" onClick={solar.now}>Jetzt live</button>}</div>{weather.options.enabled&&panel!=='weather'&&weatherLegendOpen&&<div className="weather-compact glass"><button type="button" className="icon-button legend-close" aria-label="Wetter-Legende schließen" onClick={()=>setWeatherLegendOpen(false)}><X size={14}/></button><WeatherLegend layer={weather.options.layer}/><small>{weather.loading?'GFS-Feld wird geladen …':weather.error||(weather.frame?weatherTime(weather.frame.validTime):'Wetterdaten nicht geladen')} · NOAA / NCEP GFS · Modellvorhersage</small><button className="text-button" onClick={()=>setPanel('weather')}>Wettersteuerung</button></div>}{(ocean.options.sst||ocean.options.currents)&&panel!=='layers'&&oceanLegendOpen&&<div className="ocean-compact glass"><button type="button" className="icon-button legend-close" aria-label="Ozean-Legende schließen" onClick={()=>setOceanLegendOpen(false)}><X size={14}/></button><OceanLegends state={ocean}/></div>}{error&&<div className="error glass" role="alert"><span>{error}</span><button className="icon-button" aria-label="Fehlermeldung schließen" onClick={()=>setError('')}><X size={17}/></button></div>}<footer className="map-status glass"><span className="projection-name">{mode==='ae'?'AE · Nordpol 90° N, 0°':mode==='globe'?'WGS84 · 3D-Globus':'Geografisch · Columbus'}</span><span className="status-text" role="status">{status}</span>{cursor&&<output aria-label="Kartenkoordinaten">{formatCoords(cursor)}</output>}{mode==='ae'&&scaleText&&<span className="scale"><span/>{scaleText}</span>}</footer></main>;
}
