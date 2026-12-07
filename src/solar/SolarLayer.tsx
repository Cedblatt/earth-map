import { useEffect, useRef } from 'react';
import type { EarthEngine } from '../engine/EarthEngine';
import { SolarRenderer } from './SolarRenderer';
import type { SolarState } from './useSolar';
import './solar.css';
export function SolarLayer({ engine, state }: { engine: EarthEngine | null; state: SolarState }) {
  const host = useRef<HTMLDivElement>(null), renderer = useRef<SolarRenderer | null>(null);
  const latest = useRef(state); latest.current = state;
  useEffect(() => {
    if (!state.enabled || !engine || !host.current) return;
    const r = new SolarRenderer(host.current, engine, latest.current); renderer.current = r;
    return () => { renderer.current = null; r.destroy(); };
  }, [engine, state.enabled]);
  useEffect(() => { renderer.current?.set(state); }, [state.time, state.opacity, state.twilight]);
  return state.enabled ? <div ref={host} className="solar-canvas" data-testid="solar-layer" aria-hidden="true" /> : null;
}
