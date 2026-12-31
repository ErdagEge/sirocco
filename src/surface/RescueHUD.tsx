import {
  ArrowUpRight,
  Crosshair,
  Orbit,
  Plane,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Scan,
  ShieldCheck,
  Siren,
  TriangleAlert,
  X,
} from 'lucide-react';
import { depotLabel, tons } from './operations';
import { pad, sites } from '../model';
import {
  autoLaunch,
  autoRescue,
  dispatch,
  flightPlan,
  launchDeadline,
  missEnd,
  rescueEnd,
  strike,
} from './rescue';
import type { useSector } from './useSector';
import './rescue.css';

type Props = {
  controls: ReturnType<typeof useSector>;
  wide: boolean;
  toggle: () => void;
  close: () => void;
  leave: () => void;
};
export default function RescueHUD({ controls, wide, toggle, close, leave }: Props) {
  const { sector: s, act, paused, pause, drill, exercise } = controls;
  const m = s.incident,
    report = s.report;
  const name = sites[s.site].name;
  if (!m) {
    if (!report) return null;
    const { saved, cargo, home, index } = report;
    return (
      <div className="rescue end">
        <section className="incidentCard" aria-label="Mission report">
          <small>
            {saved ? <ShieldCheck /> : <TriangleAlert />}
            {drill ? 'Drill report' : 'Mission report'} &nbsp; / &nbsp; {name}
          </small>
          <h2>{saved ? 'Rig recovered' : 'Rig lost'}</h2>
          <p>
            {saved
              ? 'Carryall Kestrel delivered H–' + pad(index + 1) + ' to ' + depotLabel(home) + '.'
              : 'The sandworm struck H–' +
                pad(index + 1) +
                ' before a carryall could lift it clear.'}
          </p>
          <div className="responseData">
            <span>{saved ? 'Cargo secured' : 'Cargo lost'}</span>
            <strong>
              {tons(cargo)} · {s.fields[index].ore.mineral}
            </strong>
          </div>
          <p>
            {drill
              ? 'This exercise leaves your fleet and stockpile unchanged.'
              : saved
                ? 'The shipment is in your stockpile. The rig is ready for another route.'
                : 'The cargo was lost. Deploy a replacement from Harvest.'}
          </p>
          <button className="cta" onClick={close} autoFocus>
            Return to operations <ArrowUpRight />
          </button>
          {drill && (
            <button className="retry" onClick={exercise}>
              <RotateCcw />
              Repeat drill
            </button>
          )}
        </section>
      </div>
    );
  }
  const plan = flightPlan(s);
  const { t, air, success } = plan;
  const r = s.fields[m.index].run!;
  const canSend = !success && t <= launchDeadline;
  const countdown = Math.max(0, (canSend ? launchDeadline : strike) - t);
  const remaining = success ? rescueEnd - t : missEnd - t;
  const title = !success
    ? t < 2
      ? 'Seismic surge'
      : t < 15
        ? 'Sandworm breach'
        : t < strike
          ? 'Direct strike'
          : 'Rig lost'
    : t >= 26
      ? 'Touchdown'
      : t >= 23.8
        ? 'Final approach'
        : t >= 18.9
          ? 'Returning to base'
          : air < 3.72
            ? 'Carryall inbound'
            : air < 5.05
              ? 'Hooking on'
              : air < 7.65
                ? 'Lifting clear'
                : 'Rig airborne';
  const hint = !success
    ? canSend
      ? 'Launch now to lift the harvester before impact.'
      : t < strike
        ? 'Launch window closed. Impact imminent.'
        : 'The harvester signal has gone dark.'
    : air < 3.72
      ? 'Kestrel is closing on the distress beacon.'
      : air < 5.05
        ? 'Lowering the four-point harness.'
        : t < 18.9
          ? 'Load secured. Climbing above the strike zone.'
          : 'Returning to ' + depotLabel(r.home) + ' with ' + tons(r.cargo) + ' aboard.';
  const seconds = (v: number) => v.toFixed(1).padStart(4, '0') + ' s';
  const status = canSend
    ? 'Launch window'
    : success
      ? air < 5.05
        ? 'Lift in'
        : 'Return in'
      : t < strike
        ? 'Impact in'
        : 'Signal lost';
  return (
    <div className={'rescue ' + (success ? 'responding' : 'alerting')}>
      <div className="flightbar">
        {drill ? (
          <button onClick={close}>
            <X />
            Exit drill
          </button>
        ) : (
          <button onClick={leave}>
            <Orbit />
            Return to orbit
          </button>
        )}
        <small className="distress">
          <Siren />
          {drill ? 'Rescue drill' : 'Emergency response'} · {name}
        </small>
        <div className="angles">
          <button onClick={toggle} aria-pressed={wide}>
            {wide ? <Crosshair /> : <Scan />}
            {wide ? 'Flight camera' : 'Wide view'}
          </button>
          <button
            aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        </div>
      </div>
      <div className="rescueTitle">
        <small>
          <i />
          {drill ? 'Training' : 'Live'} &nbsp; / &nbsp; Harvester H–{pad(m.index + 1)}
        </small>
        <h1 aria-live="polite">{paused ? 'Paused' : title}</h1>
        <div className="track">
          <span style={{ width: (100 * t) / (success ? rescueEnd : missEnd) + '%' }} />
        </div>
        <small>
          Khepri &nbsp; / &nbsp; {s.fields[m.index].ore.mineral} &nbsp; + &nbsp; {tons(r.cargo)}
        </small>
      </div>
      <aside className="incidentCard" aria-label="Emergency rescue">
        <small>
          {success ? <Plane /> : <Radar />}
          {success ? 'Kestrel · CA–01' : 'Sandworm detected'}
        </small>
        <div className="responseData">
          <span>{status}</span>
          <strong>
            {success
              ? seconds(air < 5.05 ? 5.05 - air : remaining)
              : t < strike
                ? seconds(countdown)
                : '—'}
          </strong>
        </div>
        <p>{hint}</p>
        {canSend ? (
          <>
            <button
              className="cta"
              autoFocus
              onClick={() => {
                act(dispatch);
                pause(false);
              }}
            >
              Dispatch carryall <Plane />
            </button>
            <label className="automatic">
              <input type="checkbox" checked={m.automatic} onChange={() => act(autoRescue)} />
              Auto-dispatch {m.automatic ? 'in ' + seconds(Math.max(0, autoLaunch - t)) : ''}
            </label>
          </>
        ) : (
          <div className="responseData">
            <span>{success ? 'Altitude' : 'Contact'}</span>
            <strong>{success ? Math.round(plan.altitude) + ' m' : 'Critical'}</strong>
          </div>
        )}
        {controls.failed && !drill && (
          <p role="alert">Storage unavailable. This mission cannot be saved.</p>
        )}
      </aside>
    </div>
  );
}
