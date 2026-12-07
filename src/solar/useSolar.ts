import { useEffect, useState } from 'react';
import { clampSolarTime, SOLAR_MAX_TIME, SOLAR_MIN_TIME } from './astronomy';
import type { LonLat } from '../geo/AzimuthalEquidistant';
export function useSolar() {
  const [enabled, setEnabled] = useState(false);
  const [sunMarker,setSunMarker]=useState(false),[moonMarker,setMoonMarker]=useState(false);
  const [sunTrail,setSunTrail]=useState(false),[moonTrail,setMoonTrail]=useState(false);
  const [trackDays,setTrackDays]=useState(1);
  const [trackDirection,setTrackDirection]=useState<'past'|'future'>('future');
  const [selectedBody,setSelectedBody]=useState<'sun'|'moon'|null>(null);
  const celestialActive=sunMarker||moonMarker||sunTrail||moonTrail;
  const [observer, setObserver] = useState<LonLat | null>(null);
  const [dayTrack, setDayTrack] = useState(false);
  const [analemma, setAnalemma] = useState(false);
  const [twilight, setTwilight] = useState(true);
  const [opacity, setOpacity] = useState(.55);
  const [time, setTime] = useState(Date.now);
  const [live, setLive] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(3600);
  useEffect(() => {
    if (!live && !playing) return;
    let previous = performance.now();
    const id = setInterval(() => {
      const now = performance.now(), dt = now - previous; previous = now;
      if (document.hidden) return;
      if (live) setTime(Date.now());
      else setTime(t => clampSolarTime(t + dt * speed));
    }, live ? 1000 : 100);
    return () => clearInterval(id);
  }, [enabled, celestialActive, live, playing, speed]);
  useEffect(() => { if (time === SOLAR_MIN_TIME || time === SOLAR_MAX_TIME) setPlaying(false); }, [time]);
  function selectTime(value: number) { if (!Number.isFinite(value)) return; setLive(false); setPlaying(false); setTime(clampSolarTime(value)); }
  function now() { setLive(true); setPlaying(false); setTime(Date.now()); }
  function play() { setLive(false); setPlaying(v => !v); }
  function reset() { setSunMarker(false);setMoonMarker(false);setSunTrail(false);setMoonTrail(false);setSelectedBody(null);setTrackDays(1);setTrackDirection('future'); setTwilight(true); setOpacity(.55); setSpeed(3600); setObserver(null); setDayTrack(false); setAnalemma(false); now(); }
  function toggle(value: boolean) { setEnabled(value); if (value && live) setTime(Date.now()); }
  return { sunMarker,setSunMarker,moonMarker,setMoonMarker,sunTrail,setSunTrail,moonTrail,setMoonTrail,trackDays,setTrackDays,trackDirection,setTrackDirection,selectedBody,setSelectedBody,celestialActive, enabled, setEnabled: toggle, observer, setObserver, dayTrack, setDayTrack, analemma, setAnalemma, twilight, setTwilight, opacity, setOpacity, time, live, playing, speed, setSpeed, selectTime, now, play, reset };
}
export type SolarState = ReturnType<typeof useSolar>;
