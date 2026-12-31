import * as T from 'three';
import { clamp } from '../model';
import { makeTerrain, makeSky } from './landscape';
import { structures, lighting } from './structures';
import { extent, deposits, relay, type Location, type Colony, elevation, sample } from './terrain';

export type Frame = {
  flight: number;
  sweep: number;
  scanned: boolean;
  selected: number;
  colonies: Colony[];
  candidate?: Location;
  valid: boolean;
};
type View = Location & { pitch: number; yaw: number; distance: number };
const home: View = { x: 0, z: 0, pitch: 0.17, yaw: 0, distance: 1010 };
const easePitch = (a: number) => clamp((a - 0.2) / 1.2, 0, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);
const dispose = (o: T.Object3D) =>
  o.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      obj.geometry.dispose();
      obj.material.dispose();
    }
  });

export function createEngine(canvas: HTMLCanvasElement, site: number, labels: HTMLDivElement) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!context) return mapEngine(canvas, site, labels);
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xd77e44, 0.00031);
  const camera = new T.PerspectiveCamera(47, 1, 1.5, 49000);
  const land = makeTerrain(site);
  const u = land.material.uniforms;
  const sky = makeSky();
  scene.add(land, sky, ...lighting());
  const ray = new T.Raycaster();
  let layout: T.Group | undefined;
  let bases: Colony[] | undefined;
  let view = { ...home };
  let frame: Frame;
  let width = 0,
    height = 0;
  let tween = 0;
  function render() {
    if (!frame) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (width !== w || height !== h) {
      width = w;
      height = h;
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    if (frame.colonies !== bases) {
      bases = frame.colonies;
      if (layout) {
        scene.remove(layout);
        dispose(layout);
      }
      layout = structures(site, bases);
      scene.add(layout);
      const list = [relay, ...bases];
      u.bases.value.forEach((v: T.Vector3, i: number) =>
        list[i] ? v.set(list[i].x, list[i].z, i === 0 ? 65 : 36) : v.set(0, 0, 0),
      );
    }
    const { x, z, pitch, yaw, distance } = view;
    // A radial descent, followed by a shallow bank into the survey pass.
    const t = 1 - smooth(frame.flight);
    const d = distance * Math.pow(11, t);
    const angle = pitch + (1.46 - pitch) * t;
    const heading = yaw - 0.54 * t + (w / h < 0.85 ? 0.34 * (1 - easePitch(angle)) : 0);
    const horizontal = d * Math.cos(angle);
    const base = elevation(site, view);
    camera.position.set(
      x + horizontal * Math.sin(heading),
      base + 22 + d * Math.sin(angle),
      z + horizontal * Math.cos(heading),
    );
    camera.position.y = Math.max(
      camera.position.y,
      elevation(site, { x: camera.position.x, z: camera.position.z }) + 38,
    );
    camera.lookAt(x, base + 22, z);
    if (w / h < 0.85) camera.setViewOffset(w, h, 0, h * (0.065 + 0.06 * easePitch(angle)), w, h);
    else if (camera.view?.enabled) camera.clearViewOffset();
    camera.rotateZ(-0.11 * Math.sin(t * Math.PI));
    camera.updateMatrixWorld();
    u.sweep.value = frame.sweep;
    u.scanned.value = Number(frame.scanned);
    u.selected.value = frame.selected;
    u.build.value = Number(!!frame.candidate);
    if (frame.candidate) u.footprint.value.set(frame.candidate.x, frame.candidate.z, +frame.valid);
    renderer.render(scene, camera);
    updateLabels(labels, (p, height) => {
      const v = new T.Vector3(p.x, elevation(site, p) + height, p.z).project(camera);
      return v.z > 1 || v.z < 0 ? [-1, -1] : [(v.x + 1) * 0.5 * w, (1 - v.y) * 0.5 * h];
    });
  }
  const observer = new ResizeObserver(render);
  observer.observe(canvas);
  function goto(target: View) {
    cancelAnimationFrame(tween);
    const start = performance.now(),
      source = view;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function step(now: number) {
      const f = reduced ? 1 : smooth(clamp((now - start) / 620, 0, 1));
      const v = { ...source };
      for (const k of Object.keys(target) as (keyof View)[]) v[k] += (target[k] - source[k]) * f;
      view = v;
      render();
      if (f < 1) tween = requestAnimationFrame(step);
    }
    step(start);
  }
  return {
    flat: false,
    update(data: Frame) {
      frame = data;
      render();
    },
    rotate(dx: number, dy: number) {
      cancelAnimationFrame(tween);
      view = {
        ...view,
        yaw: view.yaw - dx * 0.006,
        pitch: clamp(view.pitch + dy * 0.005, 0.09, 1.57),
      };
      render();
    },
    zoom(factor: number) {
      cancelAnimationFrame(tween);
      view = { ...view, distance: clamp(view.distance * factor, 180, 6800) };
      render();
    },
    focus(p: Location) {
      goto({ x: p.x, z: p.z, pitch: 0.51, yaw: 0, distance: 360 });
    },
    reset() {
      goto(home);
    },
    map() {
      goto({ ...home, pitch: 1.569, distance: Math.min(6800, 2150 / Math.min(1, camera.aspect)) });
    },
    pick(x: number, y: number) {
      ray.setFromCamera(new T.Vector2((2 * x) / width - 1, 1 - (2 * y) / height), camera);
      const hit = ray.intersectObject(land, false)[0];
      return hit ? { x: Math.round(hit.point.x), z: Math.round(hit.point.z) } : undefined;
    },
    destroy() {
      cancelAnimationFrame(tween);
      observer.disconnect();
      dispose(scene);
      renderer.dispose();
    },
  };
}

// A crowded map always prioritizes the build preview and settlements. The full
// inventory stays available in the operations panel, including offscreen points.
function updateLabels(
  element: HTMLElement,
  project: (point: Location, height: number) => number[],
) {
  const w = element.clientWidth,
    h = element.clientHeight;
  const occupied: DOMRect[] = [];
  const pins = Array.from(element.children) as HTMLElement[];
  const items = pins.map((pin) => {
    const ore = pin.classList.contains('orePin');
    const base = pin.classList.contains('basePin');
    const relay = pin.classList.contains('relayPin');
    const height = relay ? 130 : base ? 48 : 8;
    const [x, y] = project({ x: Number(pin.dataset.x), z: Number(pin.dataset.z) }, height);
    const rect = new DOMRect(
      x - pin.offsetWidth / 2,
      y - (ore ? pin.offsetHeight / 2 : pin.offsetHeight + 22),
      pin.offsetWidth,
      pin.offsetHeight,
    );
    return { pin, x, y, rect, priority: relay ? 3 : ore ? 2 : base ? 1 : 0 };
  });
  for (const { pin, x, y, rect } of items.sort((a, b) => a.priority - b.priority)) {
    const overlaps = occupied.some(
      (r) =>
        rect.left < r.right + 6 &&
        rect.right > r.left - 6 &&
        rect.top < r.bottom + 6 &&
        rect.bottom > r.top - 6,
    );
    const clipped = rect.left < 4 || rect.right > w - 4 || rect.top < 65 || rect.bottom > h - 5;
    const hidden = overlaps || clipped;
    pin.style.visibility = hidden ? 'hidden' : 'visible';
    pin.style.left = x + 'px';
    pin.style.top = y + 'px';
    if (!hidden) occupied.push(rect);
  }
}

// Topographic survey mode keeps all scan and construction tools available without WebGL.
function mapEngine(canvas: HTMLCanvasElement, site: number, labels: HTMLDivElement) {
  const ctx = canvas.getContext('2d')!;
  const background = document.createElement('canvas');
  background.width = background.height = 480;
  const paint = background.getContext('2d')!;
  const pixels = paint.createImageData(480, 480);
  for (let j = 0; j < 480; j++)
    for (let i = 0; i < 480; i++) {
      const { y, rock } = sample(site, (i - 240) * 6, (j - 240) * 6);
      const c = clamp(135 + 0.48 * y - 70 * rock + 20 * Math.sin(y * 0.35), 0, 250);
      pixels.data.set([c, c * 0.57, c * 0.29, 255], (j * 480 + i) * 4);
    }
  paint.putImageData(pixels, 0, 0);
  let center: Location = { x: 0, z: 0 },
    scale = 1,
    frame: Frame;
  const factor = () => (scale * Math.min(canvas.clientWidth, canvas.clientHeight)) / 2100;
  const middle = () => canvas.height * (canvas.width / canvas.height < 0.85 ? 0.38 : 0.5);
  const project = (p: Location) => [
    canvas.width / 2 + (p.x - center.x) * factor(),
    middle() + (p.z - center.z) * factor(),
  ];
  function draw() {
    if (!frame) return;
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    const [x, y] = project({ x: -1440, z: -1440 });
    ctx.fillStyle = '#20170f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(background, x, y, factor() * 2880, factor() * 2880);
    function ring(point: Location, r: number, c: string) {
      const [x, y] = project(point);
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * factor(), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (frame.sweep >= 0) ring({ x: 0, z: 0 }, frame.sweep, 'white');
    if (frame.scanned) deposits(site).forEach((d) => ring(d, d.radius, d.color));
    ring(relay, 65, '#ffe5b5');
    frame.colonies.forEach((c) => ring(c, 36, '#a6f6db'));
    if (frame.candidate) {
      ring({ x: 0, z: 0 }, extent, '#efc784');
      ring(frame.candidate, 52, frame.valid ? 'lightgreen' : 'red');
    }
    updateLabels(labels, project);
  }
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  function reset() {
    center = { x: 0, z: 0 };
    scale = 1;
    draw();
  }
  return {
    flat: true,
    update(data: Frame) {
      frame = data;
      draw();
    },
    reset,
    map: reset,
    rotate(dx: number, dy: number) {
      center = { x: center.x - dx / factor(), z: center.z - dy / factor() };
      draw();
    },
    focus(p: Location) {
      center = p;
      scale = 1.5;
      draw();
    },
    zoom(f: number) {
      scale = clamp(scale / f, 0.6, 4);
      draw();
    },
    pick(x: number, y: number) {
      return {
        x: Math.round(center.x + (x - canvas.width / 2) / factor()),
        z: Math.round(center.z + (y - middle()) / factor()),
      };
    },
    destroy() {
      observer.disconnect();
    },
  };
}
