import { useMemo } from 'react';
import type { SolarState } from './useSolar';
import { moonState,phaseEvents,phaseScanline } from './celestial';
import { solarPosition } from './astronomy';
const utc=(t:number)=>new Date(t).toISOString().replace('T',' ').slice(0,16)+' UTC';
export function MoonPhaseDisc({fraction,waxing}:{fraction:number;waxing:boolean}){
 return <svg role="img" aria-label={`Mondphase: ${(fraction*100).toFixed(1)} Prozent beleuchtet`} width="80" height="80" viewBox="-1.05 -1.05 2.1 2.1"><circle r="1" fill="#152334" stroke="#8b9db5" strokeWidth=".025"/>{Array.from({length:120},(_,i)=>{const y=-.995+i*1.99/119,p=phaseScanline(y,fraction,waxing);return <line key={i} x1={p.x1} x2={p.x2} y1={y} y2={y} stroke="#edf1df" strokeWidth=".018"/>;})}</svg>;
}
export function CelestialControls({state:s}:{state:SolarState}){
 const active=s.celestialActive||!!s.selectedBody;
 const moon=useMemo(()=>active?moonState(s.time):null,[active,s.time]);
 const day=Math.floor(s.time/86400000)*86400000;
 const events=useMemo(()=>active?phaseEvents(day):[],[active,day]);
 const sun=active?solarPosition(s.time):null;
 return <section className="celestial-controls"><h2>Sonne & Mond</h2>
 <div className="celestial-toggles">{([['Sonnenpunkt',s.sunMarker,s.setSunMarker],['Mondpunkt',s.moonMarker,s.setMoonMarker],['Sonnen-Bodenspur',s.sunTrail,s.setSunTrail],['Mond-Bodenspur',s.moonTrail,s.setMoonTrail]] as const).map(([label,value,set])=><label className="toggle-row" key={label}><span>{label}</span><input type="checkbox" aria-label={label} checked={value} onChange={e=>set(e.target.checked)}/></label>)}</div>
 {(s.sunTrail||s.moonTrail)&&<div className="celestial-track-settings"><label>Zeitraum<select aria-label="Himmelskörper Spurzeitraum" value={s.trackDays} onChange={e=>s.setTrackDays(+e.target.value)}><option value="1">24 Stunden</option><option value="3">3 Tage</option><option value="7">7 Tage</option><option value="30">30 Tage</option></select></label><label>Richtung<select aria-label="Himmelskörper Spurrichtung" value={s.trackDirection} onChange={e=>s.setTrackDirection(e.target.value as 'past'|'future')}><option value="future">Zukunft</option><option value="past">Vergangenheit</option></select></label><small>Geografische Bodenspuren, keine Umlaufbahnen im Weltraum. Beginn/Ende zur vollen UTC-Stunde.</small></div>}
 {active&&moon&&sun&&<><output className="solar-time">{utc(s.time)}</output><div className="solar-actions"><button aria-pressed={s.selectedBody==='sun'} onClick={()=>s.setSelectedBody('sun')}>Sonnendaten</button><button aria-pressed={s.selectedBody==='moon'} onClick={()=>s.setSelectedBody('moon')}>Monddaten</button></div>
 <div className="celestial-phase"><MoonPhaseDisc fraction={moon.illumination} waxing={moon.waxing}/><div><strong>{moon.name}</strong><p>{(moon.illumination*100).toFixed(1)} % beleuchtet · {moon.waxing?'zunehmend':'abnehmend'}</p></div></div>
 {s.selectedBody&&<section className="celestial-info" aria-label="Himmelskörper-Information"><h3>{s.selectedBody==='sun'?'Sonnenpunkt':'Mondpunkt'}</h3><dl className="model-values"><dt>Breite / Länge</dt><dd>{(s.selectedBody==='sun'?sun.subsolarLat:moon.lat).toFixed(3)}° / {(s.selectedBody==='sun'?sun.subsolarLon:moon.lon).toFixed(3)}°</dd>{s.selectedBody==='sun'?<><dt>Sonnendeklination</dt><dd>{sun.declination.toFixed(3)}°</dd><dt>Greenwich-Stundenwinkel</dt><dd>{sun.greenwichHourAngle.toFixed(3)}°</dd></>:<><dt>Monddeklination</dt><dd>{moon.lat.toFixed(3)}°</dd><dt>Entfernung vom Erdmittelpunkt</dt><dd>{Math.round(moon.distanceKm).toLocaleString('de-DE')} km</dd><dt>Phasenwinkel im Zyklus</dt><dd>{moon.phaseAngle.toFixed(2)}°</dd></>}</dl><p className="panel-note">Marker zeigen den geografischen Punkt unter dem Himmelskörper, nicht seine räumliche Entfernung.</p></section>}
 <details className="model-group"><summary>Nächste Mondphasen · UTC</summary>{events.filter(e=>e.time>=s.time).slice(0,4).map(e=><button className="celestial-event" key={e.time} onClick={()=>s.selectTime(e.time)}><strong>{e.name}</strong><span>{utc(e.time)}</span></button>)}</details><p className="panel-note">Lokal berechnet · gemeinsame Sonnenzeit. Mondgrafik ohne lokale Drehung am Horizont.</p></>}
 </section>;
}
