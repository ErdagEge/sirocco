import { heading } from './rescue';
import type { Plan } from './rescue';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { elevation, distance } from './terrain';
import { along, type Road } from './routes';
import { capacityKg, holdReason, position, type Sector, type Run } from './operations';

function chassis() {
  const pieces: T.BufferGeometry[] = [];
  const rust = '#954924',
    bronze = '#cd8850',
    iron = '#4a3830',
    sand = '#ecc68c',
    black = '#281d19';
  function part(shape: T.BufferGeometry, x: number, y: number, z: number, color: string) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.translate(x, y, z);
    const c = new T.Color(color);
    const attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute('color', attr);
    pieces.push(g);
  }
  function plate(x: number, y: number, z: number, w: number, h: number, l: number, c: string) {
    part(new T.BoxGeometry(w, h, l), x, y, z, c);
  }
  // Four crawler assemblies with individually plated tracks and outboard hubs.
  for (const side of [-1, 1]) {
    for (const z of [-7.4, 7.4]) {
      plate(side * 9, 3.3, z, 6, 5.8, 13.6, black);
      plate(side * 9, 6.55, z, 6.4, 0.65, 13.8, bronze);
      for (let k = -1; k <= 1; k++) {
        part(
          new T.CylinderGeometry(1.96, 1.96, 6.3, 12).rotateZ(Math.PI / 2),
          side * 9,
          3.2,
          z + k * 4.1,
          iron,
        );
        part(
          new T.CylinderGeometry(1, 1, 6.6, 12).rotateZ(Math.PI / 2),
          side * 9,
          3.2,
          z + k * 4.1,
          rust,
        );
      }
      for (let i = -4; i <= 4; i++) plate(side * 9, 0.52, z + i * 1.53, 6.4, 0.95, 1.22, iron);
      for (let i = -1; i <= 1; i++)
        plate(side * 9, 3.45 + i * 1.6, z + Math.sign(z) * 6.85, 6.1, 1.2, 0.4, iron);
    }
    for (let i = 0; i < 9; i++) plate(side * 11.85, 6.8, -12 + i * 3, 0.48, 0.42, 0.72, sand);
    plate(side * 11.77, 7.35, -5, 0.24, 0.38, 17, iron);
    for (let k = -1; k <= 1; k++) plate(side * 11.77, 7.08, -5 + k * 8, 0.24, 0.88, 0.28, iron);
    plate(side * 8, 7.4, -4, 5.2, 1.3, 19, iron);
    for (let j = 0; j < 9; j++) plate(side * 8, 8.2, -11 + j * 1.55, 4.7, 0.55, 0.95, bronze);
    plate(side * 6, 7.2, 14, 2, 1.5, 7, iron);
    plate(side * 6, 5, 16.5, 1.5, 5, 1.5, bronze);
    plate(side * 5, 11, -12, 1.2, 7, 1.2, iron);
    plate(side * 5, 14, -12, 1.7, 1.2, 1.7, black);
  }
  plate(0, 5, 0, 14, 6, 28, rust);
  plate(0, 8, -4, 12, 5, 18, bronze);
  plate(0, 10.7, -4, 11, 1, 16, black);
  for (let k = -3; k <= 3; k++) plate(0, 11.4, -4 + k * 2.1, 10, 0.7, 1.6, iron);
  for (const sign of [-1, 1]) {
    plate(sign * 5.9, 11.75, -4, 0.35, 3.3, 17, bronze);
    plate(0, 11.75, -4 + sign * 8.46, 12, 3.3, 0.34, bronze);
    for (let j = 0; j < 6; j++) plate(sign * 6.2, 10.9, -11 + j * 2.8, 0.35, 4.1, 0.48, iron);
    for (let j = 0; j < 5; j++) plate(sign * 9.3, 9.4, 5 + j * 1.6, 0.8, 0.6, 0.65, rust);
    for (let z of [-7.4, 7.4])
      for (let k = -1; k <= 1; k++) plate(sign * 12.35, 3.2, z + k * 4.1, 0.18, 0.72, 0.72, sand);
  }
  plate(0, 13.55, 9, 8, 0.46, 4.2, bronze);
  plate(0, 8.5, 8, 18, 3, 10, bronze);
  plate(0, 11, 9, 14, 3.1, 7, black);
  plate(0, 12.85, 9, 16, 1, 8.6, sand);
  for (let k = -2; k <= 2; k++) plate(k * 3.2, 11.1, 12.6, 0.38, 3.4, 0.4, bronze);
  plate(-5, 14.7, 8, 0.3, 4, 0.3, iron);
  plate(-5, 17.5, 8, 0.12, 5, 0.12, black);
  plate(4, 14.2, 7, 3, 1.8, 2, iron);
  plate(0, 7, -14, 15, 2, 1, sand);
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.77 });
  // Sand-scoured plating and accumulated dust along the low panels.
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 localPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPoint=position;',
      );
    shader.fragmentShader =
      'varying vec3 localPoint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
     vec3 chip=fract(floor(localPoint*13.)*.1031);
     chip+=dot(chip,chip.yzx+33.33);
     float fleck=fract((chip.x+chip.y)*chip.z);
     diffuseColor.rgb*=.84+.32*fleck;
     diffuseColor.rgb+=vec3(.19,.089,.034)*pow(max(0.,1.-localPoint.y/8.),3.);
   `,
      );
  };
  const body = new T.Mesh(mergeGeometries(pieces), paint);
  const lights = new T.Mesh(
    mergeGeometries(
      [-1, 1].flatMap((side) => [
        new T.BoxGeometry(4, 0.55, 0.26).translate(side * 5, 8.9, 13.1),
        new T.BoxGeometry(2, 0.48, 0.26).translate(side * 5, 6.9, -14.6),
        new T.BoxGeometry(0.4, 0.4, 0.4).translate(-5, 20, 8),
      ]),
    ),
    new T.MeshBasicMaterial({ color: '#fffabe' }),
  );
  const drum = new T.Mesh(
    mergeGeometries([
      new T.CylinderGeometry(2.8, 2.8, 15, 12).rotateZ(Math.PI / 2),
      ...Array.from({ length: 6 }, (_, i) =>
        new T.BoxGeometry(14, 0.9, 0.75).translate(0, 2.83, 0).rotateX((i * Math.PI) / 3),
      ),
    ]),
    new T.MeshStandardMaterial({ color: iron }),
  );
  drum.position.set(0, 3, 17);
  body.add(lights, drum);
  return { body, drum };
}

function ribbon(site: number, road: Road, color: string) {
  const segments = Math.ceil(road.length / 3),
    pos: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const d = (i * road.length) / segments;
    const p = along(road, d),
      a = along(road, d - 6),
      b = along(road, d + 6);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    for (const s of [-1, 1]) {
      const x = p.x + s * 4 * Math.cos(yaw),
        z = p.z - s * 4 * Math.sin(yaw);
      pos.push(x, elevation(site, { x, z }) + 2.6, z);
      uv.push(s, d);
    }
    const n = 2 * i;
    if (i < segments) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  if (road.depot) {
    const p = road.points[0],
      base = road.depot;
    const steps = Math.ceil(distance(p, base) / 3),
      yaw = Math.atan2(base.x - p.x, base.z - p.z);
    for (let i = 0; i <= steps; i++) {
      const n = pos.length / 3;
      for (const side of [-1, 1]) {
        const x = p.x + ((base.x - p.x) * i) / steps + side * 4 * Math.cos(yaw),
          z = p.z + ((base.z - p.z) * i) / steps - side * 4 * Math.sin(yaw);
        pos.push(x, elevation(site, { x, z }) + 2.6, z);
        uv.push(side, -3 * i);
      }
      if (i < steps) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { phase: { value: 0 }, tint: { value: new T.Color(color).convertLinearToSRGB() } },
      vertexShader: `varying vec2 lane;void main(){lane=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 lane; uniform float phase;uniform vec3 tint;
  void main(){
    float flow=fract((lane.y-phase)/22.);
    float line=1.-smoothstep(.15,.68+min(.32,fwidth(lane.x)),abs(lane.x));
    gl_FragColor=vec4(mix(tint,vec3(1.),.32),line*(.3+.68*step(.43,flow))+.15*(1.-abs(lane.x)));
  }`,
    }),
  );
}

// Dust expands in world space along the recently traversed road.
function exhaust() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(42 * 3), 3));
  const points = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, height: { value: 900 } },
      vertexShader: `uniform float time,height;varying float fade;
   void main(){
    vec4 pos=modelViewMatrix*vec4(position,1.);
    float age=fract(time*.71+float(gl_VertexID)/42.);
    gl_Position=projectionMatrix*pos;gl_PointSize=min(230.,height*(6.+age*17.)/max(1.,-pos.z));
    fade=(1.-age)*.32;
   }`,
      fragmentShader: `varying float fade;
   void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.69,.36,fade*(1.-smoothstep(.09,.5,r)));}`,
    }),
  );
  points.frustumCulled = false;
  return points;
}
function vehicle(site: number, run: Run, color: string) {
  const group = new T.Group();
  const { body, drum } = chassis(),
    dust = exhaust(),
    line = ribbon(site, run.road, color);
  const cargo = new T.Mesh(
    new T.BoxGeometry(11.25, 1.95, 16),
    new T.MeshStandardMaterial({ color, roughness: 0.9 }),
  );
  body.add(cargo);
  group.add(body, dust, line);
  return {
    group,
    road: run.road,
    update(r: Run, time: number, held: boolean, height: number, plan?: Plan) {
      const p = position(r);
      const flip = r.leg === 'Inbound' || r.leg === 'Unloading' ? -1 : 1;
      const yaw = heading(r);
      cargo.visible = r.cargo > 0;
      cargo.position.set(0, 10.78 + (2.07 * r.cargo) / capacityKg, -4);
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      const ground = (x: number, z: number) =>
        elevation(site, { x: p.x + dz * x + dx * z, z: p.z - dx * x + dz * z });
      const y = (ground(0, 11) + ground(0, -11) + 2 * ground(0, 0)) / 4;
      body.position.set(p.x, y + 0.2, p.z);
      body.rotation.set(
        -Math.atan((ground(0, 11) - ground(0, -11)) / 22),
        yaw,
        Math.atan((ground(9, 0) - ground(-9, 0)) / 18),
        'YXZ',
      );
      group.visible = !plan?.destroyed;
      line.visible = !plan;
      if (plan?.raised || (plan?.success && plan.t >= 26)) {
        const { rig } = plan;
        body.position.set(rig.x, rig.y + 0.2, rig.z);
        body.rotation.set(0, plan.rigYaw, 0);
      }
      if (!held) drum.rotation.x = time * (r.leg === 'Extracting' ? 6 : 1.6);
      line.material.uniforms.phase.value = held ? 0 : time * 17 * flip;
      dust.visible = !held && r.leg !== 'Unloading';
      if (!dust.visible) return;
      dust.material.uniforms.time.value = time;
      dust.material.uniforms.height.value = height;
      const attr = dust.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        const age = (time * 0.71 + i / attr.count) % 1,
          offset = (i % 2 ? 1 : -1) * (8 + age * 7) + 4 * Math.sin(i * 42);
        const tail = r.leg === 'Extracting' ? -15 + age * 12 : 13 + age * 39;
        attr.setXYZ(
          i,
          p.x - tail * dx + dz * offset + age * 6,
          y + 2 + age * (6 + 7 * Math.sin(i * 7)),
          p.z - tail * dz - dx * offset,
        );
      }
      attr.needsUpdate = true;
    },
  };
}
export function makeFleet(site: number, scene: T.Scene, dispose: (obj: T.Object3D) => void) {
  const units = new Map<number, ReturnType<typeof vehicle>>();
  return (s: Sector, height: number, plan?: Plan) => {
    s.fields.forEach(({ ore, run }, i) => {
      let unit = units.get(i);
      if (unit && unit.road !== run?.road) {
        scene.remove(unit.group);
        dispose(unit.group);
        units.delete(i);
        unit = undefined;
      }
      if (!run) return;
      if (!unit) {
        unit = vehicle(site, run, ore.color);
        units.set(i, unit);
        scene.add(unit.group);
      }
      unit.update(
        run,
        s.time,
        !!s.incident || !!holdReason(s, run),
        height,
        i === s.incident?.index ? plan : undefined,
      );
    });
  };
}
