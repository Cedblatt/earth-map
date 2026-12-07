import {useEffect,useState} from 'react';
import type {Dispatch,SetStateAction} from 'react';
import {Moon,Trash2} from 'lucide-react';
import type {EarthEngine} from '../engine/EarthEngine';
import type {LonLat} from '../geo/AzimuthalEquidistant';
import type {SolarState} from './useSolar';
import type {NativeModelOptions} from './modelMath';
import type {ViewMode} from '../types';

function Slider({label,aria,value,min,max,step,display,disabled,onChange}:{label:string;aria:string;value:number;min:number;max:number;step:number;display:string;disabled?:boolean;onChange:(value:number)=>void}){
 return <label className="model-slider">
  <span>{label}<output>{display}</output></span>
  <input aria-label={aria} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={event=>onChange(+event.target.value)}/>
 </label>;
}

/**
 * Die wichtigsten Regler stehen gleichberechtigt nebeneinander und sind ohne
 * Umschalten sichtbar. Seltene Schalter liegen in "Weitere Einstellungen".
 */
export function ModelPrimary({solar,engine,mode,onAE,nativeModel,setNativeModel,onPickObserver,pickingObserver}:{solar:SolarState;engine:EarthEngine|null;mode:ViewMode;onAE:()=>void;nativeModel:NativeModelOptions;setNativeModel:Dispatch<SetStateAction<NativeModelOptions>>;onPickObserver:()=>void;pickingObserver:boolean}){
 const point=solar.observer??{lat:0,lon:15};
 const [tilt,setTilt]=useState(engine?.modelCamera.tilt??0);
 const [bearing,setBearing]=useState(engine?.modelCamera.bearing??0);
 useEffect(()=>{
  const sync=()=>{const camera=engine?.modelCamera;if(!camera)return;setTilt(camera.tilt);setBearing(camera.bearing);};
  sync();
  const id=setInterval(sync,250);
  return ()=>clearInterval(id);
 },[engine,mode]);

 const date=new Date(solar.time),year=date.getUTCFullYear(),start=Date.UTC(year,0,1),days=(Date.UTC(year+1,0,1)-start)/86400000,day=Math.floor((solar.time-start)/86400000),minutes=date.getUTCHours()*60+date.getUTCMinutes();
 function camera(nextTilt:number,nextBearing:number){setTilt(nextTilt);setBearing(nextBearing);engine?.setModelCamera(nextTilt,nextBearing);}
 function setObserver(next:LonLat){
  if(!Number.isFinite(next.lat)||!Number.isFinite(next.lon)||Math.abs(next.lat)>90||Math.abs(next.lon)>180)return;
  solar.setObserver(next);
  const view=engine?.modelObserverCamera;
  if(view)engine?.modelObserverView(next,view.azimuth,view.elevation);
 }
 return <section className="model-primary-controls" aria-label="Schnellregler Modell">
  <div className="model-slider-grid">
   <Slider label="Neigung" aria="AE-Neigung" value={tilt} min={0} max={60} step={1} display={`${tilt}°`} disabled={mode!=='ae'} onChange={value=>camera(value,bearing)}/>
   <Slider label="Drehung" aria="AE-Drehung" value={bearing} min={-180} max={180} step={1} display={`${bearing}°`} disabled={mode!=='ae'} onChange={value=>camera(tilt,value)}/>
   <Slider label="Beob. Breite" aria="Modell Beobachter Breite" value={point.lat} min={-90} max={90} step={0.1} display={`${point.lat.toFixed(1)}°`} onChange={value=>setObserver({...point,lat:value})}/>
   <Slider label="Beob. Länge" aria="Modell Beobachter Länge" value={point.lon} min={-180} max={180} step={0.1} display={`${point.lon.toFixed(1)}°`} onChange={value=>setObserver({...point,lon:value})}/>
   <Slider label="Jahrestag" aria="Modell Jahrestag" value={day} min={0} max={days-1} step={1} display={`${day+1}`} onChange={value=>solar.selectTime(start+value*86400000+minutes*60000)}/>
   <Slider label="Uhrzeit" aria="Modell Tageszeit" value={minutes} min={0} max={1439} step={1} display={date.toISOString().slice(11,16)} onChange={value=>solar.selectTime(start+day*86400000+value*60000)}/>
   <Slider label="Himmelskugel" aria="Himmelskugelradius" value={nativeModel.sphereRadius} min={500000} max={8000000} step={50000} display={`${(nativeModel.sphereRadius/1000).toFixed(0)} km`} onChange={value=>setNativeModel(o=>({...o,sphereRadius:value}))}/>
   <div className="model-slider model-pick-cell">
    <span>Beobachter<output>{point.lat.toFixed(1)}° / {point.lon.toFixed(1)}°</output></span>
    <div className="model-pick-actions">
     <button type="button" aria-label="Beobachter auf Karte wählen" aria-pressed={pickingObserver} onClick={onPickObserver}>{pickingObserver?'Abbrechen':'Auf Karte setzen'}</button>
     {solar.observer&&<button type="button" className="model-observer-remove" aria-label="Beobachter entfernen" title="Beobachter entfernen" onClick={()=>solar.setObserver(null)}><Trash2 size={13} aria-hidden="true"/></button>}
    </div>
   </div>
  </div>
  <div className="model-shadow-row">
   <span className="model-shadow-title"><Moon size={13} aria-hidden="true"/>Tag/Nacht-Schatten</span>
   <button type="button" role="switch" aria-checked={solar.enabled} aria-label="Tag/Nacht-Schatten" className={`model-shadow-switch${solar.enabled?' on':''}`} onClick={()=>solar.setEnabled(!solar.enabled)}>
    <span className="model-shadow-track" aria-hidden="true"><i/></span>
    <b>{solar.enabled?'An':'Aus'}</b>
   </button>
  </div>
  <div className="model-time-strip">
   <output className="model-current-time">{date.toISOString().replace('T',' ').slice(0,16)} UTC</output>
   <div className="solar-actions">
    <button aria-label={solar.playing?'Modellzeit pausieren':'Modellzeit abspielen'} onClick={solar.play}>{solar.playing?'Pause':'Abspielen'}</button>
    <button onClick={solar.now}>Jetzt</button>
    {mode!=='ae'&&<button onClick={onAE}>Zur AE-Karte</button>}
   </div>
  </div>
  {pickingObserver&&<p className="model-pick-hint" role="status">Tippe jetzt auf die Karte, um den Beobachter zu versetzen.</p>}
 </section>;
}
