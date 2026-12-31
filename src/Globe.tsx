import { useEffect, useRef, type PointerEvent } from 'react';
import { Minus, Plus, Focus, Rotate3D, Maximize, Minimize } from 'lucide-react';
import { type Camera, project, sites, clamp, wrap } from './model';
import Planet from './Planet';

export interface Layers {
  sites: boolean;
  grid: boolean;
  orbits: boolean;
}
interface Props {
  view: Camera;
  move: (view: Camera) => void;
  selected: number;
  choose: (idx: number) => void;
  layers: Layers;
  time: number;
  spin: boolean;
  toggleSpin: () => void;
  reset: () => void;
  expanded: boolean;
  expand: () => void;
}

function Orbit({ front }: { front: boolean }) {
  return (
    <svg viewBox="-100 -100 200 200" className="orbits" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth=".19">
        {!front && (
          <>
            <circle r="70" opacity=".5" />
            <circle r="71.8" strokeWidth="1.1" strokeDasharray=".18 1.7" opacity=".86" />
            {Array.from({ length: 48 }, (_, i) => (
              <path
                key={i}
                d={'M0 -71V-' + (i % 6 ? 73 : 75)}
                transform={'rotate(' + i * 7.5 + ')'}
              />
            ))}
          </>
        )}
        <g transform="rotate(-21)">
          {front ? (
            <path d="M-99 0a99 29 0 0 0 198 0" opacity=".83" />
          ) : (
            <path d="M-99 0a99 29 0 0 1 198 0" opacity=".73" />
          )}
          {front ? (
            <g transform="translate(-84.9 14.92)">
              <circle r="1.85" />
              <circle r=".8" fill="currentColor" />
            </g>
          ) : (
            <g transform="translate(87 -13.84)">
              <circle r=".86" fill="currentColor" />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
}

export default function Globe({
  view,
  move,
  selected,
  choose,
  layers,
  time,
  spin,
  toggleSpin,
  reset,
  expanded,
  expand,
}: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const contacts = useRef(new Map<number, [number, number]>());
  const last = useRef(0);
  const moveBy = (dx: number, dy: number, zoom = view.zoom) =>
    move({
      lon: wrap(view.lon - dx),
      lat: clamp(view.lat + dy, -88, 88),
      zoom: clamp(zoom, 0.72, 1.65),
    });
  const wheel = useRef((dy: number) => moveBy(0, 0, view.zoom * Math.exp(-dy * 0.001)));
  wheel.current = (dy) => moveBy(0, 0, view.zoom * Math.exp(-dy * 0.001));
  useEffect(() => {
    const el = surface.current!;
    const handler = (e: WheelEvent) => {
      if (!e.ctrlKey) {
        e.preventDefault();
        wheel.current(clamp(e.deltaY, -140, 140));
      }
    };
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, []);
  function drag(e: PointerEvent<HTMLDivElement>) {
    const points = contacts.current;
    const prev = points.get(e.pointerId);
    if (!prev) return;
    points.set(e.pointerId, [e.clientX, e.clientY]);
    if (points.size === 2) {
      const [a, b] = Array.from(points.values());
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (last.current > 1) moveBy(0, 0, (view.zoom * dist) / last.current);
      last.current = dist;
    } else {
      const factor = 130 / e.currentTarget.getBoundingClientRect().width;
      moveBy((e.clientX - prev[0]) * factor, (e.clientY - prev[1]) * factor);
    }
  }
  return (
    <section className="viewport" aria-label="Khepri orbital view">
      <div className="arena">
        <div
          className="globe"
          ref={surface}
          role="group"
          tabIndex={0}
          aria-label="Rotate Khepri with arrow keys. Plus and minus zoom. Home resets."
          style={{ width: '100%', transform: `translate(-50%, -50%) scale(${view.zoom})` }}
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
            if (spin) toggleSpin();
            e.currentTarget.setPointerCapture(e.pointerId);
            contacts.current.set(e.pointerId, [e.clientX, e.clientY]);
          }}
          onLostPointerCapture={(e) => {
            contacts.current.delete(e.pointerId);
            last.current = 0;
          }}
          onPointerMove={drag}
          onKeyDown={(e) => {
            const key = e.key;
            if (key === 'Home') reset();
            else if (key === '+' || key === '=') moveBy(0, 0, view.zoom + 0.12);
            else if (key === '-') moveBy(0, 0, view.zoom - 0.12);
            else if (key.startsWith('Arrow'))
              moveBy(
                key === 'ArrowRight' ? -10 : key === 'ArrowLeft' ? 10 : 0,
                key === 'ArrowDown' ? -10 : key === 'ArrowUp' ? 10 : 0,
              );
            else return;
            e.preventDefault();
          }}
        >
          {layers.orbits && <Orbit front={false} />}
          <Planet view={view} time={time} grid={layers.grid} />
          {layers.orbits && <Orbit front />}
          {layers.sites &&
            sites.map((site, idx) => {
              const { x, y, z } = project(site, view);
              if (z < 0.075) return null;
              const active = selected === idx;
              return (
                <button
                  key={idx}
                  className={'marker ' + (active ? 'selected ' : '') + (x > 0.61 ? 'flip' : '')}
                  aria-label={'Select ' + site.name}
                  aria-pressed={active}
                  style={{
                    transform: `translate(-50%, -50%) scale(${1 / view.zoom})`,
                    left: 50 + 50 * x + '%',
                    top: 50 - 50 * y + '%',
                  }}
                  onClick={() => choose(idx)}
                >
                  <i />
                  <span>{site.name}</span>
                </button>
              );
            })}
        </div>
      </div>
      <div className="cameraBar">
        <button
          title="Auto-rotate"
          aria-label="Auto-rotate"
          aria-pressed={spin}
          onClick={toggleSpin}
        >
          <Rotate3D />
        </button>
        <s />
        <button
          title="Zoom out"
          aria-label="Zoom out"
          disabled={view.zoom <= 0.72}
          onClick={() => moveBy(0, 0, view.zoom - 0.14)}
        >
          <Minus />
        </button>
        <output>{view.zoom.toFixed(1)}×</output>
        <button
          title="Zoom in"
          aria-label="Zoom in"
          disabled={view.zoom >= 1.65}
          onClick={() => moveBy(0, 0, view.zoom + 0.14)}
        >
          <Plus />
        </button>
        <s />
        <button title="Reset camera" aria-label="Reset camera" onClick={reset}>
          <Focus />
        </button>
        <button
          title={expanded ? 'Exit focus view' : 'Focus view'}
          aria-label={expanded ? 'Exit focus view' : 'Focus view'}
          onClick={expand}
        >
          {expanded ? <Minimize /> : <Maximize />}
        </button>
      </div>
    </section>
  );
}
