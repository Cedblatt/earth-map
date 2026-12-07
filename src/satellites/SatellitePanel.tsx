import {SatelliteTrailControls} from './SatelliteTrailControls';
import {X,Satellite,Play,Pause,ChevronLeft,ChevronRight,LocateFixed} from 'lucide-react';
import {CATEGORIES,periodMinutes,epochTime} from './orbits';
import type {SatellitesState} from './useSatellites';
const date=(value:string|number)=>new Date(value).toLocaleString('de-DE',{timeZone:'UTC'})+' UTC';
export function SatellitePanel({state:s,onClose,onFocus}:{state:SatellitesState;onClose:()=>void;onFocus:()=>void}){
 const selected=s.selected,p=s.snapshot?.selected;
 const age=selected?Math.abs(s.time-epochTime(selected.elements.EPOCH))/86400000:0;
 return <section className="side-panel satellite-panel glass" aria-label="Satellitensteuerung">
 <div className="panel-heading"><h1>Satelliten</h1><button className="icon-button" aria-label="Satellitenpanel schließen" onClick={onClose}><X size={18}/></button></div>
 <label className="layer-row"><span>Satelliten anzeigen</span><input type="checkbox" checked={s.enabled} onChange={e=>s.setEnabled(e.target.checked)}/></label>
 {s.enabled&&<>
 <fieldset className="satellite-categories"><legend>Kategorien</legend>{CATEGORIES.map(([id,label])=><label key={id}><input type="checkbox" checked={s.groups.includes(id)} onChange={()=>s.setGroups(old=>old.includes(id)?old.filter(g=>g!==id):[...old,id])}/>{label}</label>)}</fieldset>
 <form className="satellite-search" onSubmit={e=>{e.preventDefault();void s.searchRemote();}}><label htmlFor="satellite-query">Name, NORAD-ID oder ISS</label><div><input id="satellite-query" value={s.query} maxLength={100} onChange={e=>s.setQuery(e.target.value)} placeholder="Satellit suchen"/><button type="submit" disabled={s.loading||s.query.trim().length<2}>Suchen</button></div><small>Lokale Treffer sofort. „Suchen“ lädt bei Bedarf alle aktiven Satelliten oder eine NORAD-ID.</small></form>
 {s.query.trim()&&<div className="satellite-results" aria-label="Satellitensuchergebnisse">{s.results.map(entry=><button key={entry.elements.NORAD_CAT_ID} onClick={()=>s.select(Number(entry.elements.NORAD_CAT_ID))}><Satellite size={14}/><span>{entry.elements.OBJECT_NAME}<small>NORAD {entry.elements.NORAD_CAT_ID}</small></span></button>)}{!s.results.length&&!s.loading&&<p className="empty">Keine Treffer im geladenen Katalog.</p>}</div>}
 {s.loading&&<p className="weather-loading" role="status">CelesTrak-Bahnelemente werden geladen …</p>}
 {s.error&&<p className="weather-error" role="alert">{s.error}</p>}
 <p className="panel-note" data-testid="satellite-count">{Math.min(s.visibleCount,s.limit)} von {s.visibleCount} gefilterten Satelliten{selected?' · Auswahl zusätzlich sichtbar':''}. {s.catalog.length} im geladenen Katalog.</p>
 <label className="weather-control">Markergrenze<select aria-label="Satelliten-Markergrenze" value={s.limit} onChange={e=>s.setLimit(Number(e.target.value))}>{[300,1500,5000].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
 <label className="layer-row"><span>Zusätzliche Namen (max. 35)</span><input type="checkbox" checked={s.labels} onChange={e=>s.setLabels(e.target.checked)}/></label>
 <div className="satellite-time"><h2>Simulationszeit · UTC</h2><output data-testid="satellite-time">{date(s.time)}</output>
 <div className="weather-playback"><button className="icon-button" aria-label="Satelliten 10 Minuten zurück" onClick={()=>s.step(-10)}><ChevronLeft size={18}/></button><button className="icon-button" aria-label={s.playing?'Satelliten pausieren':'Satelliten fortsetzen'} onClick={s.togglePlay}>{s.playing?<Pause size={18}/>:<Play size={18}/>}</button><button className="icon-button" aria-label="Satelliten 10 Minuten vor" onClick={()=>s.step(10)}><ChevronRight size={18}/></button><button className="text-button" onClick={s.now}>Jetzt</button></div>
 <label className="weather-control">Geschwindigkeit<select aria-label="Satelliten-Zeitgeschwindigkeit" value={s.speed} onChange={e=>s.changeSpeed(Number(e.target.value))}>{[-60,-10,1,10,60,600].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>
 <label className="weather-control">Zeitpunkt (UTC, ±14 Tage)<input type="datetime-local" aria-label="Satelliten-Zeitpunkt UTC" value={new Date(s.time).toISOString().slice(0,16)} onChange={e=>{const t=Date.parse(e.target.value+'Z');if(Number.isFinite(t))s.changeTime(t);}}/></label></div>
 {selected&&<section className="satellite-details" aria-label="Ausgewählter Satellit"><div className="panel-heading"><h2>{selected.elements.OBJECT_NAME}</h2><button className="icon-button" aria-label="Satellitenauswahl aufheben" onClick={()=>s.select(null)}><X size={17}/></button></div>
 <dl className="weather-dates"><dt>NORAD-ID</dt><dd>{selected.elements.NORAD_CAT_ID}</dd><dt>Kategorien</dt><dd>{selected.groups.map(g=>CATEGORIES.find(c=>c[0]===g)?.[1]??(g.startsWith('id:')?'Einzelabruf':g)).join(', ')}</dd>
 <dt>Breite / Länge</dt><dd>{p?`${p.lat.toFixed(4)}°, ${p.lon.toFixed(4)}°`:'Keine gültige Position'}</dd><dt>Höhe</dt><dd>{p?(p.altitude/1000).toFixed(1)+' km':'—'}</dd><dt>Geschwindigkeit</dt><dd>{p?p.velocity.toFixed(3)+' km/s (TEME)':'—'}</dd><dt>Inklination</dt><dd>{Number(selected.elements.INCLINATION).toFixed(3)}°</dd><dt>Umlaufzeit</dt><dd>{periodMinutes(selected.elements).toFixed(2)} min</dd><dt>Epoche</dt><dd>{date(epochTime(selected.elements.EPOCH))}</dd><dt>Abruf</dt><dd>{date(selected.retrievedAt)}</dd><dt>Epochenabstand</dt><dd>{age.toFixed(1)} Tage zur Simulation</dd></dl>
 {(age>3||selected.stale)&&<p className="weather-error">{selected.stale?'Zwischengespeicherte Daten; Quelle vorübergehend nicht erreichbar. ':''}{age>3?'Großer Epochenabstand: erhöhte Positionsunsicherheit.':''}</p>}
 {!p&&<p className="weather-error">Für diesen Zeitpunkt keine gültige Bahnposition (z. B. verfallene Bahn).</p>}
 <button className="text-button" onClick={onFocus} disabled={!p}><LocateFixed size={16}/>Position zentrieren</button>
 <label className="layer-row"><span>Umlaufbahn · gelb</span><input type="checkbox" checked={s.orbit} onChange={e=>s.setOrbit(e.target.checked)}/></label>
 <label className="layer-row"><span>Bodenspur · grau / türkis</span><input type="checkbox" checked={s.ground} onChange={e=>s.setGround(e.target.checked)}/></label>
 <label className="weather-control">Bodenspur je Richtung<select aria-label="Bodenspur-Zeitraum" value={s.hours} onChange={e=>s.setHours(Number(e.target.value))}>{[1,2,6].map(n=><option key={n} value={n}>{n} Stunden</option>)}</select></label>
 <SatelliteTrailControls trail={s.trail} time={s.time}/><p className="panel-note">Grau: Vergangenheit. Türkis: Vorhersage. Flache Ansichten zeigen den Untersatellitenpunkt; Bahnhöhe wird im 3D-Globus dargestellt.</p></section>}
 {s.snapshot&&s.snapshot.invalid>0&&<p className="weather-error">{s.snapshot.invalid} ungültige/verfallene Bahnpositionen ausgeblendet.</p>}
 <button className="text-button" disabled={s.loading} onClick={s.refresh}>Bahndaten prüfen</button>
 </>}
 <p className="panel-note">Quelle: <a href="https://celestrak.org/NORAD/documentation/gp-data-formats.php" target="_blank" rel="noreferrer">CelesTrak GP</a> · SGP4/SDP4. Berechnete Positionen, keine Live-Telemetrie. Bahnelemente höchstens alle zwei Stunden neu abrufen; keine Genauigkeitsgarantie.</p>
 </section>;
}
