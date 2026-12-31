// Orthographic survey camera. Compute equirectangular UVs in object space
// to keep every ridge, grid line and survey coordinate locked to the mesh.
export const vertex = `
varying vec3 local;
varying vec3 normalView;
void main(){
  local=position;
  normalView=normalMatrix*normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

export const surface = `
uniform sampler2D terrain;
uniform vec3 sun;
uniform float grid;
varying vec3 local;
varying vec3 normalView;
const float PI=3.141592654;

vec3 sand(vec2 uv) {
  // Crossfade opposite edges into a common seam sample, then soften the poles.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);
  dy.x-=round(dy.x);
  vec3 color=textureGrad(terrain,uv,dx,dy).rgb;
  float edge=min(uv.x,1.-uv.x);
  float fade=1.-smoothstep(0.,.038,edge);
  vec3 alternate=textureGrad(terrain,vec2(fract(uv.x+.5),uv.y),dx,dy).rgb;
  color=mix(color,alternate,fade);
  return mix(color,vec3(.81,.5,.27),smoothstep(.462,.5,abs(uv.y-.5)));
}
float hash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
void main(){
  vec3 p=normalize(local);
  vec3 n=normalize(normalView);
  vec2 uv=vec2(atan(p.x,p.z)/(2.*PI)+.5,asin(clamp(p.y,-1.,1.))/PI+.5);
  vec3 color=sand(uv);
  float detail=hash(floor(p*1050.))-.5;
  float height=dot(color,vec3(.3,.58,.12));
  float diffuse=dot(n,sun);
  vec2 relief=vec2(dFdx(height),dFdy(height));
  float textureLight=clamp(dot(relief,sun.xy)*1.65,-.19,.19);
  float light=smoothstep(-.19,.29,diffuse);
  float edge=pow(1.-max(n.z,0.),3.);
  // Copper twilight, soft reflected fill, and a warm forward-scattering limb.
  vec3 albedo=pow(color,vec3(1.08,1.13,1.15))*vec3(1.,1.04,1.08);
  albedo=mix(albedo,vec3(height),.16);
  vec3 day=albedo*(.51+.56*pow(max(.0,diffuse),.5)+textureLight+detail*.06);
  vec3 night=albedo*vec3(.083,.077,.079)+vec3(.022,.021,.024);
  vec3 result=mix(night,day,light);
  float twilight=exp(-abs(diffuse)*6.);
  result+=vec3(.116,.05,.018)*twilight;
  result+=vec3(1.,.61,.25)*edge*(.075+.34*light);
  result+=vec3(.97,.76,.49)*pow(1.-max(n.z,0.),14.)*(.085+.85*light);
  vec2 angle=(uv-.5)*vec2(24.,12.);
  vec2 dist=abs(fract(angle-.5)-.5)/max(fwidth(angle),vec2(.00001));
  float line=1.-smoothstep(.12,.82,min(dist.x,dist.y));
  result=mix(result,vec3(1.,.89,.64),grid*line*.42*smoothstep(.04,.24,n.z));
  gl_FragColor=vec4(result,1.);
}`;

export const atmosphere = `
uniform vec3 sun;
varying vec3 local;
void main(){
 float d=length(local.xy);
 if(d<.999)discard;
 vec2 direction=normalize(local.xy);
 float a=pow(max(0.,dot(direction,sun.xy)),2.);
 float t=max(d-1.,0.);
 float glow=(.31*exp(-t*110.)+.16*exp(-t*28.)+.08*exp(-t*10.))*(.08+2.4*a);
 gl_FragColor=vec4(1.,.54,.17,glow);
}`;
