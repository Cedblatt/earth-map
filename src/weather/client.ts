import { apiUrl } from '../network/api';
import { validateFrame, type WeatherFrame, type WeatherLayer, type WeatherLevel, type WeatherRun } from './fields';
async function json<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(apiUrl(url), { signal });
  const value = await response.json();
  if (!response.ok) throw Error(value.error ?? `Wetterdienst: HTTP ${response.status}`);
  return value as T;
}
export class WeatherClient {
  private frames = new Map<string,WeatherFrame>();
  async runs(signal: AbortSignal) {
    const result=await json<WeatherRun>('/api/weather/runs',signal);
    if(!/^\d{10}$/.test(result.run)||!result.hours?.length||!result.hours.every(h=>Number.isInteger(h)&&h>=0&&h<=72))throw Error('Ungültiger GFS-Modelllauf.');
    return result;
  }
  async frame(run: string, hour: number, layer: WeatherLayer, level: WeatherLevel, signal: AbortSignal) {
    const selectedLevel=['pressure','precipitation'].includes(layer)?'surface':level;
    const key=`${run}/${hour}/${layer}/${selectedLevel}`;
    if(this.frames.has(key))return this.frames.get(key)!;
    const frame=validateFrame(await json<WeatherFrame>(`/api/weather/frame?run=${run}&hour=${hour}&layer=${layer}&level=${selectedLevel}`,signal));
    if(frame.run!==run||frame.hour!==hour||frame.layer!==layer||frame.level!==selectedLevel)throw Error('Wetterantwort passt nicht zur Auswahl.');
    this.frames.set(key,frame);
    while(this.frames.size>12)this.frames.delete(this.frames.keys().next().value!);
    return frame;
  }
  clear(){this.frames.clear();}
}
