import {useEffect,useState} from 'react';
import type {AirTrafficState} from './useAirTraffic';
import {altitude,positionStale} from './data';
import './airtraffic.css';
const stamp=(value:string|number)=>new Date(typeof value==='number'?value*1000:value).toLocaleString('de-DE',{timeZone:'UTC'})+' UTC';
const value=(n:number|null,unit:string)=>n===null?'Nicht verfügbar':`${n.toLocaleString('de-DE',{maximumFractionDigits:1})} ${unit}`;
export function AirTrafficControls({state:s,onFocus}:{state:AirTrafficState;onFocus:()=>void}){
 const[now,setNow]=useState(Date.now());useEffect(()=>{if(!s.options.enabled)return;const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[s.options.enabled]);
 const next=Date.parse(s.data?.nextRequestAt??''),wait=Number.isFinite(next)&&now<next,min=s.data?.minimumInterval??900,p=s.selected;
 return <section className="airtraffic-controls" aria-label="Flugverkehrsteuerung"><h2>Flugverkehr</h2>
 <label className="layer-row"><span>Flugverkehr anzeigen<small>OpenSky · empfangene Positionen, keine Simulation</small></span><input type="checkbox" aria-label="Flugverkehr anzeigen" checked={s.options.enabled} onChange={e=>s.patch({enabled:e.target.checked})}/></label>
 {s.options.enabled&&<>
 <p className="panel-note" role="status">{s.loading?'OpenSky-Daten werden geladen …':s.data?.snapshot?`${s.aircraft.length.toLocaleString('de-DE')} Flugzeuge mit gültiger Position`:'Noch keine Flugpositionen geladen.'}</p>
 {s.error&&<p className="traffic-error" role="alert">{s.error}</p>}
 {s.data?.snapshot&&<p className="panel-note">Quellenzeit: {stamp(s.data.snapshot.time)}<br/>Abgerufen: {stamp(s.data.snapshot.retrievedAt)}<br/>{s.data.stale||now-s.data.snapshot.time*1000>120000?'Veraltete Momentaufnahme – keine aktuelle Liveposition.':'Aktuelle Quellenmomentaufnahme.'}</p>}
 <p className="panel-note">{s.data?.authenticated?'OAuth-Zugang auf dem Server aktiv.':'Anonym: 400 Credits/Tag; ein Weltabruf kostet 4 Credits.'} {s.data?.remainingCredits!=null&&`Verbleibend: ${s.data.remainingCredits} Credits.`}</p>
 <label>Aktualisierungsintervall<select aria-label="Flugverkehr Aktualisierungsintervall" value={Math.max(min,s.options.interval)} onChange={e=>s.patch({interval:Number(e.target.value)})}>{[120,300,900,1800,3600].filter(n=>n>=min).map(n=><option key={n} value={n}>{n/60} Minuten</option>)}</select></label>
 <button className="text-button" disabled={s.loading||wait} onClick={()=>void s.refresh()}>Flugverkehr aktualisieren</button>
 {wait&&<small>Nächster Quellenabruf frühestens {stamp(s.data!.nextRequestAt)}.</small>}
 <label>Flugzeug suchen<input aria-label="Flugzeug suchen" placeholder="Rufzeichen oder ICAO24" maxLength={40} value={s.query} onChange={e=>s.setQuery(e.target.value)}/></label>
 {s.query.trim()&&<div className="traffic-results">{s.results.length?s.results.map(a=><button key={a.id} onClick={()=>s.select(a.id)}><strong>{a.callsign||'Ohne Rufzeichen'}</strong><small>{a.id.toUpperCase()} · {value(altitude(a),'m')}</small></button>):<p>Kein Treffer in der geladenen Momentaufnahme.</p>}</div>}
 <label className="layer-row"><span>Nur Flugzeuge in der Luft</span><input type="checkbox" checked={s.options.airborneOnly} onChange={e=>s.patch({airborneOnly:e.target.checked})}/></label>
 <div className="traffic-altitudes"><label>Mindesthöhe (m)<input aria-label="Flugverkehr Mindesthöhe" type="number" min="-1000" max="60000" value={s.options.minimumAltitude??''} placeholder="Keine" onChange={e=>s.patch({minimumAltitude:e.target.value===''?null:Number(e.target.value)})}/></label><label>Maximalhöhe (m)<input aria-label="Flugverkehr Maximalhöhe" type="number" min="-1000" max="60000" value={s.options.maximumAltitude??''} placeholder="Keine" onChange={e=>s.patch({maximumAltitude:e.target.value===''?null:Number(e.target.value)})}/></label></div>
 <small>Ausgedünnte Anzeige bei weitem Zoom. Auswahl bleibt unabhängig vom Höhenfilter sichtbar. Graue Marker: Position älter als zwei Minuten.</small>
 {p&&<section className="traffic-detail" aria-label="Ausgewähltes Flugzeug"><div className="panel-heading"><h3>{p.callsign||p.id.toUpperCase()}</h3><button className="text-button" onClick={()=>s.select(null)}>Auswahl aufheben</button></div>
 <dl><dt>ICAO24</dt><dd>{p.id.toUpperCase()}</dd><dt>Registrierungsstaat</dt><dd>{p.country||'Nicht verfügbar'}</dd><dt>Position</dt><dd>{p.lat.toFixed(5)}°, {p.lon.toFixed(5)}°</dd><dt>Geometrische Höhe</dt><dd>{value(p.geoAltitude,'m')}</dd><dt>Barometrische Höhe</dt><dd>{value(p.baroAltitude,'m')}</dd><dt>Bodengeschwindigkeit</dt><dd>{value(p.speed===null?null:p.speed*3.6,'km/h')}</dd><dt>Bodenkurs</dt><dd>{value(p.track,'°')}</dd><dt>Vertikalgeschwindigkeit</dt><dd>{value(p.verticalRate,'m/s')}</dd><dt>Am Boden</dt><dd>{p.onGround?'Ja':'Nein'}</dd><dt>Position gemeldet</dt><dd>{stamp(p.positionTime)}</dd></dl>
 {(positionStale(p,now)||!s.aircraft.some(a=>a.id===p.id))&&<p className="traffic-error">Position veraltet oder nicht mehr in der aktuellen Antwort. Nachführen pausiert bei veralteter Position.</p>}
 <button className="text-button" onClick={onFocus}>Flugzeug zentrieren</button><label className="layer-row"><span>Ausgewähltem Flugzeug folgen<small>Bei jeder neuen gültigen Positionsmeldung; keine künstliche Bewegung.</small></span><input type="checkbox" aria-label="Flugzeug folgen" checked={s.options.follow} onChange={e=>s.patch({follow:e.target.checked})}/></label>
 </section>}
 <p className="panel-note">OpenSky Network · regionale Empfangslücken möglich. Kein vollständiges weltweites Radarbild. Bodenkurs ist nicht der Kompasskurs des Flugzeugrumpfs. Nutzung nach OpenSky-Bedingungen; kommerzielle Nutzung erfordert gesonderte Prüfung.</p>
 </>}
 </section>;
}
