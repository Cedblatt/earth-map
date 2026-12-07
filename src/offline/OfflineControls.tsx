import {useEffect,useState} from 'react';
import { ApiServerSetting } from '../network/ApiServerSetting';
import { isNativeApp } from '../network/api';
type Reply={type:string;ready?:boolean;done?:number;total?:number;bytes?:number;totalBytes?:number;message?:string};
async function worker(){if(!('serviceWorker'in navigator))throw Error('Offline-Speicherung ist in diesem Browser nicht verfügbar.');await navigator.serviceWorker.register('/sw.js',{scope:'/'});const registration=await navigator.serviceWorker.ready;if(!registration.active)throw Error('Offline-Dienst konnte nicht gestartet werden.');return registration.active;}
function message(target:ServiceWorker,type:string,onMessage:(r:Reply)=>void){const c=new MessageChannel();c.port1.onmessage=e=>{onMessage(e.data);if(['status','complete','removed','error'].includes(e.data.type))c.port1.close();};target.postMessage({type},[c.port2]);}
const mb=(n:number)=>`${(n/1048576).toFixed(1)} MB`;
export function OfflineControls(){const native=isNativeApp();const [ready,setReady]=useState(native),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState(''),[size,setSize]=useState<number>();

 useEffect(()=>{if(native)return;let disposed=false;if(!import.meta.env.PROD)return;void worker().then(w=>message(w,'status',r=>{if(!disposed)setReady(!!r.ready);})).catch(()=>{});void fetch('/offline-manifest.json').then(r=>r.json()).then(m=>{if(!disposed)setSize(m.bytes);}).catch(()=>{});return()=>{disposed=true;};},[native]);
 async function download(){setBusy(true);setError('');try{await navigator.storage?.persist?.();const w=await worker();message(w,'download',r=>{if(r.type==='progress')setProgress(`${r.done}/${r.total} Dateien · ${mb(r.bytes??0)} / ${mb(r.totalBytes??0)}`);else if(r.type==='complete'){setReady(true);setBusy(false);setProgress('Download vollständig');}else if(r.type==='error'){setError(r.message??'Download fehlgeschlagen');setBusy(false);}});}catch(e){setError(e instanceof Error?e.message:String(e));setBusy(false);}}
 async function remove(){try{message(await worker(),'remove',()=>{setReady(false);setProgress('Offlinekopie entfernt');});}catch(e){setError(String(e));}}
 return <details className="model-group model-offline"><summary>Offline & Downloads{ready?' · verfügbar':''}</summary><p className="panel-note">{native?'Diese APK enthält Originalmodell, eigene Modellfunktionen, grobe Weltkarte und Stadtkatalog bereits lokal. Kein Download nötig.':'Speichere App, Originalmodell, grobe Weltkarte und lokale Werkzeuge auf diesem Gerät.'}</p>
 {!native&&<><button className="text-button" disabled={busy||!import.meta.env.PROD} onClick={()=>void download()}>{busy?'Wird gespeichert …':ready?'Offlinepaket aktualisieren':`Offlinepaket herunterladen${size?' · '+mb(size):''}`}</button>{ready&&!busy&&<button className="text-button" onClick={()=>void remove()}>Offlinekopie entfernen</button>}{!import.meta.env.PROD&&<p className="panel-note">Im Entwicklungsmodus sind Modell und Grundkarte lokal erreichbar. Der App-Download ist im Produktionsbuild verfügbar.</p>}</>}
 {progress&&<p role="status">{progress}</p>}{error&&<p role="alert">{error}</p>}
 {native&&<div className="api-server-setting"><h3>Live-Datenserver</h3><ApiServerSetting/></div>}
 <p className="panel-note">Ohne Internet: Modellregler, Beobachter, Sonne/Mond, Tag/Nacht und Weltumrisse. Neue Satellitenbilder und Live-Ebenen benötigen eine Verbindung; sie werden nicht erfunden oder als aktuell ausgegeben. Browser können gespeicherte Daten bei Speichermangel löschen.</p></details>;
}
// Enable an already downloaded production copy after a normal page reload.
if(import.meta.env.PROD&&!isNativeApp()&&'serviceWorker'in navigator)void navigator.serviceWorker.register('/sw.js').catch(()=>{});
