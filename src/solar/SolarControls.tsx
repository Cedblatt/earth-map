import {SolarTimeControls} from './SolarTimeControls';
import {CelestialControls} from './CelestialControls';
import type { LonLat } from '../geo/AzimuthalEquidistant';
import { SolarObserverControls } from './SolarObserverControls';
import { solarPosition } from './astronomy';
import type { SolarState } from './useSolar';
export function SolarControls({ state: s, selected, tracking=true }: { state: SolarState; selected?: LonLat | null; tracking?:boolean }) {
  const sun = solarPosition(s.time);
  return <div className="solar-controls">
    <h2>Tag / Nacht</h2>
    <label className="layer-row"><span>Tag/Nacht-Beleuchtung</span><input type="checkbox" aria-label="Tag/Nacht-Beleuchtung" checked={s.enabled} onChange={e => s.setEnabled(e.target.checked)} /></label>
    {s.enabled && <>
      <label className="layer-row"><span>Dämmerung<small>Bürgerlich −6° · nautisch −12° · astronomisch −18°</small></span><input type="checkbox" aria-label="Dämmerung" checked={s.twilight} onChange={e => s.setTwilight(e.target.checked)} /></label>
      <label className="weather-range">Nacht-Deckkraft <output>{Math.round(s.opacity * 100)} %</output><input type="range" aria-label="Nacht-Deckkraft" min="0.1" max="0.85" step="0.05" value={s.opacity} onChange={e => s.setOpacity(+e.target.value)} /></label>
      <p className="panel-note">Sonnenpunkt: {sun.subsolarLat.toFixed(2)}°, {sun.subsolarLon.toFixed(2)}°<br/>Deklination: {sun.declination.toFixed(2)}° · Greenwich-Stundenwinkel: {sun.greenwichHourAngle.toFixed(2)}°</p>
      <div className="solar-legend" aria-label="Tag-Nacht-Legende"><span>Tag</span><i /><span>{s.twilight ? 'Dämmerung · Nacht' : 'Nacht'}</span></div>
      <SolarObserverControls state={s} selected={selected}/><button type="button" className="text-button" onClick={s.reset}>Tag/Nacht-Standardwerte</button>
      <p className="panel-note">Lokal berechneter Sonnenstand · geometrische Erdoberfläche · unabhängig von Wetter- und Satellitenzeit.</p>
    </>}
    {tracking&&(s.enabled||s.celestialActive)&&<SolarTimeControls state={s}/>}
    {tracking&&<CelestialControls state={s}/>}
  </div>;
}
