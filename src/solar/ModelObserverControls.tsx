import {useEffect,useState} from 'react';
import type {EarthEngine} from '../engine/EarthEngine';
import type {LonLat} from '../geo/AzimuthalEquidistant';
import type {SolarState} from './useSolar';

/** One shared observer: coordinates, model geometry and active eye camera agree. */
export function ModelObserverControls({solar,engine,selected,onPick,picking}:{solar:SolarState;engine:EarthEngine|null;selected:LonLat|null;onPick:()=>void;picking:boolean}){
 const point=solar.observer??{lat:0,lon:15};
 const [lat,setLat]=useState(String(point.lat)),[lon,setLon]=useState(String(point.lon)),[azimuth,setAzimuth]=useState(180),[elevation,setElevation]=useState(20);
 useEffect(()=>{if(!engine)return;const id=setInterval(()=>{const camera=engine.modelObserverCamera;if(camera){setAzimuth(camera.azimuth);setElevation(camera.elevation);}},200);return()=>clearInterval(id);},[engine]);
 useEffect(()=>{setLat(String(point.lat));setLon(String(point.lon));},[point.lat,point.lon]);
 function apply(p:LonLat){
  if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180)return;
  solar.setObserver(p);
  const view=engine?.modelObserverCamera;if(view)engine?.modelObserverView(p,view.azimuth,view.elevation);
 }
 const valid=lat.trim()!==''&&lon.trim()!==''&&Number.isFinite(+lat)&&Number.isFinite(+lon)&&Math.abs(+lat)<=90&&Math.abs(+lon)<=180;
 return <section className="model-observer-primary" aria-label="Beobachter einstellen">
  <p>Blickrichtung, genaue Koordinaten und Kartenwahl</p>
  <details className="model-coordinate-details"><summary>Genaue Koordinaten & Kartenwahl</summary><form onSubmit={e=>{e.preventDefault();if(valid)apply({lat:+lat,lon:+lon});}}><div className="model-coordinate-fields"><label>Breite<input aria-label="Modell Beobachter Breite genau" type="number" min="-90" max="90" step="any" value={lat} onChange={e=>setLat(e.target.value)}/></label><label>Länge<input aria-label="Modell Beobachter Länge genau" type="number" min="-180" max="180" step="any" value={lon} onChange={e=>setLon(e.target.value)}/></label></div><button className="text-button" disabled={!valid}>Koordinaten anwenden</button></form>
  <div className="solar-actions"><button type="button" aria-pressed={picking} onClick={onPick}>{picking?'Kartenauswahl abbrechen':'Beobachter auf Karte setzen'}</button><button type="button" disabled={!selected} onClick={()=>selected&&apply(selected)}>Auswahl übernehmen</button></div>
  {picking&&<p role="status">Tippe jetzt auf die freie Karte. Die Position wird sofort übernommen.</p>}
  </details><div className="model-look-controls"><label className="weather-range">Blickrichtung <output>{azimuth.toFixed(0)}°</output><input aria-label="Beobachter Blickrichtung" type="range" min="0" max="360" value={azimuth} disabled={engine?.viewMode!=='ae'} onChange={e=>{setAzimuth(+e.target.value);engine?.modelObserverView(point,+e.target.value,elevation);}}/></label><label className="weather-range">Blickhöhe <output>{elevation.toFixed(0)}°</output><input aria-label="Beobachter Blickhöhe" type="range" min="-20" max="85" value={elevation} disabled={engine?.viewMode!=='ae'} onChange={e=>{setElevation(+e.target.value);engine?.modelObserverView(point,azimuth,+e.target.value);}}/></label></div>
  <div className="solar-actions"><button disabled={engine?.viewMode!=='ae'} onClick={()=>engine?.modelDomeView(point,1800000)}>Zum Beobachter</button><button disabled={engine?.viewMode!=='ae'} onClick={()=>engine?.modelObserverView(point,engine.modelObserverCamera?.azimuth??azimuth,engine.modelObserverCamera?.elevation??elevation)}>Vom Beobachter schauen</button><button onClick={()=>engine?.home(false)}>Zur Weltkarte</button></div>
 </section>;
}
