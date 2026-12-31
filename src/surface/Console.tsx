import {
  Activity,
  ChevronRight,
  Cloudy,
  Crosshair,
  Drill,
  Focus,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Truck,
  Plane,
  TriangleAlert,
  Wind,
} from 'lucide-react';
import { pad } from '../model';
import {
  capacityKg,
  contact,
  depotLabel,
  holdReason,
  left,
  position,
  reserve,
  storm,
  tons,
  type Sector,
} from './operations';
import { distance, relay, type Colony } from './terrain';
import type { useSector } from './useSector';
import './console.css';

type Control = ReturnType<typeof useSector>;
function Wave({ sector: s }: { sector: Sector }) {
  const signal = contact(s);
  const strength = signal.amplitude * (1 - signal.depth / 100);
  const d = Array.from({ length: 180 }, (_, i) => {
    const t = s.time - (179 - i) / 38;
    const wave = Math.sin(t * 46) + 0.6 * Math.cos(t * 31) + 0.33 * Math.sin(t * 104);
    const beat = 0.18 + 0.82 * Math.pow(Math.abs(Math.sin(t * 3.6)), 6);
    return (i ? 'L' : 'M') + i + ' ' + (18 + wave * (1 + strength * 14 * beat)).toFixed(1);
  }).join(' ');
  return (
    <svg viewBox="0 0 180 36" preserveAspectRatio="none" aria-hidden="true" className="wave">
      <path
        d="M0 18H180 M45 4V32 M90 4V32 M135 4V32"
        stroke="currentColor"
        opacity=".28"
        strokeDasharray="2 3"
      />
      <path d={d} stroke="currentColor" strokeWidth="1.4" fill="none" />
    </svg>
  );
}

export function Instruments({
  controls,
  open,
  disabled,
}: {
  controls: Control;
  open: () => void;
  disabled: boolean;
}) {
  const { sector, speed, setSpeed, paused, pause } = controls;
  const c = contact(sector),
    event = storm(sector);
  return (
    <>
      <button
        className="signalStrip"
        disabled={disabled}
        onClick={open}
        aria-label="View environmental signals"
      >
        <span className={c.amplitude ? 'high' : ''}>
          <Activity />
          {c.amplitude ? 'Life sign' : 'Seismic'}
          <Wave sector={sector} />
        </span>
        <span className={sector.weather >= 0 ? 'high' : ''}>
          <Wind />
          {event.label}
        </span>
      </button>
      <div className="simControl">
        <button
          aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button
          aria-label="Change simulation speed"
          onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 5 : 1)}
        >
          {speed}×
        </button>
      </div>
    </>
  );
}

type HarvestProps = {
  s: Sector;
  index: number;
  colonies: Colony[];
  home: string | null;
  setHome: (depot: string | null) => void;
  choose: (i: number) => void;
  launch: () => void;
  lure: () => void;
  stop: () => void;
  track: () => void;
  overview: () => void;
};
export function Harvest({
  s,
  index,
  colonies,
  home,
  setHome,
  choose,
  launch,
  lure,
  stop,
  track,
  overview,
}: HarvestProps) {
  const f = s.fields[index],
    r = f.run;
  const total = s.fields.reduce((sum, f) => sum + f.delivered, 0);
  const active = s.fields.filter((f) => !!f.run);
  const hold = r ? holdReason(s, r) : '';
  const depot = depotLabel(r ? r.home : home);
  return (
    <section className="industry">
      <div className="metrics">
        <div>
          <small>Stockpile</small>
          <strong>{tons(total)}</strong>
        </div>
        <div>
          <small>Fleet</small>
          <strong>{pad(active.length)} / 05</strong>
        </div>
      </div>
      {total > 0 && (
        <details className="inventory">
          <summary>Stockpile by mineral</summary>
          {[...new Set(s.fields.map((f) => f.ore.mineral))].map((mineral) => (
            <div key={mineral} className="reserve">
              {mineral}
              <span>
                {tons(
                  s.fields
                    .filter((f) => f.ore.mineral === mineral)
                    .reduce((total, f) => total + f.delivered, 0),
                )}
              </span>
            </div>
          ))}
        </details>
      )}
      {s.recovered + s.destroyed > 0 && (
        <p className="sorties">
          Rescues {pad(s.recovered)} · Rigs lost {pad(s.destroyed)}
        </p>
      )}
      <label>
        Mineral deposit
        <select
          aria-label="Mineral deposit"
          value={index}
          onChange={(e) => choose(Number(e.target.value))}
        >
          {s.fields.map(({ ore, run }, i) => (
            <option key={i} value={i}>
              {pad(i + 1)} · {ore.mineral} · {ore.grade}% {run ? ' / active' : ''}
            </option>
          ))}
        </select>
      </label>
      <div className="reserve">
        <span>{tons(left(f))} left</span>
        <span>{tons(f.delivered)} delivered</span>
      </div>
      <div className="progress">
        <div style={{ width: (100 * left(f)) / reserve(f.ore) + '%', background: f.ore.color }} />
      </div>
      {!r ? (
        <>
          <label>
            Supply depot
            <select
              aria-label="Supply depot"
              value={home ?? ''}
              onChange={(e) => setHome(e.target.value || null)}
            >
              <option value="">Survey relay</option>
              {colonies.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            The crew will haul up to 12 t per trip and repeat until recalled or the deposit runs
            out.
          </p>
          <button className="cta" disabled={!left(f)} onClick={launch}>
            <Truck />
            {left(f) ? 'Deploy harvester' : 'Deposit depleted'}
            <ChevronRight />
          </button>
        </>
      ) : (
        <>
          <div className="run">
            <div>
              <strong>H–{pad(index + 1)}</strong>
              <b className={hold ? 'high' : ''}>{hold || (r.recall ? 'Recalling' : r.leg)}</b>
            </div>
            <p>
              {depot} · {Math.round(r.road.length)} m route
            </p>
            <div className="reserve">
              <span>Cargo</span>
              <span>{tons(r.cargo)} / 12 t</span>
            </div>
            <div className="progress">
              <div style={{ width: (100 * r.cargo) / capacityKg + '%' }} />
            </div>
            {hold && <p>Drive and drill locked. Crew will resume when clear.</p>}
            <div className="runControls">
              <button onClick={track}>
                <Focus />
                Follow
              </button>
              <button onClick={stop} disabled={r.recall}>
                <RotateCcw />
                {r.recall ? 'Returning' : 'Recall'}
              </button>
            </div>
            {!r.recall && r.leg !== 'Unloading' && s.weather < 0 && (
              <>
                <button
                  className="rescueDrill"
                  onClick={lure}
                  title="Start a live rescue. Missed launches cost the rig and cargo."
                >
                  <TriangleAlert />
                  Lure sandworm
                </button>
                <p>Live rescue · Rig and cargo at risk.</p>
              </>
            )}
          </div>
        </>
      )}
      {!!active.length && (
        <>
          <div className="minor">
            <small>Supply routes</small>
            <button onClick={overview}>View network</button>
          </div>
          {s.fields.map(
            ({ run, ore }, i) =>
              run && (
                <button
                  className="routeRow"
                  aria-pressed={i === index}
                  key={i}
                  onClick={() => choose(i)}
                >
                  <Truck style={{ color: ore.color }} />
                  <span>
                    {ore.mineral} · {pad(i + 1)}
                    <small>{depotLabel(run.home)}</small>
                  </span>
                  <b>{holdReason(s, run) || run.leg}</b>
                </button>
              ),
          )}
        </>
      )}
    </section>
  );
}
export function Signals({
  drill,
  s,
  trigger,
  clear,
  track,
  lure,
}: {
  s: Sector;
  drill: () => void;
  trigger: () => void;
  clear: () => void;
  track: () => void;
  lure: () => void;
}) {
  const c = contact(s),
    event = storm(s);
  const fleet = s.fields.flatMap((f) => (f.run ? [position(f.run)] : []));
  const range = Math.min(...(fleet.length ? fleet : [relay]).map((p) => distance(c, p)));
  const active = s.weather >= 0;
  return (
    <section className="signals">
      <div className="minor">
        <small>Atmosphere</small>
        <Wind />
      </div>
      <h2 className={active ? 'high' : ''}>{event.label}</h2>
      <div className="metrics">
        <div>
          <small>Wind</small>
          <strong>{Math.round(28 + event.strength * 72 + event.impact * 168)} km/h</strong>
        </div>
        <div>
          <small>{!active ? 'Storm in' : s.weather < 15 ? 'Hold in' : 'Clear in'}</small>
          <strong>{event.seconds} s</strong>
        </div>
      </div>
      <p>
        {event.hold
          ? 'Fleet sheltering. All loads secured.'
          : active
            ? 'The storm front crosses the sector from the north.'
            : 'Storms halt all haulers during peak winds.'}
      </p>
      <button className="outline" onClick={active ? clear : trigger}>
        {active ? <RotateCcw /> : <Cloudy />}
        {active ? 'Clear storm' : 'Simulate storm'}
      </button>
      <div className="minor">
        <small>Seismic array</small>
        <Radio />
      </div>
      <h2>{c.amplitude ? 'Dune leviathan' : 'Listening'}</h2>
      <Wave sector={s} />
      <p>
        {c.amplitude
          ? c.depth +
            ' m deep · ' +
            Math.round(range) +
            ' m from ' +
            (fleet.length ? 'nearest rig' : 'relay')
          : 'Send a pulse to draw a burrower toward the drilling field.'}
      </p>
      {c.amplitude > 0 && <p>Crews cut their engines within 110 m of a contact.</p>}
      <button className="cta" onClick={c.amplitude ? track : lure}>
        {c.amplitude ? <Crosshair /> : <Drill />}
        {c.amplitude ? 'Track creature' : 'Send seismic pulse'}
        <ChevronRight />
      </button>
      <button className="rescueDrill" onClick={drill}>
        <Plane />
        Rescue drill
      </button>
    </section>
  );
}
