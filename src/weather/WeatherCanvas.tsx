import { useEffect, useRef } from 'react';
import type { EarthEngine } from '../engine/EarthEngine';
import type { WeatherFrame, WeatherOptions } from './fields';
import { WeatherRenderer } from './WeatherRenderer';
export function WeatherCanvas({ engine, frame, options, active }: { engine: EarthEngine | null; frame: WeatherFrame | null; options: WeatherOptions; active: boolean }) {
  const host=useRef<HTMLDivElement>(null),renderer=useRef<WeatherRenderer|null>(null);
  const latest=useRef({frame,options});latest.current={frame,options};
  const available=!!frame;
  useEffect(()=>{
    if(!active||!engine||!host.current||!latest.current.frame)return;
    const value=new WeatherRenderer(host.current,engine,latest.current.frame,latest.current.options);renderer.current=value;
    return()=>{renderer.current=null;value.destroy();};
  },[engine,active,available]);
  useEffect(()=>{if(frame)renderer.current?.set(frame,options);},[frame,options]);
  return <div ref={host} className="weather-canvas" data-testid="weather-canvas"/>;
}
