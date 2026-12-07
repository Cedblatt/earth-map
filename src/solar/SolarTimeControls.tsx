import type {SolarState} from './useSolar';
export function SolarTimeControls({state:s}:{state:SolarState}){return <div className="solar-time-controls">      <label className="weather-control">Datum und Zeit (UTC)<input type="datetime-local" aria-label="Sonnenzeit UTC" min="1900-01-01T00:00" max="2100-12-31T23:59" value={new Date(s.time).toISOString().slice(0, 16)} onChange={e => { if (e.target.value) s.selectTime(Date.parse(`${e.target.value}Z`)); }} /></label>
      <output className="solar-time" aria-label="Gewählte Sonnenzeit">{new Date(s.time).toISOString().replace('T', ' ').slice(0, 19)} UTC · {s.live ? 'Jetzt' : s.playing ? 'Animation' : 'Pause'}</output>
      <div className="solar-actions">
        <button type="button" aria-label="Sonnenzeit eine Stunde zurück" onClick={() => s.selectTime(s.time - 3600000)}>−1 h</button>
        <button type="button" aria-label={s.playing ? 'Sonnenanimation pausieren' : 'Sonnenanimation starten'} onClick={s.play}>{s.playing ? 'Pause' : 'Abspielen'}</button>
        <button type="button" aria-label="Sonnenzeit eine Stunde vor" onClick={() => s.selectTime(s.time + 3600000)}>+1 h</button>
        <button type="button" onClick={s.now}>Jetzt</button>
      </div>
      <label className="weather-control">Zeitraffer<select aria-label="Sonnenanimation Geschwindigkeit" value={s.speed} onChange={e => s.setSpeed(+e.target.value)}>{[-21600, -3600, 60, 600, 3600, 21600].map(v => <option value={v} key={v}>{v < 0 ? 'Rückwärts · ' : ''}{Math.abs(v) / 60} min / s</option>)}</select></label>
</div>;}