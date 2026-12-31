import { clamp } from '../model.ts';
import { distance, elevation, type Location } from './terrain.ts';
import type { Sector, Run } from './operations.ts';
import { along } from './routes.ts';

export const launchDeadline = 11,
  autoLaunch = 8,
  strike = 18,
  touchdown = 26,
  rescueEnd = 28,
  missEnd = 23;
export type Mission = {
  index: number;
  elapsed: number;
  launched: number | null;
  automatic: boolean;
};
export type Report = { index: number; cargo: number; saved: boolean; home: string | null };
export const ease = (t: number, a: number, b: number) => {
  const v = clamp((t - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};

export function breach(s: Sector, index: number): Sector {
  const run = s.fields[index]?.run;
  if (!run || run.recall || run.leg === 'Unloading' || s.incident || s.weather >= 0) return s;
  return {
    ...s,
    report: undefined,
    incident: { index, elapsed: 0, launched: null, automatic: true },
  };
}
export function dispatch(s: Sector): Sector {
  const m = s.incident;
  return !m || m.launched !== null || m.elapsed > launchDeadline
    ? s
    : { ...s, incident: { ...m, launched: m.elapsed } };
}
export function autoRescue(s: Sector): Sector {
  const m = s.incident;
  if (!m || m.launched !== null || m.elapsed > launchDeadline) return s;
  const change = { ...s, incident: { ...m, automatic: !m.automatic } };
  return !m.automatic && m.elapsed >= autoLaunch ? dispatch(change) : change;
}

// A loaded rig vibrating directly above a passing animal can turn a hold into a breach.
export function intercept(s: Sector, signal: Location): Sector {
  const index = s.fields.findIndex(
    ({ run: r }) =>
      r &&
      !r.recall &&
      (r.leg === 'Extracting' || r.leg === 'Inbound') &&
      r.cargo > 0 &&
      distance(along(r.road, r.meters), signal) < 135,
  );
  return index < 0 ? s : breach(s, index);
}
export function advanceRescue(s: Sector, dt: number): Sector {
  const m = s.incident!;
  const elapsed = m.elapsed + dt;
  const launched = m.launched ?? (m.automatic && elapsed >= autoLaunch ? autoLaunch : null);
  const saved = launched !== null;
  if (elapsed < (saved ? rescueEnd : missEnd))
    return { ...s, incident: { ...m, launched, elapsed } };
  const { index } = m;
  const f = s.fields[index],
    r = f.run!;
  const report = { index, home: r.home, cargo: r.cargo, saved };
  const stock = saved
    ? { ...f, delivered: f.delivered + r.cargo, run: undefined }
    : { ...f, lost: f.lost + r.cargo, run: undefined };
  return {
    ...s,
    crossing: -28,
    incident: undefined,
    report,
    recovered: s.recovered + Number(saved),
    destroyed: s.destroyed + Number(!saved),
    fields: s.fields.map((v, i) => (i === index ? stock : v)),
  };
}

export function heading(r: Run) {
  const a = along(r.road, r.meters - 13),
    b = along(r.road, r.meters + 13);
  const turn =
    r.leg === 'Unloading'
      ? 1 + Math.min(1, r.unload / 2)
      : r.leg === 'Inbound'
        ? Math.min(1, (r.road.length - r.meters) / Math.min(32, r.road.length))
        : 0;
  return Math.atan2(b.x - a.x, b.z - a.z) + turn * Math.PI;
}
// The flight path is shared by the aircraft, suspended payload, camera and fallback map.
export function flightPlan(s: Sector) {
  const m = s.incident!;
  const r = s.fields[m.index].run!;
  const p = along(r.road, r.meters),
    dock = r.road.points[0];
  const base = elevation(s.site, p);
  const t = m.elapsed,
    air = m.launched === null ? -1 : t - m.launched;
  const inbound = 1 - ease(air, 0, 4.25);
  const lift = ease(air, 5.05, 7.65);
  const transfer = ease(t, 18.9, 24.45);
  const descent = ease(t, 23.8, touchdown);
  const release = ease(t, touchdown, 28);
  const away = lift * (1 - transfer);
  const arc = Math.sin(Math.PI * transfer);
  const x = p.x + (dock.x - p.x) * transfer + 82 * away + 320 * inbound + 135 * release;
  const z = p.z + (dock.z - p.z) * transfer + 47 * away + 64 * inbound + arc * 115 - 90 * release;
  const ground = base + (elevation(s.site, dock) - base) * transfer;
  const routeClearance = Math.max(0, elevation(s.site, { x, z }) - ground);
  const height =
    ground +
    42 +
    148 * inbound +
    lift * (1 - descent) * (95 + arc * 61) +
    routeClearance +
    110 * release;
  const raised = air >= 5.05 && t < touchdown;
  const rig = raised
    ? { x, z, y: height - 42 }
    : t >= touchdown
      ? { ...dock, y: ground }
      : { ...p, y: base };
  const success = m.launched !== null;
  const destroyed = !success && t >= strike;
  const hoist = ease(air, 3.72, 5.05) * (1 - ease(t, 26, 27));
  // Approach parallel to the stopped rig. Both swivel together once secured.
  const yaw = heading(r);
  const offset = -0.6 - yaw - Math.round((-0.6 - yaw) / Math.PI) * Math.PI;
  const flightYaw =
    -0.6 - 0.4 * inbound - 0.44 * transfer + release * 2 - offset * (1 - lift) * (1 - inbound);
  const rigYaw = yaw + lift * offset - 0.44 * transfer;
  return {
    p,
    dock,
    base,
    t,
    air,
    flightYaw,
    rigYaw,
    inbound,
    lift,
    transfer,
    descent,
    release,
    arc,
    craft: { x, z, y: height },
    rig,
    raised,
    hoist,
    destroyed,
    success,
    altitude: Math.max(0, height - ground - routeClearance),
  };
}

export type Plan = ReturnType<typeof flightPlan>;
export function loadMission(value: unknown, s: Sector): Mission | undefined {
  if (!value || typeof value !== 'object') return;
  const { index, elapsed, launched, automatic } = value as Mission;
  if (
    !Number.isInteger(index) ||
    !s.fields[index]?.run ||
    !Number.isFinite(elapsed) ||
    elapsed < 0 ||
    elapsed >= (launched === null ? missEnd : rescueEnd) ||
    typeof automatic !== 'boolean'
  )
    return;
  if (
    launched !== null &&
    (!Number.isFinite(launched) || launched < 0 || launched > launchDeadline || launched > elapsed)
  )
    return;
  if (automatic && launched === null && elapsed >= autoLaunch) return;
  return { index, elapsed, launched, automatic };
}
