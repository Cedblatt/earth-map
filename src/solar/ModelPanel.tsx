import {CelestialControls} from './CelestialControls';
import {SolarTimeControls} from './SolarTimeControls';
import {OfflineControls} from '../offline/OfflineControls';
import {ModelObserverControls} from './ModelObserverControls';
import {NativeModelControls} from './NativeModelControls';
import {ModelPrimary} from './ModelPrimary';
import {ChevronDown,X,ExternalLink,ArrowLeft} from 'lucide-react';
import type {NativeModelOptions} from './modelMath';
import type {Dispatch,SetStateAction} from 'react';
import {useEffect,useRef,useState} from 'react';
import originalDocument from '../../public/offline-model/index.html?raw';
import type {EarthEngine} from '../engine/EarthEngine';
import type {ViewMode} from '../types';
import type {SolarState} from './useSolar';
import type {LonLat} from '../geo/AzimuthalEquidistant';
import {SolarControls} from './SolarControls';
import './model.css';
export function ModelPanel({engine,mode,solar,nativeModel,setNativeModel,selected,onClose,onAE,onPickObserver,pickingObserver}:{engine:EarthEngine|null;mode:ViewMode;solar:SolarState;nativeModel:NativeModelOptions;setNativeModel:Dispatch<SetStateAction<NativeModelOptions>>;selected:LonLat|null;onPickObserver:()=>void;pickingObserver:boolean;onClose:()=>void;onAE:()=>void}){
 const [collapsed,setCollapsed]=useState(false);
 const [originalHtml,setOriginalHtml]=useState(''),[frameError,setFrameError]=useState('');
 const frame=useRef<HTMLIFrameElement>(null);const [frameStatus,setFrameStatus]=useState<'loading'|'ready'|'error'>('loading'),[frameKey,setFrameKey]=useState(0);
 const [original,setOriginal]=useState(false);
 useEffect(()=>{if(original){setFrameStatus('loading');setOriginalHtml(originalDocument);}},[original,frameKey]);
 useEffect(()=>{if(!original)return;setFrameStatus('loading');const receive=(e:MessageEvent)=>{if(e.source===frame.current?.contentWindow&&e.data?.type==='original-model'&&(e.data.status==='ready'||e.data.status==='error')){setFrameStatus(e.data.status);setFrameError(typeof e.data.detail==='string'?e.data.detail:'');}};window.addEventListener('message',receive);const t=setTimeout(()=>setFrameStatus(s=>s==='ready'?s:'error'),45000);return()=>{window.removeEventListener('message',receive);clearTimeout(t);};},[original,frameKey]);
 return <>
 <section className={`side-panel glass model-panel${collapsed?' collapsed':''}`} aria-label="Interaktiver Modellmodus">
  <div className="panel-heading"><h1>{original?'Originalmodell':'Modell'}</h1>{!original&&<label className="model-enable"><input aria-label="Modell auf der Karte anzeigen" type="checkbox" checked={nativeModel.enabled} onChange={e=>{setNativeModel(o=>({...o,enabled:e.target.checked}));if(!e.target.checked){engine?.home(false);solar.setDayTrack(false);solar.setAnalemma(false);}}}/><span>Anzeigen</span></label>}{!original&&<button type="button" className="model-original-open" aria-label="Originalmodell öffnen" onClick={()=>setOriginal(true)}><ExternalLink size={14}/><span>Original</span></button>}{original&&<button className="icon-button model-back" aria-label="Zurück zum eigenen Modell" onClick={()=>setOriginal(false)}><ArrowLeft size={18}/></button>}{!original&&<button className="icon-button model-collapse" aria-label={collapsed?'Modellpanel ausklappen':'Modellpanel einklappen'} aria-pressed={collapsed} onClick={()=>setCollapsed(value=>!value)}><ChevronDown size={18}/></button>}<button className="icon-button" aria-label="Modell schließen" onClick={onClose}><X size={18}/></button></div>
  <div className="model-panel-body">

  {!original&&<>
  <ModelPrimary solar={solar} engine={engine} mode={mode} onAE={onAE} nativeModel={nativeModel} setNativeModel={setNativeModel} onPickObserver={onPickObserver} pickingObserver={pickingObserver}/>
  <details className="model-more">
   <summary>Weitere Einstellungen</summary>
   <div className="model-more-body">
    <div className="solar-actions model-camera-actions" aria-label="Kartenansicht">
     <button disabled={mode!=='ae'} onClick={()=>engine?.setModelCamera(0,0)}>Draufsicht</button>
     <button disabled={mode!=='ae'} onClick={()=>engine?.setModelCamera(45,30)}>Schrägansicht</button>
     <button disabled={mode!=='ae'} onClick={()=>engine?.zoom(.6)}>Näher</button>
     <button disabled={mode!=='ae'} onClick={()=>engine?.zoom(1.65)}>Weiter</button>
    </div>
    <CelestialControls state={solar}/>
    <details className="model-group"><summary>Datum &amp; Animationsgeschwindigkeit</summary><SolarTimeControls state={solar}/></details>
    <details className="model-group"><summary>Beobachter: Blick &amp; genaue Koordinaten</summary><ModelObserverControls solar={solar} engine={engine} selected={selected} onPick={onPickObserver} picking={pickingObserver}/></details>
    <NativeModelControls options={nativeModel} setOptions={setNativeModel} solar={solar} engine={engine}/>
    <details className="model-group"><summary>Sonnenmesswerte &amp; Tageskurve</summary><SolarControls tracking={false} state={solar} selected={selected}/></details>
    <OfflineControls/>
   </div>
  </details>
  </>}
  {original&&<><p className="model-hint">Shanes freies Originalmodell als eigene Ansicht. Dein Modell und die Karte bleiben unverändert.</p><OfflineControls/></>}
  </div>
 </section>
 {original&&<section className="original-model glass" aria-label="Originalmodell"><div className="model-source">Originalmodell<button onClick={()=>setOriginal(false)} aria-label="Originalmodell schließen">×</button></div>{frameStatus!=='ready'&&<div className="model-load-status" role="status">{frameStatus==='loading'?'Modell wird geladen …':`Das Modell konnte nicht geladen werden. ${frameError}`}{<><button onClick={()=>setFrameKey(v=>v+1)}>Erneut laden</button></>}</div>}<iframe ref={frame} key={frameKey} onError={()=>setFrameStatus('error')} title="Shanes vollständiges Originalmodell" srcDoc={originalHtml||'<!doctype html><html><body></body></html>'} sandbox="allow-scripts" referrerPolicy="no-referrer"/><p>Modell: Shane · Code: Walter Bislin</p></section>}
 </>;
}
