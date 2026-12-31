import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { elevation, relay, type Location } from './terrain';
import { solar } from './landscape';

// One draw call per complex, with a plinth extending into the dunes.
function complex(site: number, at: Location, station: boolean) {
  const pieces: T.BufferGeometry[] = [];
  const dark = '#38241c',
    pale = '#c28c56',
    panel = '#795137',
    glass = '#ffbb54';
  function add(g: T.BufferGeometry, x: number, y: number, z: number, hex: string) {
    const shape = g.index ? g.toNonIndexed() : g;
    shape.translate(x, y, z);
    const c = new T.Color(hex);
    const colors = [];
    for (let i = 0; i < shape.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
    shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    pieces.push(shape);
  }
  function block(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    add(new T.BoxGeometry(w, h, d), x, y, z, c);
  }
  function tower(x: number, z: number, h: number) {
    block(x, h / 2, z, 1.1, h, 1.1, dark);
    block(x, h * 0.77, z, 6, 0.9, 0.9, dark);
    block(x, h, z, 1.6, 2, 1.6, glass);
  }
  function dish(x: number, z: number, y: number, size: number) {
    block(x, y - 15, z, 3.5, 30, 3.5, dark);
    // Shallow concave receiver with an offset feed.
    const profile = Array.from(
      { length: 12 },
      (_, i) => new T.Vector2((size * i) / 11, size * 0.32 * (i / 11) ** 2),
    );
    const bowl = new T.LatheGeometry(profile, 32).rotateZ(-0.72);
    add(bowl, x, y, z, '#e6b372');
    const boom = new T.CylinderGeometry(0.6, 0.8, size, 6).rotateZ(-0.72);
    add(boom, x + size * 0.33, y + size * 0.376, z, dark);
    block(x + size * 0.66, y + size * 0.752, z, 2, 2, 2, glass);
  }
  function bastion(x: number, z: number, w: number, h: number) {
    const g = new T.CylinderGeometry(w * 0.52, w * 0.83, h + 16, 4, 1, false, Math.PI / 4);
    add(g, x, (h - 16) / 2, z, pale);
    block(x, h + 0.4, z, w * 0.76, 1, w * 0.76, dark);
    block(x, h + 2, z, w * 0.58, 3, w * 0.58, panel);
    block(x, h + 1.9, z + w * 0.3, w * 0.46, 1, 0.5, glass);
    for (let i = -1; i <= 1; i++)
      block(x + i * w * 0.21, h / 2 - 2, z + w * 0.44, w * 0.07, h + 5, w * 0.11, panel);
  }
  if (station) {
    bastion(0, 0, 88, 45);
    bastion(-57, -9, 48, 22);
    bastion(23, 43, 50, 17);
    if (site === 4) {
      dish(0, 0, 82, 36);
      dish(-55, -9, 51, 24);
      dish(42, 40, 46, 21);
    } else {
      tower(4, 0, 128);
      tower(-11, 4, 86);
      tower(53, 5, 56);
    }
    for (let i = 0; i < 6; i++) block(51 + i * 3, 11, 4, 2.1, 44 - i * 3, 39, panel);
  } else {
    bastion(0, -5, 34, 18);
    bastion(-25, 9, 18, 9);
    tower(-4, 1, 46);
    for (let i = 0; i < 3; i++) {
      const x = 21 + i * 1.5,
        z = -15 + i * 13;
      add(new T.CylinderGeometry(5, 5, 21, 12), x, 2, z, pale);
      add(new T.CylinderGeometry(5.6, 5.6, 2, 12), x, 12, z, dark);
    }
    block(1, 2, 20, 30, 12, 11, panel);
    block(1, 7, 26, 26, 1.4, 1, glass);
    block(1, 8, 27, 31, 0.6, 4, dark);
    for (let i = 0; i < 9; i++) block(-12 + i * 3, 5, 26.6, 0.8, 7, 1.4, dark);
    for (let i = 0; i < 5; i++) block(4 + i * 1.3, 22, -6, 0.75, 2, 8, dark);
    for (let j = 0; j < 3; j++) block(-10 + j * 9, 10, 12, 6, 0.9, 0.8, glass);
    for (let i = 0; i < 4; i++) block(-22 + i * 11, 0, 31, 8, 11, 5, dark);
  }
  const combined = mergeGeometries(pieces);
  const mesh = new T.Mesh(
    combined,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: T.DoubleSide }),
  );
  mesh.position.set(at.x, elevation(site, at), at.z);
  return mesh;
}

export function structures(site: number, bases: Location[]) {
  const group = new T.Group();
  group.add(complex(site, relay, true));
  if (site === 2) {
    // The old crossing described in the Cinder Rift dossier, beyond the survey limit.
    const material = new T.MeshStandardMaterial({ color: '#64402d' });
    function beam(x: number, y: number, w: number, h: number, d: number) {
      const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, -980);
      group.add(mesh);
    }
    beam(125, 178, 580, 11, 26);
    for (const x of [-32, 100, 232, 364]) {
      beam(x, 80, 16, 192, 23);
      beam(x, 161, 36, 22, 25);
      beam(x, 189, 9, 14, 22);
    }
  }
  bases.forEach((p) => group.add(complex(site, p, false)));
  return group;
}

export function lighting() {
  const light = new T.DirectionalLight(0xffdfa4, 3.1);
  light.position.copy(solar).multiplyScalar(5000);
  return [light, new T.HemisphereLight(0xffd7ae, 0xb97846, 1.16)];
}
