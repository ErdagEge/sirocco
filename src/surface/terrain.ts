import { clamp, sites } from '../model.ts';

export interface Location {
  x: number;
  z: number;
}
export interface Deposit extends Location {
  mineral: string;
  color: string;
  grade: number;
  depth: number;
  radius: number;
}
export interface Colony extends Location {
  name: string;
}
export interface Survey {
  scanned: boolean;
  colonies: Colony[];
}
export const relay = { x: -290, z: -160 };
export const extent = 940;
export const distance = (a: Location, b: Location) => Math.hypot(a.x - b.x, a.z - b.z);
const smooth = (x: number) => {
  const v = clamp(x, 0, 1);
  return v * v * (3 - 2 * v);
};
function hash(x: number, y: number) {
  let t = Math.imul(x, 15731) ^ Math.imul(y, 789221);
  t = Math.imul(t ^ (t >>> 16), 0x45d9f3b);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j);
  return (
    (1 - v) * ((1 - u) * hash(i, j) + u * hash(i + 1, j)) +
    v * ((1 - u) * hash(i, j + 1) + u * hash(i + 1, j))
  );
}
function fractal(x: number, z: number, n: number) {
  let sum = 0,
    gain = 0.55;
  for (let k = 0; k < n; k++) {
    sum += gain * noise(x, z);
    const t = 1.86 * x - 0.92 * z;
    z = 0.92 * x + 1.86 * z;
    x = t;
    gain *= 0.5;
  }
  return sum;
}
const profiles = [
  // dune amplitude, rock relief, background mountains, regional pigment
  [1, 1, 1, 0],
  [1.8, 0.13, 0.53, 0.1],
  [0.62, 1.45, 1.2, -0.12],
  [0.17, 0.24, 0.6, 0.235],
  [0.78, 0.82, 0.95, -0.08],
  [0.64, 1.8, 1.42, -0.24],
];
export function sample(site: number, x: number, z: number) {
  const [dunes, cliffs, range] = profiles[site];
  const u = x + 11317 * site + 432,
    v = z + 7531 * site + 2370;
  const r = Math.hypot(x, z);
  const warp = fractal(u / 440, v / 440, 3);
  // The sand sea has wide, aligned slip faces. Rockier regions break up the wind.
  const phase =
    site === 1
      ? u * 0.008 - v * 0.015 + fractal(u / 630, v / 710, 3) * 6
      : u * 0.011 - v * 0.019 + warp * 8 + noise(u / 720, v / 680) * 6;
  const crest = 1 - Math.abs(Math.sin(phase * 0.5));
  const ripples = Math.cos(0.73 * phase + 4 * noise(u / 115, v / 119));
  const sand = dunes * (crest ** 1.4 * 26 + warp * 38 + 3 * ripples + 1.9 * noise(u / 26, v / 26));
  const ridge = fractal(u / 460 + 2, v / 500, 5);
  const edge = site === 2 ? smooth((Math.abs(x + 90 * Math.sin(z / 290)) - 280) / 190) * 0.45 : 0;
  const gate =
    smooth((r - 445) / 470) *
    (1 - 0.96 * smooth(z / 370) * (1 - smooth((Math.abs(x) - 350) / 450)));
  const mass = smooth((ridge - 0.5 + edge) * 5.2) * gate;
  const rock = cliffs * (mass * (76 + ridge * 78) + Math.floor(mass * 8) * 3);
  const far = smooth((r - 1300) / 2250);
  const peaks = far * range * (fractal(u / 1630, v / 1830, 6) ** 2 * 730 + ridge * 128);
  const rough = fractal(u / 84, v / 85, 4) - 0.47;
  const y = sand + rock + peaks + rough * (2 + mass * 39 + far * 86);
  return {
    y: y * (0.35 + 0.65 * smooth(r / 210)) + 18 * (1 - smooth(r / 210)),
    rock: clamp(mass * 1.7 * cliffs + far * 0.92, 0, 1),
    shade: profiles[site][3] + rough * 0.11,
  };
}
export const elevation = (site: number, p: Location) => sample(site, p.x, p.z).y;
export function slope(site: number, p: Location) {
  const y = elevation(site, p);
  let grade = 0;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const point = { x: p.x + Math.cos(a) * 34, z: p.z + Math.sin(a) * 34 };
    grade = Math.max(grade, Math.abs(elevation(site, point) - y) / 34);
  }
  return (Math.atan(grade) * 180) / Math.PI;
}
export function deposits(site: number): Deposit[] {
  const minerals = [
    ['Aurelite', '#ffce69'],
    ['Cobalt', '#8fd6ff'],
    ['Ferrite', '#ff9168'],
    ['Silica', '#ace6ba'],
  ];
  const anchors = [
    [165, 35],
    [-405, 198],
    [-40, -400],
    [425, -280],
    [-70, 345],
  ];
  return anchors.map(([x, z], i) => {
    const [mineral, color] = minerals[(i + site) % 4];
    const px = x + Math.round(92 * (hash(i + 4, site + 8) - 0.5)),
      pz = z + Math.round(90 * (hash(i + 8, site + 4) - 0.5));
    const density = fractal(px / 175 + site * 34, pz / 187, 4);
    return {
      x: px,
      z: pz,
      mineral,
      color,
      grade: Math.round(24 + 70 * density),
      depth: Math.round(6 + hash(site + 11, i + 3) * 83),
      radius: Math.round(27 + density * 40),
    };
  });
}
export function assess(site: number, p: Location, colonies: Colony[]) {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || Math.hypot(p.x, p.z) > extent)
    return 'Outside the 940 m survey radius';
  if (distance(p, relay) < 116) return 'Too close to the survey relay';
  if (colonies.some((c) => distance(p, c) < 112)) return 'Keep settlements at least 112 m apart';
  if (deposits(site).some((d) => distance(p, d) < d.radius + 47))
    return 'Move clear of the mineral reserve';
  if (slope(site, p) > 16) return 'Slope exceeds 16°';
  return '';
}
export function suggest(site: number, colonies: Colony[], target: Location) {
  let best: Location | undefined,
    min = Infinity;
  for (let i = -12; i <= 12; i++)
    for (let j = -12; j <= 12; j++) {
      const p = { x: i * 67, z: j * 67 };
      if (assess(site, p, colonies)) continue;
      const cost = distance(p, target) + slope(site, p) * 5 + 0.08 * Math.hypot(p.x, p.z);
      if (cost < min) {
        min = cost;
        best = p;
      }
    }
  return best;
}

export const capacity = 12;
export function parseSurvey(site: number, json: string | null): Survey {
  const empty = { scanned: false, colonies: [] };
  if (!json) return empty;
  try {
    const data = JSON.parse(json);
    if (data?.scanned !== true || !Array.isArray(data.colonies)) return empty;
    const colonies: Colony[] = [];
    for (const item of data.colonies) {
      if (colonies.length >= capacity) break;
      if (typeof item?.name !== 'string') continue;
      const name = item.name.trim().slice(0, 28).trim();
      if (!name || colonies.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
      if (!assess(site, item, colonies)) colonies.push({ x: item.x, z: item.z, name });
    }
    return { scanned: true, colonies };
  } catch {
    return empty;
  }
}
export function readSurvey(site: number): Survey {
  try {
    return parseSurvey(site, localStorage.getItem(storageKey(site)));
  } catch {
    return { scanned: false, colonies: [] };
  }
}
export const storageKey = (site: number) => 'sirocco.v2.' + sites[site].name;
