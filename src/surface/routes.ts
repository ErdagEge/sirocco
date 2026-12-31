import { distance, elevation, relay, type Colony, type Location } from './terrain.ts';
import { clamp } from '../model.ts';

export type Road = { points: Location[]; marks: number[]; length: number; depot?: Location };

const mix = (a: Location, b: Location, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
});
function measure(points: Location[]): Road {
  const marks = [0];
  for (let i = 1; i < points.length; i++)
    marks.push(marks[i - 1] + distance(points[i], points[i - 1]));
  return { points, marks, length: marks[marks.length - 1] };
}

export function along(road: Road, meters: number) {
  const d = clamp(meters, 0, road.length);
  let a = 0,
    b = road.points.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (road.marks[m] <= d) a = m;
    else b = m;
  }
  return mix(
    road.points[a],
    road.points[b],
    (d - road.marks[a]) / (road.marks[b] - road.marks[a] || 1),
  );
}

// A* over the local height field. Horizontal distance is a lower bound on cost.
// Prefer shallow traverses and leave clearance around other settlements.
export function planRoad(site: number, origin: Location, goal: Location, colonies: Colony[]) {
  const cell = 21;
  const key = (p: Location) => Math.round(p.x / cell) + Math.round(p.z / cell) * 256;
  const end = key(goal);
  type Step = Location & { cost: number; score: number; y: number; previous?: Step };
  const open = new Map<number, Step>();
  const closed = new Set<number>();
  const heights = new Map<number, number>();
  const obstacles = [relay, ...colonies].filter((c) => distance(c, origin) > 1);
  open.set(key(origin), { ...origin, cost: 0, score: 0, y: elevation(site, origin) });
  let last: Step | undefined;
  while (open.size) {
    let best: Step | undefined;
    for (const p of open.values()) if (!best || p.score < best.score) best = p;
    if (!best) break;
    const id = key(best);
    if (id === end) {
      last = best;
      break;
    }
    open.delete(id);
    closed.add(id);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const next = id + i + j * 256;
        if (closed.has(next)) continue;
        const p =
          next === end
            ? goal
            : {
                x: (Math.round(best.x / cell) + i) * cell,
                z: (Math.round(best.z / cell) + j) * cell,
              };
        if (Math.hypot(p.x, p.z) > 1010) continue;
        const y = heights.get(next) ?? elevation(site, p);
        heights.set(next, y);
        const step = distance(p, best),
          rise = Math.abs(best.y - y);
        const blocked = obstacles.some((c) => distance(c, p) < (c === relay ? 92 : 60));
        const cost =
          best.cost +
          step +
          rise * 0.75 +
          Math.max(0, rise - 0.32 * step) * 8 +
          (blocked ? 2500 : 0);
        if ((open.get(next)?.cost ?? Infinity) <= cost) continue;
        open.set(next, {
          x: p.x,
          z: p.z,
          cost,
          score: cost + distance(p, goal),
          y,
          previous: best,
        });
      }
  }
  const controls: Location[] = [];
  for (let p = last; p; p = p.previous) controls.unshift({ x: p.x, z: p.z });
  if (controls.length < 2) controls.push(origin, goal);
  // Round the corners and keep the crawler outside the depot walls.
  const path = [origin];
  for (let i = 1; i < controls.length; i++) {
    path.push(mix(controls[i - 1], controls[i], 0.24), mix(controls[i - 1], controls[i], 0.76));
  }
  path.push(goal);
  const road = measure(path);
  const dock = Math.min(road.length * 0.66, distance(origin, relay) < 1 ? 92 : 52);
  return {
    ...measure([along(road, dock), ...path.filter((_, i) => road.marks[i] > dock + 0.01)]),
    depot: origin,
  };
}
