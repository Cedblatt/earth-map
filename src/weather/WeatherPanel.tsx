import { ChevronLeft, ChevronRight, LoaderCircle, Pause, Play, RefreshCw, X } from 'lucide-react';
import { SCALES, type WeatherLayer, type WeatherLevel } from './fields';
import type { WeatherController } from './useWeather';
export const WEATHER_LABELS: Record<WeatherLayer,string>={wind:'Wind',temperature:'Temperatur',precipitation:'Niederschlag',pressure:'Luftdruck'};
export function weatherTime(value: string){return new Date(value).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC';}
export function WeatherLegend({layer}:{layer:WeatherLayer}){
  const scale=SCALES[layer],min=scale.stops[0][0],max=scale.stops.at(-1)![0];
  const gradient=scale.stops.map(([v,r,g,b])=>`rgb(${r},${g},${b}) ${(v-min)/(max-min)*100}%`).join(',');
  return <div className="weather-legend" aria-label={`${WEATHER_LABELS[layer]} Legende`}><div className="legend-label"><strong>{WEATHER_LABELS[layer]}</strong><span>{scale.unit}</span></div><div className="weather-gradient" style={{background:`linear-gradient(90deg,${gradient})`}}/><div className="weather-ticks">{scale.stops.filter((_,i)=>i%2===0||i===scale.stops.length-1).map(([value])=><span key={value}>{value.toLocaleString('de-DE')}</span>)}</div></div>;
}
export function WeatherControls({weather:w}:{weather:WeatherController}){
  const {options:o,update,run,frame,loading,error}=w;
  const atmospheric=o.layer==='wind'||o.layer==='temperature';
  return <>
    <label className="layer-row"><span>Wetter anzeigen</span><input aria-label="Wetter anzeigen" type="checkbox" checked={o.enabled} onChange={e=>update({enabled:e.target.checked})}/></label>
    <div className="weather-layers" role="group" aria-label="Wetterebene">{(Object.keys(WEATHER_LABELS) as WeatherLayer[]).map(layer=><button key={layer} aria-pressed={o.layer===layer} onClick={()=>update({layer,enabled:true,playing:false})}>{WEATHER_LABELS[layer]}</button>)}</div>
    <label className="weather-control">{atmospheric?'Atmosphärisches Niveau':'Bezugsniveau'}<select aria-label="Atmosphärisches Niveau" disabled={!atmospheric} value={atmospheric?o.level:'surface'} onChange={e=>update({level:e.target.value as WeatherLevel,playing:false})}><option value="surface">{o.layer==='temperature'?'2 m über Grund':o.layer==='pressure'?'Meeresspiegel':o.layer==='precipitation'?'Oberfläche':'10 m über Grund'}</option><option value="850">850 hPa</option><option value="500">500 hPa</option><option value="250">250 hPa</option></select></label>
    <div className="weather-time">
      <label htmlFor="forecast-hour">Vorhersage <strong>+{o.hour} h</strong></label>
      <input id="forecast-hour" aria-label="Vorhersagestunde" type="range" min="0" max="72" step="3" value={o.hour} onChange={e=>update({hour:Number(e.target.value),playing:false})}/>
      <div className="weather-playback"><button className="icon-button" aria-label="Vorheriger Vorhersagezeitpunkt" disabled={o.hour===0} onClick={()=>w.step(-1)}><ChevronLeft size={19}/></button><button className="primary-button" aria-label={o.playing?'Vorhersage pausieren':'Vorhersage abspielen'} disabled={!o.enabled||!run||!!error} onClick={()=>update({playing:!o.playing})}>{o.playing?<Pause size={16}/>:<Play size={16}/>} {o.playing?'Pause':'Abspielen'}</button><button className="icon-button" aria-label="Nächster Vorhersagezeitpunkt" disabled={o.hour===72} onClick={()=>w.step(1)}><ChevronRight size={19}/></button></div>
      <label className="weather-control">Zeitraffer<select aria-label="Vorhersagegeschwindigkeit" value={o.interval} onChange={e=>update({interval:Number(e.target.value)})}><option value="3500">Langsam · 3,5 s</option><option value="1800">Normal · 1,8 s</option><option value="800">Schnell · 0,8 s</option></select></label>
    </div>
    {o.layer==='wind'&&<div className="weather-wind-controls"><label className="weather-range">Partikeldichte <output>{o.density}</output><input aria-label="Windpartikeldichte" type="range" min="300" max="4500" step="100" value={o.density} onChange={e=>update({density:Number(e.target.value)})}/></label><label className="weather-range">Partikelgeschwindigkeit <output>{o.speed.toFixed(1)}×</output><input aria-label="Windpartikelgeschwindigkeit" type="range" min="0.2" max="3" step="0.1" value={o.speed} onChange={e=>update({speed:Number(e.target.value)})}/></label></div>}
    <label className="weather-range">Deckkraft <output>{Math.round(o.opacity*100)} %</output><input aria-label="Wetterdeckkraft" type="range" min="0.05" max="1" step="0.05" value={o.opacity} onChange={e=>update({opacity:Number(e.target.value)})}/></label>
    <WeatherLegend layer={o.layer}/>
    {loading&&o.enabled&&<p className="weather-loading" role="status"><LoaderCircle className="spin" size={15}/> GFS-Feld wird geladen …</p>}
    {error&&<div className="weather-error" role="alert"><p>{error}</p><button className="text-button" onClick={w.retry}><RefreshCw size={14}/>Erneut laden</button></div>}
    {frame&&<dl className="weather-dates"><dt>Gültig</dt><dd data-testid="weather-valid">{weatherTime(frame.validTime)}</dd><dt>Modelllauf</dt><dd>{weatherTime(frame.runTime)}</dd><dt>Abgerufen</dt><dd>{weatherTime(frame.retrievedAt)}</dd></dl>}
    {run&&!frame&&!loading&&<p className="panel-note">Modelllauf: {weatherTime(run.runTime)}</p>}
    <p className="panel-note weather-attribution"><a href="https://www.emc.ncep.noaa.gov/emc/pages/numerical_forecast_systems/gfs.php" target="_blank" rel="noreferrer">NOAA / NCEP GFS</a> · globales 1°-Raster · 3-h-Schritte. Numerische Modellvorhersage, keine Echtzeitmessung.{o.layer==='precipitation'&&' Momentane Niederschlagsrate, keine akkumulierte Regenmenge.'}{o.layer==='wind'&&' Windwege zeitlich beschleunigt; bei reduzierter Bewegung ohne Daueranimation.'}</p>
  </>;
}
export function WeatherPanel({weather,onClose}:{weather:WeatherController;onClose:()=>void}){
  return <section className="side-panel glass weather-panel" aria-label="Wettersteuerung">
    <div className="panel-heading"><h1>Wetter</h1><button className="icon-button" aria-label="Wetterpanel schließen" onClick={onClose}><X size={18}/></button></div>
    <WeatherControls weather={weather}/>
  </section>;
}
