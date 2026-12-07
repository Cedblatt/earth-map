import { useMemo, useState } from 'react';
import type { LonLat } from '../geo/AzimuthalEquidistant';
import { altitudeDay, observerSun, solarEvents, utcDay, validObserver } from './observer';
import type { SolarState } from './useSolar';
const clock = (t: number) => new Date(t).toISOString().slice(11, 16);
export function SolarObserverControls({ state: s, selected }: { state: SolarState; selected?: LonLat | null }) {
  const [lat, setLat] = useState(''), [lon, setLon] = useState('');
  const day = utcDay(s.time), p = s.observer;
  const daily = useMemo(() => p ? { samples: altitudeDay(p, day), horizon: solarEvents(p, day), civil: solarEvents(p, day, -6) } : null, [p?.lon, p?.lat, day]);
  const sun = p ? observerSun(p, s.time) : null;
  const point = { lon: Number(lon), lat: Number(lat) }, valid = lat.trim() !== '' && lon.trim() !== '' && validObserver(point);
  return <div className="solar-observer">
    <h3>Sonnenbahnen & Beobachter</h3>
    <label className="layer-row"><span>Sonnenpunkt & Tagesbahn<small>Ort des senkrechten Sonnenstands · gewählter UTC-Tag</small></span><input type="checkbox" aria-label="Sonnenpunkt und Tagesbahn" checked={s.dayTrack} onChange={e => s.setDayTrack(e.target.checked)}/></label>
    <label className="layer-row"><span>Jahres-Achterschleife<small>Analemma · jeden Tag zur gleichen UTC-Uhrzeit</small></span><input type="checkbox" aria-label="Sonnen-Analemma" checked={s.analemma} onChange={e => s.setAnalemma(e.target.checked)}/></label>
    <p className="panel-note">Gelb: Tagesbahn · Türkis: Jahreskurve. Geografische Sonnenpunkte, keine physische Umlaufbahn.</p>
    <button type="button" className="text-button" disabled={!selected} onClick={() => selected && s.setObserver({ lon: selected.lon, lat: selected.lat })}>Ausgewählten Kartenort als Beobachter übernehmen</button>
    <div className="solar-coordinate-inputs">
      <label>Breite<input aria-label="Beobachter Breitengrad" type="number" min="-90" max="90" step="any" value={lat} onChange={e => setLat(e.target.value)}/></label>
      <label>Länge<input aria-label="Beobachter Längengrad" type="number" min="-180" max="180" step="any" value={lon} onChange={e => setLon(e.target.value)}/></label>
    </div>
    <button type="button" className="text-button" disabled={!valid} onClick={() => s.setObserver(point)}>Beobachterkoordinaten übernehmen</button>
    {p && sun && daily && <>
      <output aria-label="Beobachter Sonnenstand" className="solar-observer-values">{p.lat.toFixed(4)}°, {p.lon.toFixed(4)}°<br/>Sonnenhöhe: {sun.altitude.toFixed(2)}° · Azimut: {sun.azimuth === null ? 'nicht definiert' : `${sun.azimuth.toFixed(2)}°`}<br/><small>Azimut ab geografisch Nord im Uhrzeigersinn · Höhe geometrisch</small></output>
      <p className="panel-note">UTC-Tag: {new Date(day).toISOString().slice(0,10)}<br/>{daily.horizon.events.map(e => <span key={e.time}>{e.rising ? 'Sonnenaufgang' : 'Sonnenuntergang'}: {clock(e.time)} UTC<br/></span>)}{daily.horizon.state === 'above' && <>Kein Horizontdurchgang · ganztägig über −0,833°<br/></>}{daily.horizon.state === 'below' && <>Kein Horizontdurchgang · ganztägig unter −0,833°<br/></>}Über Standardhorizont in diesem UTC-Tag: {(daily.horizon.aboveMs/3600000).toFixed(2)} h<br/>{daily.civil.events.map(e => <span key={e.time}>{e.rising ? 'Bürgerliche Morgendämmerung' : 'Ende bürgerliche Abenddämmerung'}: {clock(e.time)} UTC<br/></span>)}</p>
      <label className="weather-range">Tageszeit UTC <output>{clock(s.time)}</output><input type="range" aria-label="Beobachter Tageszeit UTC" min="0" max="1439" step="1" value={Math.floor((s.time-day)/60000)} onChange={e => s.selectTime(day + +e.target.value*60000)}/></label>
      <svg className="solar-altitude-chart" viewBox="0 0 288 120" role="img" aria-label="Sonnenhöhe im UTC-Tagesverlauf" onClick={e => {const r=e.currentTarget.getBoundingClientRect();s.selectTime(day+Math.min(1439,Math.max(0,Math.round((e.clientX-r.left)/r.width*1440)))*60000);}}>
        <line x1="0" x2="288" y1="60" y2="60" stroke="#8495a7"/>
        <path d={daily.samples.map((p,i)=>`${i?'L':'M'}${i},${60-p.altitude*.55}`).join(' ')} fill="none" stroke="#f4d28a" strokeWidth="2"/>
        <line x1={(s.time-day)/86400000*288} x2={(s.time-day)/86400000*288} y1="4" y2="108" stroke="#65dfcb"/>
        <text x="2" y="12">+90°</text><text x="2" y="57">0°</text><text x="2" y="109">−90°</text>
        <text x="0" y="119">00 UTC</text><text x="130" y="119">12</text><text x="271" y="119">24</text>
      </svg>
      <button type="button" className="text-button" onClick={()=>s.setObserver(null)}>Beobachter entfernen</button>
    </>}
    <p className="panel-note">Auf-/Untergang: Näherung für freien Meereshorizont (Sonnenzentrum −0,833°, mittlere Refraktion und Sonnenradius). Wetter, Gelände und Beobachterhöhe können Zeiten ändern; nahe Polartag/-nacht besonders unsicher. Kein Navigationswerkzeug.</p>
  </div>;
}
