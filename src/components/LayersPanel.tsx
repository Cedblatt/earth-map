import {type Dispatch,type SetStateAction} from 'react';
import {ArrowLeft,ChevronRight,CloudSun,Map as MapIcon,Plane,Server,Sun,Users,Waves,X} from 'lucide-react';
import type {Layers as LayerState} from '../types';
import type {LonLat} from '../geo/AzimuthalEquidistant';
import type {SolarState} from '../solar/useSolar';
import {SolarControls} from '../solar/SolarControls';
import {sunPoint,moonPoint} from '../solar/celestial';
import type {WeatherController} from '../weather/useWeather';
import {WeatherControls,WEATHER_LABELS} from '../weather/WeatherPanel';
import type {OceanState} from '../ocean/useOcean';
import {OceanControls,OceanLegends} from '../ocean/OceanControls';
import type {HumanState} from '../human/useHuman';
import {HumanControls} from '../human/HumanControls';
import type {City} from '../human/data';
import type {AirTrafficState} from '../airtraffic/useAirTraffic';
import {AirTrafficControls} from '../airtraffic/AirTrafficControls';
import type {SatellitesState} from '../satellites/useSatellites';
import {ApiServerSetting} from '../network/ApiServerSetting';
import {getApiBaseSetting,isNativeApp} from '../network/api';

export type LayersPage='home'|'map'|'solar'|'weather'|'ocean'|'traffic'|'human'|'server';

interface Props{
  page:LayersPage;
  setPage:(page:LayersPage)=>void;
  layers:LayerState;
  setLayers:Dispatch<SetStateAction<LayerState>>;
  solar:SolarState;
  weather:WeatherController;
  ocean:OceanState;
  human:HumanState;
  air:AirTrafficState;
  satellites:SatellitesState;
  selected?:LonLat|null;
  onClose:()=>void;
  onOpenWeather:()=>void;
  onOpenSatellites:()=>void;
  onReloadLive:()=>void;
  onFocusCity:(city:City)=>void;
  onFocusAircraft:()=>void;
}

const LAYER_LABELS:Record<keyof LayerState,string>={imagery:'Satellitenbilder',borders:'Ländergrenzen & Küsten',grid:'Koordinatennetz',cities:'Städtenamen',terrain:'Gelände (3D)'};
const PAGE_TITLES:Record<LayersPage,string>={home:'Ebenen',map:'Grundkarte',solar:'Sonne & Mond',weather:'Wetter',ocean:'Ozean',traffic:'Satelliten & Flugverkehr',human:'Bevölkerung & Städte',server:'Live-Daten & Server'};

const utc=(time:number)=>new Date(time).toISOString().replace('T',' ').slice(0,19)+' UTC';
const geo=(lat:number,lon:number)=>`${Math.abs(lat).toFixed(1)}° ${lat>=0?'N':'S'} · ${Math.abs(lon).toFixed(1)}° ${lon>=0?'O':'W'}`;

type LiveState='ok'|'off'|'error'|'loading';

export function LayersPanel(props:Props){
  const {page,setPage,layers,setLayers,solar,weather,ocean,human,air,satellites,selected,onClose,onOpenWeather,onOpenSatellites,onReloadLive,onFocusCity,onFocusAircraft}=props;
  const sun=sunPoint(solar.time);
  const moon=moonPoint(solar.time);
  const activeMap=[layers.imagery,layers.borders,layers.grid,layers.cities].filter(Boolean).length;
  const oceanActive=ocean.options.currents||ocean.options.sst;
  const humanActive=human.options.population||human.options.urban||human.options.lights;
  const satelliteActive=satellites.enabled||air.options.enabled;
  const liveError=weather.error||ocean.errors.currents||ocean.errors.sst||air.error||satellites.error||human.status.error;
  const serverMissing=isNativeApp()&&!getApiBaseSetting();

  const liveLayers:{label:string;state:LiveState;detail:string}[]=[
    {label:'Wetter',state:!weather.options.enabled?'off':weather.error?'error':weather.loading?'loading':weather.frame?'ok':'off',detail:!weather.options.enabled?'nicht aktiv':weather.error||(weather.loading?'wird geladen':weather.frame?WEATHER_LABELS[weather.options.layer]:'noch keine Daten')},
    {label:'Ozean',state:!oceanActive?'off':ocean.errors.currents||ocean.errors.sst?'error':ocean.loading.currents||ocean.loading.sst?'loading':'ok',detail:!oceanActive?'nicht aktiv':ocean.errors.currents||ocean.errors.sst||'Daten geladen'},
    {label:'Flugverkehr',state:!air.options.enabled?'off':air.error?'error':air.loading?'loading':air.data?'ok':'off',detail:!air.options.enabled?'nicht aktiv':air.error||(air.loading?'wird geladen':air.data?`${air.aircraft.length} Flugzeuge`:'noch keine Daten')},
    {label:'Satelliten',state:!satellites.enabled?'off':satellites.error?'error':satellites.loading?'loading':satellites.snapshot?'ok':'off',detail:!satellites.enabled?'nicht aktiv':satellites.error||(satellites.loading?'wird geladen':`${satellites.visibleCount} Objekte`)},
    {label:'Bevölkerung',state:!humanActive?'off':human.status.error?'error':human.status.loading?'loading':human.status.loaded>0?'ok':'off',detail:!humanActive?'nicht aktiv':human.status.error||(human.status.loading?`${human.status.loaded}/${human.status.total} Kacheln`:'Raster geladen')},
  ];

  const cards:{id:Exclude<LayersPage,'home'>;icon:typeof MapIcon;title:string;detail:string;active:boolean;warn?:boolean}[]=[
    {id:'map',icon:MapIcon,title:'Grundkarte',detail:`${activeMap} von 4 Ebenen aktiv`,active:activeMap>0},
    {id:'solar',icon:Sun,title:'Sonne & Mond',detail:`${solar.live?'Live':'Zeitreise'} · ☀ ${geo(sun.lat,sun.lon)}`,active:solar.enabled||solar.celestialActive||!!solar.selectedBody},
    {id:'weather',icon:CloudSun,title:'Wetter',detail:!weather.options.enabled?'aus · Wind, Temperatur, Regen, Druck':weather.error?'Daten nicht erreichbar':`${WEATHER_LABELS[weather.options.layer]} · +${weather.options.hour} h`,active:weather.options.enabled,warn:!!weather.error},
    {id:'ocean',icon:Waves,title:'Ozean',detail:!oceanActive?'aus · Strömungen, Wassertemperatur':[ocean.options.currents&&'Strömungen',ocean.options.sst&&'Temperatur'].filter(Boolean).join(' · '),active:oceanActive,warn:!!(ocean.errors.currents||ocean.errors.sst)},
    {id:'traffic',icon:Plane,title:'Satelliten & Flugverkehr',detail:satelliteActive?[air.options.enabled&&'Flugverkehr',satellites.enabled&&'Satelliten'].filter(Boolean).join(' · '):'aus · Live-Positionen und Bahnen',active:satelliteActive,warn:!!(air.error||satellites.error)},
    {id:'human',icon:Users,title:'Bevölkerung & Städte',detail:humanActive?[human.options.population&&'Bevölkerung',human.options.urban&&'Siedlung',human.options.lights&&'Lichter'].filter(Boolean).join(' · '):'aus · Raster, Städte, Lichter',active:humanActive,warn:!!human.status.error},
    {id:'server',icon:Server,title:'Live-Daten & Server',detail:serverMissing?'Serveradresse fehlt':liveError?'Einige Live-Daten nicht erreichbar':'Verbindung und Datenquellen prüfen',active:false,warn:!!(liveError||serverMissing)},
  ];

  return <section className="side-panel glass layers-panel" aria-label="Ebenenverwaltung">
    <div className="panel-heading layer-heading">
      {page==='home'?<><img className="brand-mark" src="/icons/brand-96.png" alt="" aria-hidden="true"/><h1>Weltkarte</h1></>:<button type="button" className="icon-button layer-back" aria-label="Zurück zur Ebenenübersicht" onClick={()=>setPage('home')}><ArrowLeft size={18}/></button>}
      {page!=='home'?<h1>{PAGE_TITLES[page]}</h1>:<span>{cards.filter(card=>card.active).length} Bereiche aktiv</span>}
      <button type="button" className="icon-button" aria-label="Panel schließen" onClick={onClose}><X size={18}/></button>
    </div>

    {page==='home'&&<nav className="layer-nav" aria-label="Ebenenbereiche">
      {cards.map(({id,icon:Icon,title,detail,active,warn})=><button key={id} type="button" className="layer-card" data-layer={id} data-active={active} aria-label={title} onClick={()=>setPage(id)}>
        <span className="layer-card-icon"><Icon size={18}/></span>
        <span className="layer-card-text"><strong>{title}</strong><small>{detail}</small></span>
        <span className={`layer-card-dot${warn?' warn':active?' on':''}`} aria-hidden="true"/>
        <ChevronRight size={16} className="chev" aria-hidden="true"/>
      </button>)}
    </nav>}

    {page==='map'&&<div className="layer-detail">
      {(Object.keys(LAYER_LABELS) as (keyof LayerState)[]).map(key=><label key={key} className="layer-row"><span>{LAYER_LABELS[key]}{key==='terrain'&&<small>Optionaler Cesium-ion-Token erforderlich</small>}</span><input type="checkbox" aria-label={LAYER_LABELS[key]} checked={layers[key]} disabled={key==='terrain'} onChange={()=>setLayers(prev=>({...prev,[key]:!prev[key]}))}/></label>)}
      <p className="panel-note">Bilder und Grenzen liegen übereinander. Für eine ruhige Karte zuerst die Bilder ausblenden und nur Grenzen zeigen.</p>
      <p className="panel-note">AE-Karte drehen: Knopf mit dem Pfeil neben den Zoomtasten oder Taste <strong>R</strong> · am Touchscreen mit zwei Fingern.</p>
    </div>}

    {page==='solar'&&<div className="layer-detail">
      <div className="live-strip">
        <span className="live-strip-text"><span className={`live-dot${solar.live?' on':''}`}/><strong>{solar.live?'Live':'Zeitreise'}</strong><small>{utc(solar.time)}</small></span>
        {!solar.live&&<button type="button" onClick={solar.now}>Jetzt</button>}
      </div>
      <div className="live-body-list">
        <span><b>☀ Sonne</b><span>{geo(sun.lat,sun.lon)}</span></span>
        <span><b>☾ Mond</b><span>{geo(moon.lat,moon.lon)}</span></span>
      </div>
      <SolarControls state={solar} selected={selected}/>
    </div>}

    {page==='weather'&&<div className="layer-detail"><WeatherControls weather={weather}/></div>}

    {page==='ocean'&&<div className="layer-detail"><OceanControls state={ocean}/>{oceanActive&&<div className="layer-section"><h2>Legende</h2><OceanLegends state={ocean}/></div>}</div>}

    {page==='traffic'&&<div className="layer-detail">
      <AirTrafficControls state={air} onFocus={onFocusAircraft}/>
      <div className="layer-section">
        <h2>Satelliten</h2>
        <p className="panel-note">{satellites.enabled?`${satellites.visibleCount} Objekte in der Auswahl`:'Satellitenebene ist ausgeschaltet.'}</p>
        {satellites.error&&<p className="live-error" role="alert">{satellites.error}</p>}
        <button type="button" className="text-button" onClick={onOpenSatellites}>Satellitensteuerung öffnen</button>
      </div>
    </div>}

    {page==='human'&&<div className="layer-detail"><HumanControls state={human} onFocus={onFocusCity}/></div>}

    {page==='server'&&<div className="layer-detail">
      <ApiServerSetting/>
      <div className="layer-section">
        <h2>Status der Live-Ebenen</h2>
        <ul className="server-layer-status">
          {liveLayers.map(layer=><li key={layer.label}><span className={`layer-card-dot ${layer.state==='ok'?'on':layer.state==='error'?'warn':''}`} aria-hidden="true"/><span>{layer.label}</span><small>{layer.detail}</small></li>)}
        </ul>
        <p className="panel-note">Status wird aus der zuletzt geladenen Ebene gebildet. Die Ebene einschalten, um sie erneut abzurufen.</p>
        <button type="button" className="text-button" onClick={onReloadLive}>Live-Ebenen neu laden</button>
      </div>
      <button type="button" className="text-button" onClick={onOpenWeather}>Wettersteuerung öffnen</button>
    </div>}
  </section>;
}
