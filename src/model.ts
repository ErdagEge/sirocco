// Khepri's coordinate system uses east-positive longitudes and a 24-hour solar day.
export interface Point {
  lat: number;
  lon: number;
}
export interface Camera extends Point {
  zoom: number;
}
export interface Site extends Point {
  name: string;
  type: string;
  altitude: number;
  temperature: number;
  wind: number;
  text: string;
  note: string;
}
export const sites: Site[] = [
  {
    name: 'Aster Ridge',
    lat: 14.62,
    lon: 22.48,
    type: 'Highland relay',
    altitude: 2390,
    temperature: 41,
    wind: 32,
    text: 'A single relay stands on the eastern edge of the escarpment. Its antenna clears the dust layer by just forty meters at midday. From here the survey team can reach both hemispheres in one orbital pass.',
    note: 'Aster Ridge relay acquired the orbital signal.',
  },
  {
    name: 'The Ochre Sea',
    lat: 32.13,
    lon: -36.7,
    type: 'Dune field',
    altitude: 318,
    temperature: 57,
    wind: 46,
    text: 'Parallel crests run for hundreds of kilometers across the northern basin. At dusk the shadows reveal a second, older set of dunes buried beneath the moving sand.',
    note: 'Northern dune contours added to the surface atlas.',
  },
  {
    name: 'Cinder Rift',
    lat: -17.28,
    lon: -23.84,
    type: 'Fault canyon',
    altitude: -740,
    temperature: 39,
    wind: 18,
    text: 'A narrow bridge spans the only surveyed crossing of the rift. Direct sunlight reaches the canyon floor for eleven minutes each day, leaving a cool corridor through the equatorial rock.',
    note: 'Cinder Rift crossing confirmed by optical survey.',
  },
  {
    name: 'Pale Reach',
    lat: -33.91,
    lon: 51.3,
    type: 'Salt basin',
    altitude: -184,
    temperature: 49,
    wind: 27,
    text: 'Hexagonal plates of salt cover the remains of an inland sea. The bright surface provides a reference for calibrating the orbiter’s cameras during each southern pass.',
    note: 'Pale Reach reflectance reference recorded.',
  },
  {
    name: 'Vesper Array',
    lat: 26.8,
    lon: 129.08,
    type: 'Listening post',
    altitude: 1104,
    temperature: 37,
    wind: 16,
    text: 'Three radio dishes sit in the wind shadow of a basalt plateau. At local midnight the array turns away from the sun to listen for the faint beacons of the outer survey fleet.',
    note: 'Vesper Array completed its first deep-space scan.',
  },
  {
    name: 'Obsidian Spires',
    lat: -19.32,
    lon: -133.61,
    type: 'Volcanic field',
    altitude: 1687,
    temperature: 45,
    wind: 54,
    text: 'Black volcanic remnants rise above a belt of shifting sand. Pilots use the tallest pair as a navigation fix when airborne dust obscures the surrounding plain.',
    note: 'Obsidian Spires landmarks entered in the navigation record.',
  },
];
export const home: Camera = { lat: 5, lon: 0, zoom: 1 };
export const day = 86400;
export const initialTime = 184 * day + 15 * 3600 + 48 * 60 + 12;
export const rad = Math.PI / 180;
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
export const pad = (n: number, width = 2) => String(Math.floor(n)).padStart(width, '0');
export const clock = (seconds: number) =>
  [(seconds / 3600) % 24, (seconds / 60) % 60, seconds % 60].map((v) => pad(v)).join(':');
export const coords = ({ lat, lon }: Point) =>
  Math.abs(lat).toFixed(2) +
  '° ' +
  (lat < 0 ? 'S' : 'N') +
  '   ' +
  Math.abs(lon).toFixed(2) +
  '° ' +
  (lon < 0 ? 'W' : 'E');
export const sunAt = (time: number): Point => ({ lat: 21, lon: 180 - ((time % day) * 360) / day });
// x points right, y up, z toward the camera. The same transform drives the shader and HTML pins.
export function project(location: Point, view: Point) {
  const delta = (location.lon - view.lon) * rad;
  const p = location.lat * rad,
    a = view.lat * rad;
  const y = Math.sin(p),
    z = Math.cos(delta) * Math.cos(p);
  return {
    x: Math.sin(delta) * Math.cos(p),
    y: y * Math.cos(a) - z * Math.sin(a),
    z: y * Math.sin(a) + z * Math.cos(a),
  };
}
export function focus(site: Point): Camera {
  return { lat: site.lat - 5, lon: wrap(site.lon - 13), zoom: 1.08 };
}
export function telemetry(site: Site, time: number) {
  const local = (time + site.lon * 240 + day) % day;
  const insolation = project(sunAt(time), site).z;
  return {
    local,
    daylit: insolation > 0,
    temperature: Math.round(site.temperature + 15 * Math.cos(((local / 3600 - 14) * Math.PI) / 12)),
    wind: Math.round(site.wind + 6 * Math.sin((4 * Math.PI * local) / day)),
  };
}
