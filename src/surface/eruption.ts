import * as T from 'three';
import { elevation } from './terrain';
import { ease, type Plan } from './rescue';

// Fixed seeds keep the ballistic jets in the same places across reloads.
function random(i: number) {
  const n = Math.sin(i * 67.84 + 7.1) * 13488.444;
  return n - Math.floor(n);
}
export function eruption(site: number) {
  const count = 1080;
  const geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const sizes = new T.BufferAttribute(new Float32Array(count * 2), 2);
  geo.setAttribute('position', pos);
  geo.setAttribute('puff', sizes);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { height: { value: 900 } },
    vertexShader: `
     attribute vec2 puff;
     uniform float height;
     varying float fade,heat;
     void main(){
       vec4 p=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*p;
       gl_PointSize=clamp(puff.x*height/max(1.,-p.z),1.,300.);
       fade=puff.y;heat=fract(float(gl_VertexID)*.732);
     }`,
    fragmentShader: `
     varying float fade,heat;
     void main(){
      float d=length(gl_PointCoord-.5);
      if(d>.5)discard;
      vec3 sand=mix(vec3(.51,.24,.11),vec3(1.,.78,.43),heat);
      gl_FragColor=vec4(sand,fade*(1.-smoothstep(.03,.5,d)));
     }`,
  });
  const plume = new T.Points(geo, mat);
  plume.frustumCulled = false;
  const seeds = Array.from({ length: count }, (_, i) => [
    random(i),
    random(i + count),
    random(i + count * 2),
    random(i + count * 3),
  ]);
  return {
    plume,
    update(plan: Plan, height: number) {
      const { p, t, craft, base, air, release } = plan;
      mat.uniforms.height.value = height;
      const riftY = elevation(site, { x: p.x - 154, z: p.z - 80 });
      const washY = elevation(site, craft);
      for (let i = 0; i < count; i++) {
        const [a, b, c, d] = seeds[i];
        const wash = i >= 890,
          hit = i >= 520 && !wash;
        const start = hit ? 17.38 : 1.82;
        const age = t - start;
        const debris = i % 3 !== 0;
        let fade = 0,
          size = 0,
          x = 0,
          y = 0,
          z = 0;
        if (wash) {
          const cycle = (a + air * 0.92) % 1;
          const r = 19 + cycle * (39 + b * 31);
          x = craft.x + r * Math.cos(d * 6.283);
          z = craft.z + r * Math.sin(d * 6.283);
          y = washY + 4 + 12 * cycle * c;
          size = 11 + cycle * 23;
          fade =
            ease(air, 2.5, 4) *
            (1 - release) *
            Math.max(0, 1 - (craft.y - washY - 45) / 88) *
            0.37 *
            (1 - cycle);
        } else if (age > 0) {
          const span = hit ? 5.1 : 20.2;
          const a0 = (age / (debris ? 2.8 : 3.8) + a) % 1;
          const burst = 1 - ease(age, 1.4, 4.9);
          const power = 0.32 + 0.68 * burst;
          const theta = Math.floor(d * 24) * 0.2618 + 0.14 * c;
          const r = (hit ? 19 : 31) + a0 * (28 + 65 * b) * power;
          x = p.x - (hit ? 0 : 154) + r * Math.cos(theta) + 12 * a0;
          z = p.z - (hit ? 0 : 80) + r * Math.sin(theta);
          y =
            (hit ? base : riftY) +
            4 +
            4 * a0 * (1 - a0) * power * (debris ? 20 + b * 82 : 9 + c * 32);
          size = debris ? 1.15 + c * 2.65 : 18 + 43 * a0;
          fade =
            ease(age, 0, 0.45) * (1 - ease(age, span - 2, span)) * (1 - a0) * (debris ? 1.6 : 0.68);
        }
        pos.setXYZ(i, x, y, z);
        sizes.setXY(i, size, Math.max(0, fade));
      }
      pos.needsUpdate = true;
      sizes.needsUpdate = true;
    },
  };
}
