// the air over the valley: haze, valley mist, cloud, spray at the falls; then the whole picture put together
// Ported from crossps/world-turtle-3js web/air.js (MIT License, Copyright (c) 2026 crossps), used with the author's permission.
// Changes: flat world (no dome), clouds above the peaks, no volcano/black hole; the visible sky is skySoft with sun, moon and stars.
import * as THREE from 'three';
import { Pass, rt } from './lib.js';
import { G, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';

const AIR = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform sampler2D tDepth;
uniform mat4 uInvVP;
uniform float uSeed, uCover, uMist;
uniform vec2 uFall;
in vec2 vUv; layout(location=0) out vec4 O;

float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 ellip(vec3 ro, vec3 rd, vec3 c, vec3 r){
  vec3 o=(ro-c)/r, d=rd/r;
  float a=dot(d,d), b=dot(o,d), k=dot(o,o)-1.;
  float h=b*b-a*k;
  if(h<0.) return vec2(1e9,-1e9);
  h=sqrt(h); return vec2((-b-h)/a,(-b+h)/a);
}

// cloud density (per metre) at a point
float cloudAt(vec3 p, float alt, float rr, bool detail){
  float d=0.;
  float k=smoothstep(900.,1000.,alt)*smoothstep(1500.,1250.,alt)*smoothstep(1.06,.88,rr);
  if(k>0.){
    float weather=textureLod(uN2, p.xz/5200.+vec2(uT*.0016,.13), 0.).r;
    float cov=smoothstep(.62-.34*uCover,.86-.2*uCover,weather);
    if(cov>0.){
      float shape=textureLod(uN3, p/1100.+vec3(uT*.005,0.,uT*.0025), 0.).r;
      float v=shape*k-(1.-cov*.85);
      if(v>0.){
        if(detail){ float det=textureLod(uN3, p/270.+vec3(0.,uT*.011,0.), 0.).g; v-=(1.-det)*.27*(1.-v*.7); float det2=textureLod(uN3, p/92.+vec3(uT*.03,0.,0.), 0.).g; v-=(1.-det2)*.06; }
        d+=max(v,0.)*.022;
      }
    }
  }
  return d;
}
float mistAt(vec3 p, float alt, float rr, out float wj_){
  wj_=0.;
  if(rr>1. || alt>260.) return 0.;
  vec2 uv=tuv(p.xz);
  vec4 ma=textureLod(uMA,uv,2.);
  float rel=textureLod(uRelief,uv,0.).r;
  float above=alt-max(rel,0.);
  float under=smoothstep(-14.,-2.,above);
  if(under<=0.) return 0.;
  float n=textureLod(uN3, p/430.+vec3(uT*.012,0.,uT*.007), 0.).r;
  float n2=textureLod(uN3, p/120.+vec3(uT*.03,-uT*.006,0.), 0.).g;
  float wisp=clamp((n*1.25+n2*.5-.78)*2.4,0.,1.);
  float jf=(ma.r+ma.a*.7)*smoothstep(140.,22.,alt)*.0036*under*uMist;
  float af=ma.g*smoothstep(70.,10.,alt)*.0026*under*uMist;
  float lake=textureLod(uMB,uv,2.).a*smoothstep(40.,2.,alt)*.0022*uMist;
  float d=(jf+af+lake)*wisp*smoothstep(-6.,10.,above+6.);
  wj_=ma.r;
  // spray boiling up under the falls
  vec3 q=(p-vec3(uFall.x, 14., uFall.y-60.))/vec3(70.,48.,60.);
  float s=1.-dot(q,q);
  if(s>0.) d+=s*s*.030*clamp(textureLod(uN3, p/80.+vec3(0.,-uT*.22,uT*.05),0.).r*1.7-.45,0.,1.);
  return d;
}

void main(){
  vec2 ndc=vUv*2.-1.;
  float depth=textureLod(tDepth,vUv,0.).r;
  vec4 pn=uInvVP*vec4(ndc,1.,1.);
  vec3 near=pn.xyz/pn.w;
  vec3 rd=normalize(near-uCam);
  float tHit=1e9;
  if(depth>0.){ vec4 w=uInvVP*vec4(ndc,depth,1.); tHit=length(w.xyz/w.w-uCam); }

  vec3 L=vec3(0.); float T=1.;
  vec2 sp=ellip(uCam, rd, vec3(0.,-300.,0.), vec3(4200.,1900.,4200.));
  float t0=max(sp.x,0.), t1=min(sp.y,tHit);
  float jit=fract(ign(gl_FragCoord.xy)+uSeed*.61803);
  float mu=dot(rd,uSun);
  float phF=(1.-.62*.62)/pow(1.+.62*.62-2.*.62*mu,1.5);      // forward lobe
  float phC=(1.-.7*.7)/pow(1.+.7*.7-2.*.7*mu,1.5);
  float fade=1.;
  float airless=0.;
  if(t1>t0 && fade>0.){
    const int N=64;
    float len=min(t1-t0, 11000.);
    float prev=t0;
    for(int i=0;i<N;i++){
      float u=(float(i)+jit)/float(N);
      float t=t0+len*pow(u,1.75);
      float next=t0+len*pow((float(i)+1.)/float(N),1.75);
      float ds=len*1.75*pow(max(u,.004),.75)/float(N);
      if(t>t1) break;
      vec3 p=uCam+rd*t;
      vec2 e=p.xz/vec2(3000.,3000.); float rr=length(e);
      float alt=p.y;
      float inside=smoothstep(1.14,.94,rr);
      float haze=.000062*exp(-max(alt,0.)/330.)*inside*smoothstep(-320.,-40.,alt)*(1.+2.2*uRain);
      float wj_;
      float mist=mistAt(p,alt,rr,wj_);
      float cloud=cloudAt(p,alt,rr,t<3500.);
      float sig=(haze+mist+cloud)*fade;
      if(sig<1e-7) continue;
      float vis=1.;
      if(alt<260. && rr<1.){
        vec2 sxz=p.xz+uSun.xz/max(uSun.y,.2)*0.;
        float baked=horizonShadow(sxz,.05);
        vis=mix(baked,1.,smoothstep(30.,260.,alt));
        if(mist>0. && t<1500.) vis*=sunShadow(p,1.0);
      }
      float cvis=1.;
      if(cloud>1e-5){
        float od=0.; float st=28.; vec3 lp=p;
        for(int j=0;j<4;j++){ lp+=uSun*st; vec2 le=lp.xz/vec2(3000.,3000.); od+=cloudAt(lp,lp.y,length(le),false)*st; st*=1.9; }
        cvis=exp(-od*.9)*.85+.15*exp(-od*.12);
      }
      float day=clamp(uSun.y*1.6+.25,0.,1.);
      vec3 hazeCol=uSkyCol*vec3(.85,1.02,1.28)*mix(vec3(1.05),vec3(.8,1.25,1.7),airless) + uSunCol*(.040+.11*phF)*vis*day*(1.-.55*airless);
      vec3 mistCol=uSkyCol*1.05+uSunCol*(.055+.19*phF)*vis;
      vec3 cloudCol=mix(uSkyCol,vec3(.7,.55,.5),.25)*(.45+.75*smoothstep(320.,560.,alt)) + uSunCol*(.17+.20*phC)*cvis;
      cloudCol+=vec3(.8,.85,1.)*uFlash*3.;
      vec3 S=(hazeCol*haze+mistCol*mist+cloudCol*cloud)*fade/max(sig,1e-7);
      float a=exp(-sig*ds);
      L+=T*(1.-a)*S;
      T*=a;
      if(T<.012){ T=0.; break; }
    }
  }
  O=vec4(L,T);
}
`;

export const SKYGLSL = `
uniform vec3 uMoon;
vec3 skyDome(vec3 rd, float px){
  vec3 col=skySoft(rd);
  float s=dot(rd,uSun);
  // the sun's disc, sized to the pixel so it stays crisp
  col+=uSunCol*8.*smoothstep(.99985-px*2.,.99985,s)*(1.-uNight);
  float m=dot(rd,uMoon);
  col+=vec3(.9,.92,1.)*1.6*smoothstep(.99965-px*2.,.99965,m)*uNight;
  col+=vec3(.12,.15,.25)*pow(max(m,0.),40.)*uNight;
  if(uNight>.01 && rd.y>0.){
    vec3 c=floor(rd*480.); float h=hash13(c);
    col+=vec3(.85,.9,1.)*step(.9972,h)*(.5+.5*sin(uT*2.+h*60.))*uNight*smoothstep(0.,.25,rd.y)*1.5;
  }
  col=mix(col, uHorCool*.5, smoothstep(0.,-.3,rd.y));
  return col+vec3(.7,.75,.9)*uFlash;
}
`;

const COMP = `
${COMMON}
${SKYGLSL}
uniform sampler2D tColor, tDepth, tAir;
uniform mat4 uInvVP;
uniform float uPix;
in vec2 vUv; layout(location=0) out vec4 O;
void main(){
  vec2 ndc=vUv*2.-1.;
  float depth=textureLod(tDepth,vUv,0.).r;
  vec3 col;
  if(depth<=0.){
    vec4 pn=uInvVP*vec4(ndc,1.,1.);
    vec3 rd=normalize(pn.xyz/pn.w-uCam);
    col=skyDome(rd,uPix);
  } else col=textureLod(tColor,vUv,0.).rgb;
  // bring the half-size air up without bleeding across silhouettes
  vec2 hs=vec2(textureSize(tAir,0));
  vec2 p=vUv*hs-.5, f=fract(p), i=floor(p);
  vec4 acc=vec4(0.); float wsum=0.;
  float zc=depth>0.?depth:0.;
  for(int y=0;y<2;y++) for(int x=0;x<2;x++){
    vec2 uv=(i+vec2(x,y)+.5)/hs;
    float z=textureLod(tDepth,uv,0.).r;
    float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y);
    float rel=abs(z-zc)/max(max(z,zc),1e-9);
    w*=1./(1.+rel*rel*60.)+1e-4;
    acc+=textureLod(tAir,uv,0.)*w; wsum+=w;
  }
  acc/=wsum;
  col=col*acc.a+acc.rgb;
  if(!(col.r+col.g+col.b<1e6)) col=vec3(0.);
  O=vec4(max(col,0.),1.);
}
`;

/** weather & time-of-day knobs for the air */
export const AIRU = { uCover: { value: .35 }, uMist: { value: .3 }, uFall: { value: new THREE.Vector2() }, uMoon: { value: new THREE.Vector3(0, 1, 0) } };

export function makeAir(W, H) {
  const rtAir = rt(W >> 1, H >> 1);
  const air = new Pass(AIR, Object.assign({ tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uSeed: { value: 0 }, uCover: AIRU.uCover, uMist: AIRU.uMist, uFall: AIRU.uFall }, G));
  const comp = new Pass(COMP, Object.assign({ tColor: { value: null }, tDepth: { value: null }, tAir: { value: rtAir.texture }, uInvVP: { value: new THREE.Matrix4() }, uPix: { value: .001 }, uMoon: AIRU.uMoon }, G));
  return {
    render(renderer, solid, out, invVP, pix, seed) {
      air.uniforms.tDepth.value = solid.depthTexture; air.uniforms.uInvVP.value.copy(invVP); air.uniforms.uSeed.value = seed;
      air.render(renderer, rtAir);
      comp.uniforms.tColor.value = solid.texture; comp.uniforms.tDepth.value = solid.depthTexture;
      comp.uniforms.uInvVP.value.copy(invVP); comp.uniforms.uPix.value = pix;
      comp.render(renderer, out);
    },
  };
}
