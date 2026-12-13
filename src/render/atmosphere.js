// Physically based atmosphere: Rayleigh + Mie + ozone single scattering with a cheap multiple-scattering
// term, baked every frame into a small sky-view map that everything (sky, water reflections) samples.
// Ported from the author's game Pirates! (packages/sky_system/shaders/sky.gdshader).
import * as THREE from 'three';
import { Pass, rt } from './lib.js';
import { G } from './common.js';
import { SKYU } from './sky.js';

const W = 256, H = 144;

const FS = `
uniform vec3 uSunDir, uMoon;
uniform float uMoonLit, uNight;
in vec2 vUv; layout(location=0) out vec4 O;
const float R_G=6360., R_T=6460.;
const vec3 BR=vec3(5.802e-3,13.558e-3,33.1e-3), BO=vec3(.650e-3,1.881e-3,.085e-3)*1.8;
const float BMS=3.996e-3, BME=4.40e-3, HR=8., HM=1.2, G_=.8;
const float SUN_I=12.;
float farHit(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; return h<0.?-1.:-b+sqrt(h); }
bool ground(vec3 o, vec3 d){ float b=dot(o,d), c=dot(o,o)-R_G*R_G, h=b*b-c; return h>=0. && (-b-sqrt(h))>0.; }
vec3 extinction(float h){ return BR*exp(-h/HR)+vec3(BME*exp(-h/HM))+BO*max(0.,1.-abs(h-25.)/15.); }
vec3 lightT(vec3 p, vec3 l){
  if(ground(p,l)) return vec3(0.);
  float tm=farHit(p,l,R_T), dt=tm/10.; vec3 d=vec3(0.);
  for(int i=0;i<10;i++) d+=extinction(length(p+l*(float(i)+.5)*dt)-R_G)*dt;
  return exp(-d);
}
float phR(float mu){ return 3./(16.*PI)*(1.+mu*mu); }
float phM(float mu){ float g2=G_*G_; return 3./(8.*PI)*((1.-g2)*(1.+mu*mu))/((2.+g2)*pow(max(1.+g2-2.*G_*mu,1e-4),1.5)); }
void main(){
  // v: elevation with more texels at the horizon
  float v=vUv.y*2.-1.; float el=v*abs(v)*PI*.5; float az=(vUv.x-.5)*2.*PI;
  vec3 rd=vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
  float below=0.;
  if(rd.y<0.){ below=clamp(-rd.y*12.,0.,1.); rd=normalize(vec3(rd.x,.001,rd.z)); }
  vec3 ro=vec3(0.,R_G+.2,0.);
  float tm=farHit(ro,rd,R_T);
  bool moonOn=uNight>.01;
  float muS=dot(rd,uSunDir), muM=dot(rd,uMoon);
  vec3 sS=vec3(0.), sM=vec3(0.), T=vec3(1.); float tp=0.;
  for(int i=0;i<20;i++){
    float f=(float(i)+.5)/20.; float t=tm*f*f; float dt=t-tp; tp=t;
    vec3 p=ro+rd*t; float h=length(p)-R_G;
    vec3 ext=extinction(h); vec3 sr=BR*exp(-h/HR); float sm=BMS*exp(-h/HM);
    vec3 st=exp(-ext*dt); vec3 integ=(1.-st)/max(ext,vec3(1e-7));
    vec3 ls=lightT(p,uSunDir);
    sS+=T*((sr*phR(muS)+sm*phM(muS))*ls+(sr+sm)*ls*.06)*integ;
    if(moonOn){ vec3 lm=lightT(p,uMoon); sM+=T*((sr*phR(muM)+sm*mix(phM(muM),.08,.8))*lm+(sr+sm)*lm*.06)*integ; }
    T*=st;
  }
  vec3 col=sS*SUN_I + sM*SUN_I*.004*uMoonLit;
  // starlit base so a moonless night is never pure black
  float zen=clamp(rd.y,0.,1.);
  vec3 night=vec3(.010,.016,.036);
  col+=(night*mix(1.4,.9,zen)+night*vec3(1.5,2.,2.4)*pow(1.-zen,2.5))*uNight*.3;
  // a touch of saturation and a warm twilight band toward the sun
  float lum=dot(col,vec3(.2126,.7152,.0722));
  col=max(mix(vec3(lum),col,1.08),0.);
  float e=asin(clamp(uSunDir.y,-1.,1.));
  float tw=smoothstep(-.1,0.,e)*(1.-smoothstep(0.,.14,e));
  float toward=.5+.5*dot(normalize(rd.xz+1e-5), normalize(uSunDir.xz+1e-5));
  col=mix(col, col*vec3(1.8,1.12,.81), .25*tw*pow(1.-clamp(abs(rd.y),0.,1.),3.)*toward);
  O=vec4(col*mix(1.,.6,below),1.);
}`;

/** The sky-view map; its texture is published as G.uSkyLUT. */
export function makeAtmosphere() {
  const target = rt(W, H);
  target.texture.wrapS = THREE.RepeatWrapping;
  const pass = new Pass(FS, { uSunDir: G.uSunDir, uMoon: SKYU.uMoon, uMoonLit: SKYU.uMoonLit, uNight: G.uNight });
  G.uSkyLUT.value = target.texture;
  return { render(renderer) { pass.render(renderer, target); } };
}
