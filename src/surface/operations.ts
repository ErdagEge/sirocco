import { clamp, sites } from '../model.ts';
import {
  deposits,
  distance,
  relay,
  type Colony,
  type Deposit,
  type Location,
  type Survey,
} from './terrain.ts';
import {
  advanceRescue,
  breach,
  intercept,
  loadMission,
  type Mission,
  type Report,
} from './rescue.ts';
import { along, planRoad, type Road } from './routes.ts';

export const capacityKg = 12000;
export const reserve = (ore: Deposit) => ore.radius * ore.grade * 120;
export const tons = (kg: number) => (kg / 1000).toFixed(1) + ' t';
export const depotLabel = (name: string | null) => name ?? 'Survey relay';
type Leg = 'Outbound' | 'Extracting' | 'Inbound' | 'Unloading';
export type Run = {
  road: Road;
  home: string | null;
  leg: Leg;
  meters: number;
  cargo: number;
  recall: boolean;
  unload: number;
};
export type Field = { ore: Deposit; delivered: number; lost: number; run?: Run };
export type Sector = {
  site: number;
  time: number;
  weather: number;
  crossing: number;
  target: Location;
  fields: Field[];
  incident?: Mission;
  report?: Report;
  recovered: number;
  destroyed: number;
};
export const left = (field: Field) =>
  reserve(field.ore) - field.delivered - field.lost - (field.run?.cargo ?? 0);
export const position = (run: Run) => along(run.road, run.meters);
export const keyFor = (site: number) => 'sirocco.harvest.v1.' + sites[site].name;
export function newSector(site: number): Sector {
  return {
    site,
    time: 0,
    weather: -72,
    crossing: -9,
    target: { x: 0, z: 0 },
    fields: deposits(site).map((ore) => ({ ore, delivered: 0, lost: 0 })),
    recovered: 0,
    destroyed: 0,
  };
}

function route(site: number, home: string | null, ore: Deposit, colonies: Colony[]) {
  const origin = home === null ? relay : colonies.find((c) => c.name === home);
  return origin ? planRoad(site, origin, ore, colonies) : undefined;
}
function setRun(s: Sector, i: number, run: Run): Sector {
  return { ...s, fields: s.fields.map((f, n) => (n === i ? { ...f, run } : f)) };
}
export function deploy(s: Sector, i: number, home: string | null, survey: Survey) {
  const f = s.fields[i];
  if (s.incident || !survey.scanned || !f || f.run || left(f) <= 0) return s;
  const road = route(s.site, home, f.ore, survey.colonies);
  if (!road) return s;
  return setRun(s, i, {
    road,
    home,
    meters: 0,
    leg: 'Outbound',
    cargo: 0,
    recall: false,
    unload: 0,
  });
}
export function recall(s: Sector, i: number) {
  const run = s.fields[i]?.run;
  if (s.incident || !run) return s;
  return setRun(s, i, {
    ...run,
    recall: true,
    leg: run.leg === 'Unloading' ? 'Unloading' : 'Inbound',
  });
}
export function storm(s: Sector) {
  const t = s.weather;
  const strength = t < 0 ? 0 : Math.min(1, t / 3, (32 - t) / 6);
  const impact = clamp(Math.min((t - 11) / 6, (32 - t) / 7), 0, 1);
  return {
    strength,
    impact,
    front: -3100 + Math.max(0, t) * 178,
    hold: t >= 15 && t < 29,
    label:
      t < 0 ? 'Clear sky' : t < 15 ? 'Sandstorm inbound' : t < 26 ? 'Sandstorm' : 'Storm clearing',
    seconds: Math.ceil(t < 0 ? -t : t < 15 ? 15 - t : 32 - t),
  };
}

export function attract(s: Sector): Sector {
  // A rhythmic drill is a stronger lure than a moving engine.
  const field = s.fields.find((f) => f.run?.leg === 'Extracting') ?? s.fields.find((f) => f.run);
  return { ...s, crossing: 0, target: field ? { x: field.ore.x, z: field.ore.z } : { x: 0, z: 0 } };
}
export function contact(s: Sector, lag = 0) {
  const t = s.crossing - lag;
  const amplitude = clamp(Math.min(t / 3, (26 - t) / 3), 0, 1);
  const dt = t - 13;
  const angle = 0.32 + 0.73 * s.site; // fixed bearing during each pass
  const across = 56 * Math.sin(0.64 * dt) + dt * 6;
  const x = s.target.x + Math.cos(angle) * dt * 47 - Math.sin(angle) * across;
  const z = s.target.z + Math.sin(angle) * dt * 47 + Math.cos(angle) * across;
  return {
    x,
    z,
    amplitude,
    depth: Math.round(38 + 14 * Math.cos(t * 0.47) + 5 * Math.sin(t * 0.95)),
  };
}
export function holdReason(s: Sector, run: Run) {
  if (storm(s).hold) return 'Storm hold';
  const c = contact(s);
  if (c.amplitude > 0 && distance(c, position(run)) < 110) return 'Seismic hold';
  return '';
}
export function advance(s: Sector, dt: number): Sector {
  const time = s.time + dt;
  let weather = s.weather + dt,
    crossing = s.crossing + dt;
  if (weather >= 32) weather -= 114;
  // Weather keeps its original clock while the fleet yields to the rescue flight.
  if (s.incident) return advanceRescue({ ...s, time, weather }, dt);
  if (crossing >= 26) crossing -= 54;
  let now = { ...s, time, weather, crossing };
  if (s.crossing < 0 && crossing >= 0) now = { ...attract(now), crossing };
  if (s.crossing < 11.5 && crossing >= 11.5) {
    const event = intercept(now, contact(now));
    if (event.incident) return event;
  }
  const fields = s.fields.map((f) => {
    if (!f.run || holdReason(now, f.run)) return f;
    const r = { ...f.run };
    if (r.leg === 'Outbound') {
      r.meters = Math.min(r.road.length, r.meters + 34 * dt);
      if (r.meters === r.road.length) r.leg = 'Extracting';
    } else if (r.leg === 'Extracting') {
      r.cargo += Math.min(left(f), capacityKg - r.cargo, Math.round(dt * (800 + f.ore.grade * 23)));
      if (r.cargo >= capacityKg || r.cargo + f.delivered + f.lost >= reserve(f.ore))
        r.leg = 'Inbound';
    } else if (r.leg === 'Inbound') {
      r.meters = Math.max(0, r.meters - 29 * dt);
      if (!r.meters) r.leg = 'Unloading';
    } else {
      r.unload += dt;
      if (r.unload >= 2) {
        const delivered = f.delivered + r.cargo;
        return {
          ...f,
          delivered,
          run:
            r.recall || delivered + f.lost >= reserve(f.ore)
              ? undefined
              : { ...r, leg: 'Outbound' as const, cargo: 0, unload: 0 },
        };
      }
    }
    return { ...f, run: r };
  });
  return { ...now, fields };
}

export function readSector(site: number, survey: Survey): Sector {
  try {
    return restore(site, survey, localStorage.getItem(keyFor(site)));
  } catch {
    return newSector(site);
  }
}
export function serialize(s: Sector) {
  return JSON.stringify(s, (k, v) => (k === 'road' || k === 'ore' ? undefined : v));
}
export function restore(site: number, survey: Survey, raw: string | null): Sector {
  const empty = newSector(site);
  if (!raw || !survey.scanned) return empty;
  try {
    const data = JSON.parse(raw);
    if (data?.site !== site || !Array.isArray(data.fields)) return empty;
    const num = (v: unknown, min: number, max: number, fallback = 0) =>
      typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fallback;
    const fields = empty.fields.map((f, i) => {
      const item = data.fields[i];
      const delivered = Math.floor(num(item?.delivered, 0, reserve(f.ore)));
      const saved = item?.run;
      const lost = Math.floor(num(item?.lost, 0, reserve(f.ore) - delivered));
      const base = { ...f, delivered, lost };
      if (
        !saved ||
        !['Outbound', 'Extracting', 'Inbound', 'Unloading'].includes(saved.leg) ||
        delivered + lost === reserve(f.ore)
      )
        return base;
      const road = route(site, saved.home, f.ore, survey.colonies);
      if (!road) return base;
      const cargo = Math.floor(
        num(saved.cargo, 0, Math.min(capacityKg, reserve(f.ore) - delivered - lost)),
      );
      const meters =
        saved.leg === 'Extracting'
          ? road.length
          : saved.leg === 'Unloading'
            ? 0
            : num(saved.meters, 0, road.length);
      return {
        ...base,
        run: {
          home: saved.home,
          road,
          cargo,
          meters,
          leg: saved.leg,
          unload: num(saved.unload, 0, 2),
          recall: saved.recall === true,
        },
      };
    });
    const state: Sector = {
      site,
      fields,
      recovered: Math.floor(num(data.recovered, 0, 1e9)),
      destroyed: Math.floor(num(data.destroyed, 0, 1e9)),
      time: num(data.time, 0, 1e9),
      weather: num(data.weather, -82, 32, -72),
      crossing: num(data.crossing, -28, 26, -9),
      target: { x: num(data.target?.x, -940, 940), z: num(data.target?.z, -940, 940) },
    };
    const mission = loadMission(data.incident, state);
    if (mission) state.incident = mission;
    const report = data.report;
    if (
      !mission &&
      report &&
      Number.isInteger(report.index) &&
      fields[report.index] &&
      !fields[report.index].run &&
      typeof report.saved === 'boolean' &&
      Number.isInteger(report.cargo) &&
      report.cargo >= 0 &&
      report.cargo <= capacityKg &&
      (report.home === null || survey.colonies.some((c) => c.name === report.home))
    ) {
      state.report = {
        index: report.index,
        home: report.home,
        cargo: report.cargo,
        saved: report.saved,
      };
    }
    return state;
  } catch {
    return empty;
  }
}

// Recalculate clearances after a new building goes up, without resetting a load.
export function replan(s: Sector, colonies: Colony[]) {
  if (s.incident) return s;
  const fields = s.fields.map((f) => {
    const r = f.run;
    if (!r) return f;
    const road = route(s.site, r.home, f.ore, colonies);
    if (!road) return f;
    return { ...f, run: { ...r, road, meters: (r.meters / r.road.length) * road.length } };
  });
  return { ...s, fields };
}

// Exercises use the sector geometry, with a separate crew and inventory.
export function rescueDrill(site: number) {
  const sim = deploy(newSector(site), 0, null, { scanned: true, colonies: [] });
  const r = sim.fields[0].run!;
  r.leg = 'Extracting';
  r.meters = r.road.length;
  r.cargo = 8400;
  return breach(sim, 0);
}
