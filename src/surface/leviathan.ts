import * as T from 'three';
import { ease, type Plan } from './rescue';
import { elevation } from './terrain';

const tau = Math.PI * 2;
const V = T.Vector3;
// Mineral deposits in the seams of a ribbed, weathered carapace.
function shell() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: `
     varying vec3 n,p,coat;
     void main(){
       n=mat3(modelMatrix)*normal;coat=color;
       p=position;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `
     varying vec3 n,p,coat;
     float hash(vec3 v){v=fract(v*.1031);v+=dot(v,v.yxz+33.33);return fract((v.x+v.y)*v.z);}
     float grain(vec3 p){
       vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
       return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
     }
     void main(){
       vec3 N=normalize(n);
       float grainA=grain(p*.9)*.55+grain(p*2.6)*.3+grain(p*8.)*.15;
       float rim=max(0.,dot(N,normalize(vec3(-.55,.47,-.6))));
       float fill=max(0.,dot(N,normalize(vec3(-.7,.57,.49))));
       float ridge=pow(rim,3.);
       vec3 col=coat*vec3(.57,.42,.35)*(1.+fill*.95)+vec3(1.,.61,.22)*(.55*rim+.25*ridge);
       col*=.58+.8*grainA;
       col+=vec3(.048,.018,.011)+vec3(.09,.04,.015)*max(-N.y,0.);
       gl_FragColor=vec4(col,1.);
     }`,
  });
}

function grid(rings: number, cols: number) {
  const geo = new T.BufferGeometry();
  const count = (rings + 1) * (cols + 1);
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const tint = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const triangles: number[] = [];
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < cols; j++) {
      const n = i * (cols + 1) + j;
      triangles.push(n, n + 1, n + cols + 1, n + 1, n + cols + 2, n + cols + 1);
    }
  geo.setIndex(triangles);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', tint);
  return { geo, pos, tint };
}

// One swept spine runs from below the sand through the neck. A repeated
// sawtooth profile gives each collar a projecting lip and a recessed joint.
function spine() {
  const rows = 156,
    cols = 88;
  const { geo, pos, tint } = grid(rows, cols);
  const body = new T.Mesh(geo, shell());
  const barbs = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 5),
    new T.MeshStandardMaterial({ color: 0x804429 }),
    19 * 10,
  );
  barbs.frustumCulled = false;
  body.add(barbs);
  const spike = new T.Object3D();
  const up = new V(0, 1, 0);
  body.frustumCulled = false;
  const radii: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const f = i / rows,
      phase = i % 8;
    for (let j = 0; j <= cols; j++) {
      const a = (tau * j) / cols;
      const r = [1.08, 0.96, 0.9, 0.96, 1, 1.025, 1.046, 1.074][phase];
      const ridge = Math.pow(Math.max(0, Math.cos(a * 12 + 0.3 * Math.sin(i * 0.22))), 4);
      const width =
        (32 +
          6 * Math.sin(f * 2.8) +
          3.1 * ridge +
          1.25 * Math.cos(6 * a) +
          0.5 * Math.sin(23 * a + i)) *
        r;
      const light = [1.21, 0.38, 0.27, 0.58, 0.83, 0.86, 0.97, 1.17][phase] * (0.7 + 0.3 * ridge);
      radii.push(width);
      tint.setXYZ(i * (cols + 1) + j, 0.78 * light, 0.61 * light, 0.46 * light);
    }
  }
  const center = new V(),
    tangent = new V(),
    axis = new V(),
    other = new V(),
    ref = new V(-0.46, 0, 0.89);
  const head = new T.Group();
  const rotation = new T.Matrix4();
  function bend(curve: T.CubicBezierCurve3) {
    for (let i = 0; i <= rows; i++) {
      const f = i / rows;
      curve.getPoint(f, center);
      curve.getTangent(f, tangent);
      axis.crossVectors(ref, tangent).normalize();
      other.crossVectors(tangent, axis).normalize();
      if (i % 8 === 0 && i > 0) {
        for (let k = 0; k < 10; k++) {
          const theta = (k * tau) / 10;
          const radial = axis
            .clone()
            .multiplyScalar(Math.cos(theta))
            .addScaledVector(other, Math.sin(theta));
          const length = 9 + Math.sin(0.64 * i + theta) * 3;
          spike.position
            .copy(center)
            .addScaledVector(radial, radii[i * (cols + 1) + Math.round((k * cols) / 10)] + 1.5);
          spike.quaternion.setFromUnitVectors(
            up,
            radial.addScaledVector(tangent, -1.35).normalize(),
          );
          spike.scale.set(3.55, length, 3.55);
          spike.updateMatrix();
          barbs.setMatrixAt((i / 8 - 1) * 10 + k, spike.matrix);
        }
      }
      for (let j = 0; j <= cols; j++) {
        const idx = i * (cols + 1) + j;
        const a = (tau * j) / cols;
        const x = radii[idx] * Math.cos(a),
          y = radii[idx] * Math.sin(a);
        pos.setXYZ(
          idx,
          center.x + axis.x * x + other.x * y,
          center.y + axis.y * x + other.y * y,
          center.z + axis.z * x + other.z * y,
        );
      }
    }
    barbs.instanceMatrix.needsUpdate = true;
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    head.position.copy(center);
    head.quaternion.setFromRotationMatrix(rotation.makeBasis(axis, other, tangent));
  }
  return { body, head, bend };
}

function crown(head: T.Group) {
  const shade = new T.MeshStandardMaterial({
    color: 0x36140b,
    roughness: 0.92,
    side: T.DoubleSide,
  });
  const ivory = new T.MeshStandardMaterial({ color: 0xffe7aa, roughness: 0.6 });
  const glow = new T.MeshBasicMaterial({ color: 0xff9d37 });
  const plates = shell();
  // Concentric folded throat tapers into shadow.
  const { geo, pos, tint } = grid(54, 100);
  for (let i = 0; i <= 54; i++)
    for (let j = 0; j <= 100; j++) {
      const k = i * 101 + j,
        f = i / 54,
        a = (tau * j) / 100;
      const fold = Math.cos(i * 1.04 + 0.4 * Math.sin(6 * a));
      const r = (1 - f) * 31 + 1.12 * fold + Math.sin(a * 22 + i * 0.17) * 0.64;
      pos.setXYZ(k, r * Math.cos(a), r * Math.sin(a), 4 - 26 * f);
      const brightness = (1 - f) ** 2 * (0.72 + 0.26 * fold);
      tint.setXYZ(k, 0.75 * brightness, 0.24 * brightness, 0.105 * brightness);
    }
  geo.computeVertexNormals();
  head.add(new T.Mesh(geo, plates));
  const core = new T.Mesh(
    new T.CircleGeometry(27, 50),
    new T.MeshBasicMaterial({ color: '#130805', side: T.DoubleSide }),
  );
  core.position.z = -17;
  head.add(core);
  const lip = new T.Mesh(new T.TorusGeometry(31, 4.1, 10, 88), shade);
  head.add(lip);
  const teeth = new T.InstancedMesh(new T.ConeGeometry(1, 1, 6), ivory, 144);
  const matrix = new T.Object3D();
  const axis = new V(0, 1, 0);
  for (let i = 0; i < 144; i++) {
    const row = Math.floor(i / 48),
      a = (tau * i) / 48 + row * 0.063;
    const length = 14 - row * 2.4 + 3 * Math.sin(31 * i) + 1.7 * Math.sin(i * 3);
    const radius = 32 - 6.25 * row;
    const radial = new V(Math.cos(a), Math.sin(a), 0);
    const dir = radial
      .clone()
      .multiplyScalar(-0.85)
      .add(new V(0, 0, 0.86))
      .normalize();
    matrix.position
      .copy(radial)
      .multiplyScalar(radius)
      .addScaledVector(dir, length * 0.43);
    matrix.position.z += 2.4 - 5.5 * row;
    matrix.quaternion.setFromUnitVectors(axis, dir);
    matrix.scale.set(1.72, length, 1.72);
    matrix.updateMatrix();
    teeth.setMatrixAt(i, matrix.matrix);
  }
  head.add(teeth);
  // Six asymmetric shovel jaws, each with a polished edge and paired amber pits.
  const jaws: T.Group[] = [];
  for (let j = 0; j < 6; j++) {
    const mount = new T.Group();
    mount.rotation.z = (tau * j) / 6 + 0.16;
    const hinge = new T.Group();
    hinge.position.x = 32;
    mount.add(hinge);
    const { geo, pos, tint } = grid(20, 24);
    const length = j % 3 === 0 ? 39 : 29;
    for (let k = 0; k <= 20; k++)
      for (let h = 0; h <= 24; h++) {
        const t = k / 20,
          v = h / 12 - 1;
        const w = (1 - t ** 2.5) ** 0.68;
        const u = v * w * 0.51;
        const radius =
          36 +
          10 * Math.sin(t * 3.64) -
          9 * t * t +
          2.6 * Math.cos(v * 4.8) * w +
          1.2 * Math.cos(k * 0.9);
        const idx = k * 25 + h;
        pos.setXYZ(
          idx,
          radius * Math.cos(u) - 32,
          radius * Math.sin(u),
          -12 + t * length - 5 * v * v * w,
        );
        const b =
          (0.78 + 0.22 * Math.cos(k * 0.94)) * (1 + 0.26 * Math.cos(v * 5)) + 0.23 * Math.abs(v);
        tint.setXYZ(idx, 0.83 * b, 0.66 * b, 0.46 * b);
      }
    geo.computeVertexNormals();
    hinge.add(new T.Mesh(geo, plates));
    for (const sign of [-1, 1]) {
      const pit = new T.Mesh(new T.SphereGeometry(1, 12, 6), glow);
      pit.scale.set(1, 1.4, 3.6);
      pit.position.set(10.9, sign * 6.8, 1.8);
      hinge.add(pit);
    }
    jaws.push(hinge);
    head.add(mount);
  }
  // Swept spurs behind the head break up the silhouette.
  const spurs = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 6),
    new T.MeshStandardMaterial({ color: 0xa56537 }),
    24,
  );
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24;
    const radial = new V(Math.cos(a), Math.sin(a), 0);
    const length = j % 3 === 0 ? 27 : 16;
    matrix.position.copy(radial).multiplyScalar(37);
    matrix.position.z = -13;
    matrix.quaternion.setFromUnitVectors(axis, radial.add(new V(0, 0, -1.25)).normalize());
    matrix.scale.set(4.2, length, 4.2);
    matrix.updateMatrix();
    spurs.setMatrixAt(j, matrix.matrix);
  }
  head.add(spurs);
  return (time: number) => {
    const open = ease(time, 3.5, 7) - ease(time, 17.2, 18.65);
    jaws.forEach(
      (m, i) => (m.rotation.y = -0.2 + open * (0.58 + 0.118 * Math.sin(time * 1.65 + i * 0.56))),
    );
    teeth.rotation.z = 0.038 * Math.sin(time * 1.8);
  };
}

export function leviathan(site: number) {
  const { body, head, bend } = spine();
  const group = new T.Group();
  group.add(body, head);
  const gape = crown(head);
  return {
    group,
    update(plan: Plan) {
      const { p, t, base } = plan;
      const startX = p.x - 154,
        startZ = p.z - 80;
      const ground = elevation(site, { x: startX, z: startZ });
      const rise = ease(t, 0.85, 6.65),
        surge = ease(t, 14.4, 17.75),
        dive = ease(t, 17, 20.2);
      const sink = ease(t, 18.12, 22.6);
      const peak = Math.max(ground, base);
      const y = -137 + (peak - base + 260) * rise - (peak - base + 95) * surge - 161 * dive;
      const hx = -153 + 62 * rise + 88 * surge + 5 * Math.sin(t * 1.04) * rise * (1 - surge);
      const hz = -80 + 43 * rise + 36 * surge;
      const end = new V(hx, base + y + 5 * Math.cos(t * 1.2), hz);
      const arch = new V(
        -192 + 10 * Math.sin(t * 0.71),
        ground - 40 + 220 * rise - 283 * sink,
        -94,
      );
      const aim = new V(
        0.54 * rise * (1 - surge),
        1 - 1.28 * rise - 0.96 * surge,
        0.07 + 0.69 * rise - 0.74 * surge,
      ).normalize();
      const start = new V(-140, ground - 115, -77);
      const control = end.clone().addScaledVector(aim, -87);
      group.visible = t > 0.65 && t < 22.8;
      if (group.visible) {
        group.position.set(p.x, 0, p.z);
        bend(new T.CubicBezierCurve3(start, arch, control, end));
        gape(t);
      }
    },
  };
}
