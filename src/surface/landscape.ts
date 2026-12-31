import * as T from 'three';
import { sample, extent, deposits, capacity } from './terrain';
import { clamp } from '../model';

export const solar = new T.Vector3(-0.39, 0.116, -0.91).normalize();

// Fine sampling near the landing zone, increasingly wide cells toward the horizon.
const half = 224,
  side = half * 2 + 1;
function axis(i: number) {
  const k = Math.abs(i - half);
  return Math.sign(i - half) * (7 * k + Math.pow(Math.max(k - 146, 0) / 78, 2.6) * 14500);
}
function terrainGeometry(site: number) {
  const pos = new Float32Array(side * side * 3),
    params = new Float32Array(side * side * 3);
  const indices = new Uint32Array(6 * (side - 1) * (side - 1));
  const axisValues = Array.from({ length: side }, (_, i) => axis(i));
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const x = axisValues[i],
        z = axisValues[j];
      const { y, rock, shade } = sample(site, x, z);
      const a = i + j * side;
      pos.set([x, y, z], a * 3);
      params.set([rock, shade, 1], a * 3);
      if (i < side - 1 && j < side - 1)
        indices.set([a, a + side, a + 1, a + 1, a + side, a + side + 1], 6 * (j * (side - 1) + i));
    }
  // Bake a horizon angle for the low survey sun. Each vertex samples its up-sun skyline.
  for (let j = 1; j < side; j++)
    for (let i = 1; i < side; i++) {
      const k = 3 * (i + j * side);
      let max = 0;
      for (let step = 1; step <= j; step += 1 + Math.floor(step * 0.12)) {
        const row = j - step;
        const dz = axisValues[j] - axisValues[row];
        const tx = axisValues[i] - (dz * solar.x) / solar.z;
        const col = Math.max(0, i - Math.round(step * 0.64));
        let l = 0,
          r = i;
        if (axisValues[col] < tx) l = col;
        else r = col;
        while (r - l > 1) {
          const m = (l + r) >> 1;
          if (axisValues[m] > tx) r = m;
          else l = m;
        }
        const fraction = clamp((tx - axisValues[l]) / (axisValues[l + 1] - axisValues[l]), 0, 1);
        const a = 3 * (l + side * row);
        max = Math.max(
          max,
          (pos[a + 1] * (1 - fraction) + pos[a + 4] * fraction - pos[k + 1]) / dz,
        );
      }
      params[k + 2] = clamp(1 - (max - 0.125) * 14, 0, 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('terrain', new T.BufferAttribute(params, 3));
  g.setIndex(new T.BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return g;
}
const common = `
uniform vec3 sun;
float hash(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
vec3 haze(vec3 ray){
 float glare=pow(max(0.,dot(ray,sun)),5.);
 return mix(vec3(.89,.49,.25),vec3(1.,.82,.49),glare);
}
`;
export function makeSky() {
  return new T.Mesh(
    new T.SphereGeometry(36000, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: solar } },
      vertexShader: `
   varying vec3 v;
   void main(){v=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}
  `,
      fragmentShader:
        common +
        `
   varying vec3 v;
   void main(){
    vec3 ray=normalize(v);
    float d=length(ray-sun);
    float h=max(0.,ray.y);
    vec2 uv=ray.xy*vec2(5.,22.);
    float cloud=noise(uv)*.6+noise(uv*2.5)*.28+noise(uv*5.)*.12;
    vec3 sky=mix(haze(ray),vec3(.40,.165,.098),1.-exp(-h*3.));
    sky+=vec3(.4,.29,.14)*exp(-d*4.5);
    sky+=(cloud-.5)*vec3(.18,.13,.10)*smoothstep(.0,.09,h);
    sky=mix(sky,vec3(1.,.97,.75),1.-smoothstep(.055,.057,d));
    sky+=(hash(gl_FragCoord.xy)-.5)*.023;
    gl_FragColor=vec4(sky,1.);
   }
  `,
    }),
  );
}

export function makeTerrain(site: number) {
  const resources = deposits(site);
  const uniforms = {
    bases: { value: Array.from({ length: capacity + 1 }, () => new T.Vector3(0, 0, 0)) },
    sun: { value: solar },
    sweep: { value: -1 },
    front: { value: new T.Vector2() },
    rift: { value: new T.Vector4() },
    lifter: { value: new T.Vector3() },
    quake: { value: new T.Vector4() },
    trail: { value: Array.from({ length: 9 }, () => new T.Vector2()) },
    crawlers: { value: resources.map(() => new T.Vector3()) },
    scanned: { value: 0 },
    build: { value: 0 },
    selected: { value: -1 },
    ore: { value: resources.map((d) => new T.Vector3(d.x, d.z, d.radius)) },
    tint: { value: resources.map((d) => new T.Color(d.color).convertLinearToSRGB()) },
    footprint: { value: new T.Vector3() },
    limit: { value: extent },
  };
  return new T.Mesh(
    terrainGeometry(site),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
    attribute vec3 terrain;
    varying vec3 n,p,geo;
    uniform vec4 quake,rift;
    uniform vec3 lifter;
    uniform float build;
    void main(){
     p=position;n=normal;geo=terrain;
     // Lift loose sand above a contact. Keep the surveying grid and bedrock fixed.
     if(quake.z>0. && build<.5){
       vec2 offset=p.xz-quake.xy;
       float r=length(offset);
       float swell=quake.z*(1.-geo.x)*exp(-r*r*.0012);
       p.y+=swell*(6.2+1.6*cos(r*.28-quake.w*4.));
       n.xz+=offset*swell*.016;
     }
     if(rift.w>.5){
       float t=rift.z;
       float d=distance(p.xz,rift.xy+vec2(-154.,-80.));
       float v=distance(p.xz,rift.xy);
       float erupt=smoothstep(1.,3.,t)*(1.-smoothstep(4.,9.,t));
       p.y+=erupt*(6.+3.*sin(.27*d-3.*t))*exp(-.00046*d*d);
       p.y+=smoothstep(17.45,18.25,t)*(1.-smoothstep(18.,21.,t))*sin(.22*v-4.*t)*6.*exp(-.016*v);
     }
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
      fragmentShader:
        common +
        `
    varying vec3 n,p,geo;
    uniform float sweep,scanned,build,limit,selected;
    uniform vec4 quake,rift;
    uniform vec3 lifter;
    uniform vec2 front;
    uniform vec2 trail[9];
    uniform vec3 crawlers[5];
    uniform vec3 ore[5],tint[5],footprint,bases[${capacity + 1}];
    float stripe(float d,float radius,float width){
      return 1.-smoothstep(width,width+max(1.,fwidth(d)),abs(d-radius));
    }
    void main(){
      vec3 ray=normalize(p-cameraPosition);
      float dist=length(p-cameraPosition);
      float sand=noise(p.xz*.024);
      float grit=noise(p.xz*.27)*.5+noise(p.xz*.075)*.5;
      float rock=smoothstep(.1,.75,geo.x+(1.-n.y)*1.8+grit*.34-.19);
      vec3 normal=normalize(n);
      float shade=smoothstep(.06,.94,geo.z);
      float lighting=pow(max(.001,dot(normal,sun)),.56);
      float ripples=sin((p.x*.6-p.z)*2.+sand*11.)*exp(-.0018*dist);
      float layers=noise(vec2(p.y*.52+sand,p.x*.036));
      vec3 sandColor=mix(vec3(.46,.196,.096),vec3(1.,.686,.329),shade*(.22+lighting*1.18));
      vec3 stone=mix(vec3(.195,.087,.065),vec3(.82,.403,.209),shade*(.14+lighting*.88));
      vec3 color=mix(sandColor,stone,rock)+geo.y*vec3(1.,1.,.88);
      color+=mix(ripples*.038,(layers-.5)*.092,rock)+(grit-.5)*.082+(sand-.5)*.048;
      ${
        site === 3
          ? `
      // Salt pans fracture along the edges of hexagonal plates.
      vec2 cell=p.xz*.055+vec2(sand*.22);
      vec2 period=vec2(1.,1.732);
      vec2 a=mod(cell,period)-period*.5;
      vec2 b=mod(cell+period*.5,period)-period*.5;
      vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
      float seam=max(q.x,dot(q,vec2(.5,.866)));
      color-=vec3(.14,.12,.09)*smoothstep(.469,.50,seam)*(1.-rock)*exp(-dist*.0013);
      `
          : ''
      }
      color*=.73+.27*normal.y;
      for(int i=0;i<${capacity + 1};i++){
        vec3 b=bases[i];if(b.z==0.)break;
        vec2 q=(p.xz-b.xy)/b.z;
        float along=-dot(q,normalize(sun.xz));
        float across=length(q+along*normalize(sun.xz));
        float shadow=(1.-smoothstep(.84,1.13,across))*(1.-smoothstep(2.4,3.65,along))*step(0.,along);
        color*=1.-.51*max(shadow,1.-smoothstep(.82,1.45,length(q)));
      }
      // The densest dust sits below the high-altitude approach.
      float path=max(0.,dist-400.)/(1.+max(0.,cameraPosition.y-500.)*.00032);
      float fog=1.-exp(-path*.000395);
      color=mix(color,haze(ray),fog*(.988+.012*noise(p.xz*.001)));
      color+=(hash(gl_FragCoord.xy)-.5)*.029;
      if(front.y>0.){
        float stormLine=front.x-p.z-.25*p.x+(sand-.5)*90.;
        float shadow=smoothstep(-450.,-20.,stormLine);
        color*=1.-front.y*shadow*.24;
        float cloud=smoothstep(0.,280.,stormLine);
        color=mix(color,vec3(.67,.308,.11)+.15*(sand-.5),cloud*front.y*.78);
      }
      float r=length(p.xz);
      if(scanned>0.||sweep>=0.){
       for(int i=0;i<5;i++){
        vec3 node=ore[i];
        float d=distance(p.xz,node.xy);
        float activeNode=1.-step(.1,abs(float(i)-selected));
        float field=exp(-d*d/(node.z*node.z))*(.5+.3*sand);
        float ring=stripe(d,node.z,1.4)+activeNode*stripe(d,node.z+12.,1.);
        if(scanned>0.||r<sweep)color=mix(color,tint[i],min(.94,field+ring*.85));
       }
      }
      if(sweep>=0.){
       float band=exp(-abs(r-sweep)*.031);
       color=mix(color,vec3(1.,.92,.5),min(1.,band*.66+stripe(r,sweep,2.)));
       float line=abs(fract(p.y*.14)-.5);
       if(r<sweep)color+=vec3(.2,.19,.1)*(1.-smoothstep(.01,.085,line));
      }
      for(int i=0;i<5;i++){
        vec3 unit=crawlers[i];
        if(unit.z>0.){
          vec2 offset=p.xz-unit.xy;
          float shadow=1.-smoothstep(9.,22.,length(offset+sun.xz*6.));
          color*=1.-shadow*.66;
        }
      }
      if(rift.w>.5){
        float t=rift.z;
        vec2 delta=p.xz-rift.xy;
        float d=length(delta+vec2(154.,80.));
        float hit=length(delta);
        float dust=smoothstep(1.,3.,t)*(1.-smoothstep(19.,22.,t));
        vec2 q=delta+vec2(154.,80.);
        float l=clamp(dot(q,vec2(.006,.0032)),0.,1.);
        float shadow=length(q-vec2(105.,112.)*l);
        color*=1.-.62*dust*(1.-smoothstep(27.,67.,shadow));
        color*=1.-.59*lifter.z*(1.-smoothstep(12.,46.,length(p.xz-lifter.xy-vec2(12.,25.))));
        color+=.26*exp(-abs(d-37.*t)*.25)*(1.-smoothstep(0.,5.,t));
        color+=.24*exp(-abs(hit-57.*(t-17.5))*.22)*(1.-smoothstep(18.,22.,t));
        color*=1.-.49*smoothstep(17.6,18.8,t)*(1.-smoothstep(20.,23.,t))*(1.-smoothstep(25.,62.,hit));
      }
      if(quake.z>0.){
        float d=distance(p.xz,quake.xy);
        float pulse=fract(quake.w*.62)*164.;
        float echoes=stripe(d,pulse,1.)*(1.-pulse/164.)+stripe(d,23.,1.2);
        float wake=0.;
        for(int i=1;i<9;i++){
          vec2 seg=trail[i]-trail[i-1],a=p.xz-trail[i-1];
          float t=clamp(dot(a,seg)/max(.1,dot(seg,seg)),0.,1.);
          float r=length(a-seg*t);
          wake=max(wake,(1.-smoothstep(2.,19.+sand*14.,r))*(1.-float(i-1)/9.));
        }
        float wave=sin(d*.38-quake.w*8.+sand*.77)*exp(-d*.024);
        color+=quake.z*(wave*.34+wake*(grit-.4)*.64);
        color=mix(color,vec3(1.,.34,.12),quake.z*min(.93,echoes+wake*.48));
      }
      if(build>0.){
        float d=distance(p.xz,footprint.xy);
        vec3 c=footprint.z>0.?vec3(.38,1.,.69):vec3(1.,.23,.1);
        if(r>limit)color*=.59;
        color+=stripe(r,limit,2.)*vec3(.75,.53,.31);
        vec2 k=abs(fract(p.xz/100.+.5)-.5);
        color+=.16*(1.-smoothstep(.005,.018,min(k.x,k.y)));
        color=mix(color,c,max(stripe(d,52.,3.),.45*(1.-step(52.,d))));
      }
      gl_FragColor=vec4(color,1.);
    }`,
    }),
  );
}
