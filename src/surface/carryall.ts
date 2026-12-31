import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Plan } from './rescue';

// A twin-boom heavy lifter. Four ducted rotors leave an open central hoist bay.
export function carryall() {
  const group = new T.Group(),
    hull = new T.Group();
  const pieces: T.BufferGeometry[] = [];
  const paint = '#dcaa6b',
    metal = '#665044',
    dark = '#282427',
    stripe = '#b3431c',
    edge = '#ffe6ac';
  function add(g: T.BufferGeometry, x: number, y: number, z: number, color: string) {
    const piece = g.index ? g.toNonIndexed() : g;
    piece.translate(x, y, z);
    const tint = new T.BufferAttribute(new Float32Array(piece.attributes.position.count * 3), 3);
    const c = new T.Color(color);
    for (let i = 0; i < tint.count; i++) tint.setXYZ(i, c.r, c.g, c.b);
    piece.setAttribute('color', tint);
    pieces.push(piece);
  }
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) =>
    add(new T.BoxGeometry(w, h, d), x, y, z, c);
  const lights: T.BufferGeometry[] = [],
    rotors: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    block(side * 10, 0, -2, 5.6, 6.4, 51, paint);
    block(side * 10, -3, -3, 4.4, 2.6, 49, dark);
    block(side * 10, 2, -25, 5, 5, 17, metal);
    add(
      new T.BoxGeometry(1.7, 15, 8).rotateX(-0.46).rotateZ(-side * 0.27),
      side * 12,
      9,
      -30,
      paint,
    );
    add(
      new T.BoxGeometry(1.75, 3, 8.1).rotateX(-0.46).rotateZ(-side * 0.27),
      side * 13.3,
      13,
      -32,
      stripe,
    );
    for (let j = 0; j < 6; j++) block(side * 12.85, 0.3, -9 + j * 3, 0.35, 3.4, 1.5, metal);
    for (const z of [-15, 14]) {
      block(side * 17, 0.5, z, 13, 3.4, 9, metal);
      block(side * 17, 2.3, z, 12, 1.2, 6, paint);
      const x = side * 28;
      add(new T.TorusGeometry(9.25, 1.9, 8, 32).rotateX(Math.PI / 2), x, 1, z, paint);
      add(new T.TorusGeometry(9, 1.34, 8, 32).rotateX(Math.PI / 2), x, -1, z, metal);
      add(new T.CylinderGeometry(2.3, 1.7, 6, 12), x, 1, z, dark);
      const rotor = new T.Mesh(
        mergeGeometries(
          Array.from({ length: 5 }, (_, i) =>
            new T.BoxGeometry(16, 0.3, 1.35).rotateY((i * Math.PI) / 5),
          ),
        ),
        new T.MeshStandardMaterial({ color: dark }),
      );
      rotor.position.set(x, 1, z);
      rotors.push(rotor);
      hull.add(rotor);
      lights.push(
        new T.TorusGeometry(8.7, 0.37, 5, 28).rotateX(Math.PI / 2).translate(x, -2.18, z),
      );
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        add(
          new T.BoxGeometry(1.2, 2.3, 2.2).rotateY(-a),
          x + 10.7 * Math.cos(a),
          1,
          z + 10.7 * Math.sin(a),
          metal,
        );
      }
      add(new T.TorusGeometry(10.55, 0.32, 5, 32).rotateX(Math.PI / 2), x, 0.04, z, dark);
      block(side * 10, 3.26, z, 5.7, 0.34, 3, stripe);
      block(side * 10, 3.26, z + 2.4, 5.7, 0.38, 1.5, edge);
    }
    lights.push(new T.BoxGeometry(3, 0.97, 0.35).translate(10 * side, 0.5, 23.62));
  }
  block(0, 0, -15, 22, 4, 10, metal);
  block(0, 0, 12, 23, 5, 12, metal);
  block(0, 1, 0, 12, 5, 38, dark);
  block(0, 4, 0, 11, 4, 36, paint);
  block(0, 6, 2, 7, 2, 24, metal);
  for (let j = 0; j < 8; j++) block(0, 7, -8 + j * 2.7, 6, 0.7, 1.2, dark);
  add(new T.CylinderGeometry(6, 9, 14, 8).rotateX(Math.PI / 2), 0, 2, 18, paint);
  add(new T.CylinderGeometry(5, 6.6, 6, 8).rotateX(Math.PI / 2), 0, 2, 25, dark);
  block(0, 6.8, 24, 11, 1, 8, paint);
  block(0, -2.5, 24, 11, 2, 9, metal);
  block(0, 2, 28, 0.86, 8, 1, paint);
  block(0, 0, -24, 23, 2, 5, dark);
  for (const k of [-1, 1]) {
    block(k * 10, 0, 23.6, 4.8, 5, 0.55, metal);
    for (let j = 0; j < 5; j++) block(k * 10, -1.9 + j * 0.6, 24, 4, 0.29, 0.42, dark);
    block(k * 10, 3.8, 18, 4.5, 1.2, 5, edge);
    block(k * 10, -4.2, 10, 3, 1.25, 4, metal);
    block(k * 10, -4.2, -10, 3, 1.25, 4, metal);
    block(k * 4.5, 1.8, 25.45, 0.46, 8, 3.8, metal);
    block(k * 2.6, 1.85, 28.1, 0.25, 7.2, 0.6, paint);
    block(k * 5.8, -1.4, -14, 1, 2, 14, stripe);
    for (let j = 0; j < 4; j++) block(5.7 * k, 4.1, -12 + j * 5, 1, 2.9, 2, metal);
    lights.push(new T.BoxGeometry(2, 0.83, 0.52).translate(k * 10, 1.45, 24.08));
  }
  lights.push(new T.BoxGeometry(5, 0.6, 1).translate(0, -2, 28.2));
  hull.add(
    new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }),
    ),
    new T.Mesh(mergeGeometries(lights), new T.MeshBasicMaterial({ color: '#fff1ae' })),
  );
  const cable = new T.MeshStandardMaterial({ color: 0x29211b });
  const ropes = new T.Group();
  for (const side of [-1, 1])
    for (const z of [-10, 10]) {
      const rope = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 1, 6), cable);
      rope.position.set(9 * side, -0.5, z);
      ropes.add(rope);
    }
  const clamp = new T.Mesh(
    mergeGeometries([-1, 1].map((k) => new T.BoxGeometry(2.1, 1.4, 24).translate(9 * k, 0, 0))),
    new T.MeshStandardMaterial({ color: '#ffc265' }),
  );
  hull.add(clamp);
  ropes.position.y = -4;
  hull.add(ropes);
  group.add(hull);
  return {
    group,
    update(plan: Plan) {
      const { t, air, craft, inbound, hoist, arc, release } = plan;
      group.visible = plan.success;
      if (!group.visible) return;
      group.position.set(craft.x, craft.y, craft.z);
      group.rotation.y = plan.flightYaw;
      hull.rotation.z = inbound * 0.18 + 0.085 * arc + 0.17 * release;
      hull.rotation.x = 0.08 * Math.sin(air * 1.3) * inbound - 0.14 * release;
      ropes.scale.y = 1 + 29.5 * hoist;
      clamp.position.y = -4 - ropes.scale.y;
      rotors.forEach((rotor, i) => (rotor.rotation.y = (i % 2 ? -1 : 1) * t * 12));
    },
  };
}
