import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { rescueDrill, advance, keyFor, readSector, serialize, type Sector } from './operations';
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
  const standby = useRef<{ state: Sector; paused: boolean } | null>(null);
  const [speed, setSpeed] = useState(1);
  const [paused, pause] = useState(false);
  const [failed, setFailed] = useState(false);
  function persist() {
    if (standby.current) return;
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
  function exercise() {
    if (!standby.current) {
      if (current.current.incident) return;
      persist();
      standby.current = { state: current.current, paused };
    }
    act(() => rescueDrill(site));
    pause(false);
  }
  function closeRescue() {
    const saved = standby.current;
    if (saved) {
      standby.current = null;
      act(() => saved.state);
      pause(saved.paused);
    } else if (current.current.report) act(({ report, ...s }) => s);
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
      if (current.current.report) {
        last = now;
        return;
      }
      // Give the operator the full launch window, including at 5× fleet speed.
      const before = !!current.current.incident;
      carry += Math.min(0.5, (now - last) / 1000) * (before ? 1 : speed);
      last = now;
      while (carry >= step) {
        current.current = advance(current.current, step);
        carry -= step;
        if (before !== !!current.current.incident) {
          carry = 0;
          persist();
          break;
        }
      }
      engine.current?.simulate(current.current);
      if (before !== !!current.current.incident || now - status >= (before ? 70 : 150)) {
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
  return {
    sector,
    act,
    drill: !!standby.current,
    exercise,
    closeRescue,
    speed,
    setSpeed,
    paused,
    pause,
    failed,
    persist,
  };
}
