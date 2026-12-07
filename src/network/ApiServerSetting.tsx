import {useEffect,useState} from 'react';
import {Check,LoaderCircle,RefreshCw,Server,TriangleAlert} from 'lucide-react';
import {apiBase,apiUrl,defaultApiBase,getApiBaseSetting,hasDefaultApiBase,isNativeApp,setApiBaseSetting} from '../network/api';

type Status='checking'|'ok'|'error';

export function ApiServerSetting(){
  const [value,setValue]=useState(getApiBaseSetting);
  const [base,setBase]=useState(apiBase);
  const [status,setStatus]=useState<Status>('checking');
  const [message,setMessage]=useState('Verbindung wird geprüft …');
  const native=isNativeApp();

  async function check(){
    setStatus('checking');setMessage('Verbindung wird geprüft …');
    const target=apiBase();
    setBase(target);
    try{
      const response=await fetch(apiUrl('/api/health'),{signal:AbortSignal.timeout(8000),cache:'no-store'});
      const type=response.headers.get('content-type')||'';
      if(response.ok&&type.includes('json')){
        const body=await response.json() as {ok?:boolean;time?:string};
        if(body.ok===true){
          setStatus('ok');
          setMessage(body.time?`Verbunden · ${new Date(body.time).toLocaleString('de-DE')} · Live-Daten verfügbar.`:'Server erreichbar · Live-Daten können geladen werden.');
          return;
        }
      }
      // Ältere Server und der Entwicklungsmodus kennen /api/health nicht immer.
      const probe=await fetch(apiUrl('/api/weather/runs'),{signal:AbortSignal.timeout(12000),cache:'no-store'});
      if(!(probe.headers.get('content-type')||'').includes('json'))throw Error('Adresse liefert keine API-Antwort (statische Seite?).');
      setStatus('ok');
      setMessage('Server erreichbar · Live-Daten können geladen werden.');
    }catch(error){
      setStatus('error');
      const detail=error instanceof Error?error.message:String(error);
      const network=/failed to fetch|networkerror|load failed|network request failed/i.test(detail);
      setMessage(!target
        ?'Keine Serveradresse gesetzt. In der APK sind relative /api-Aufrufe nicht erreichbar.'
        :network
          ?`Server nicht erreichbar (${target}). Läuft „npm start“? Gleiches WLAN? Firewall für Port 3000 freigegeben?`
          :`Nicht erreichbar: ${detail}`);
    }
  }

  useEffect(()=>{void check();},[]);

  function save(){
    try{
      setApiBaseSetting(value);
      setValue(getApiBaseSetting());
      void check();
    }catch(error){
      setStatus('error');
      setMessage(error instanceof Error?error.message:'Ungültige Serveradresse.');
    }
  }

  function reset(){
    setValue('');
    setApiBaseSetting('');
    void check();
  }

  return <div className="server-block">
    <div className={`server-status ${status}`} role="status">
      {status==='checking'?<LoaderCircle className="spin" size={16}/>:status==='ok'?<Check size={16}/>:<TriangleAlert size={16}/>}
      <span>{message}</span>
    </div>
    {native&&!hasDefaultApiBase()&&<p className="panel-note server-warning">Diese APK enthält noch keine feste Serveradresse. Starte den Server auf einem Rechner im selben WLAN (<code>npm start</code>) – er zeigt die passende Adresse an – und trage sie hier ein, z. B. <code>http://192.168.178.76:3000</code>. Für Zugriff von unterwegs eine HTTPS-Adresse verwenden.</p>}
    {native&&hasDefaultApiBase()&&!getApiBaseSetting()&&<p className="panel-note server-current"><Server size={13}/> Diese APK ist bereits auf <code>{defaultApiBase()}</code> voreingestellt. Du kannst sie so weitergeben; die Adresse lässt sich hier jederzeit überschreiben.</p>}
    <label className="server-field">Serveradresse (http://… oder https://…)
      <input aria-label="Live-Daten Serveradresse" inputMode="url" autoComplete="url" placeholder="http://192.168.178.76:3000" value={value} onChange={event=>setValue(event.target.value)}/>
    </label>
    <div className="server-actions">
      <button type="button" className="primary-button" disabled={status==='checking'} onClick={save}>{status==='checking'?<LoaderCircle className="spin" size={16}/>:<Check size={16}/>}Speichern &amp; prüfen</button>
      <button type="button" className="text-button server-reset" onClick={()=>void check()} title="Erneut prüfen"><RefreshCw size={15}/>Prüfen</button>
      <button type="button" className="text-button server-reset" onClick={reset}>Zurücksetzen</button>
    </div>
    <p className="panel-note server-current"><Server size={13}/> Aktiv: <code>{base||'keine Adresse · nur lokale Ebenen'}</code></p>
    {!native&&<p className="panel-note">Im Browser wird ohne eigene Adresse derselbe Server verwendet, von dem die App geladen wurde.</p>}
    <div className="server-requirements">
      <h3>Diese Ebenen brauchen den Server</h3>
      <ul>
        <li><strong>Wetter</strong> · NOAA/NCEP-GFS-Vorhersage</li>
        <li><strong>Ozean</strong> · Strömung und Wassertemperatur</li>
        <li><strong>Flugverkehr</strong> · OpenSky Network</li>
        <li><strong>Satelliten</strong> · CelesTrak-Bahndaten</li>
        <li><strong>Bevölkerung</strong> · GHSL-Rasterdaten</li>
      </ul>
      <p className="panel-note">Grundkarte, Sonne &amp; Mond, Tag/Nacht und Modell funktionieren auch ohne Server.</p>
    </div>
  </div>;
}
