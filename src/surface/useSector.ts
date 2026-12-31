import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { advance, keyFor, readSector, serialize, type Sector } from './operations';
import type { Survey } from './terrain';
import type { createEngine } from './engine';

export function useSector(
  site: number,
  survey: Survey,
  active: boolean,
  engine: MutableRefObject<ReturnType<typeof createEngine> | null>,
) {
  const [sector, show] = useState(() => readSector(site, survey));
  const current = useRef(sector);
  const [speed, setSpeed] = useState(1);
  const [paused, pause] = useState(false);
  const [failed, setFailed] = useState(false);
  function persist() {
    try {
      localStorage.setItem(keyFor(site), serialize(current.current));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  function act(change: (s: Sector) => Sector) {
    current.current = change(current.current);
    engine.current?.simulate(current.current);
    show(current.current);
    persist();
  }
  useEffect(() => {
    if (!active) return;
    let last = performance.now(),
      status = last,
      saved = last,
      frame = 0,
      carry = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = 1 / 30;
    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (document.hidden) {
        last = now;
        return;
      }
      if (now - last < (reduced ? 200 : 30)) return;
      carry += Math.min(0.5, (now - last) / 1000) * speed;
      last = now;
      while (carry >= step) {
        current.current = advance(current.current, step);
        carry -= step;
      }
      engine.current?.simulate(current.current);
      if (now - status >= 150) {
        show(current.current);
        status = now;
      }
      if (now - saved >= 2000) {
        persist();
        saved = now;
      }
    }
    function visibility() {
      last = performance.now();
      if (document.hidden) persist();
    }
    engine.current?.simulate(current.current);
    show(current.current);
    if (!paused) frame = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', persist);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', persist);
      persist();
    };
  }, [active, site, speed, paused]);
  return { sector, act, speed, setSpeed, paused, pause, failed, persist };
}
