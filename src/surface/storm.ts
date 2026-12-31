import * as T from 'three';
import { storm, type Sector } from './operations';

// Turbulent billows occupy staggered vertical slices in world space. The terrain
// depth buffer keeps ridges in front of the storm until its leading edge passes.
const noise = `
  float hash(vec2 p){
    vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  float fbm(vec2 p){
    float f=0.,a=.53;
    for(int i=0;i<5;i++){f+=noise(p)*a;p=mat2(1.68,1.26,-1.26,1.68)*p+8.;a*=.48;}
    return f;
  }
`;
export function makeStorm(scene: T.Scene) {
  const clock = { value: 0 },
    power = { value: 0 },
    density = { value: 0 };
  const walls = Array.from({ length: 4 }, (_, i) => {
    const material = new T.ShaderMaterial({
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
      uniforms: { clock, power, layer: { value: i } },
      vertexShader: `varying vec2 v;
     void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
      varying vec2 v;uniform float clock,power,layer;
      void main(){
        vec2 p=v*.003+vec2(layer*31.-clock*.045,0.);
        float h=v.y/1000.;
        float crest=(1.12-.24*layer)*(.54+.54*noise(vec2(p.x*.42,layer*7.)));
        vec2 q=p-vec2(0.,clock*.106);
        float curl=fbm(q*.72+clock*.04);
        vec2 swirl=q+vec2(curl*1.6,noise(q*.8)*1.22);
        float cloud=fbm(swirl*1.9);
        float filaments=fbm(swirl*6.7);
        float plume=crest-h+.48*(cloud-.45)+.17*(filaments-.5);
        float alpha=smoothstep(-.06,.05,plume);
        float top=1.-smoothstep(.02,.36,plume);
        float light=clamp(.27*layer+.37*top+cloud*1.27+filaments*.4-.82,0.,1.);
        vec3 dust=mix(vec3(.205,.072,.044),vec3(.965,.481,.198),light);
        dust+=vec3(.32,.26,.14)*top*(.55+filaments);
        dust*=.83+.17*smoothstep(0.,.72,h);
        dust+=(hash(gl_FragCoord.xy)-.5)*.034;
        gl_FragColor=vec4(dust,power*alpha*(.94-.07*layer));
      }`,
    });
    const wall = new T.Mesh(new T.PlaneGeometry(20000, 3400), material);
    wall.rotation.y = 0.25;
    wall.renderOrder = i + 1;
    scene.add(wall);
    return wall;
  });
  const veil = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { clock, density },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:
        noise +
        `
    varying vec2 v; uniform float clock,density;
    void main(){
      vec2 p=vec2(v.x,v.y-.13*v.x);
      float gust=fbm(p*vec2(3.,10.)-vec2(clock*.83,clock*.04));
      float streak=noise(p*vec2(31.,1100.)-vec2(clock*22.,0.));
      vec3 haze=mix(vec3(.32,.115,.044),vec3(1.,.57,.23),gust);
      haze+=.06*(hash(gl_FragCoord.xy+clock)-.5)+.2*smoothstep(.85,1.,streak);
      gl_FragColor=vec4(haze,density*(.54+.31*gust));
    }`,
    }),
  );
  veil.frustumCulled = false;
  veil.renderOrder = 10;
  scene.add(veil);
  return (s: Sector) => {
    const event = storm(s);
    clock.value = s.time;
    density.value = event.impact;
    power.value = event.strength;
    veil.visible = density.value > 0;
    walls.forEach((wall, i) => {
      wall.visible = event.strength > 0;
      wall.position.z = event.front - (3 - i) * 330;
    });
  };
}
