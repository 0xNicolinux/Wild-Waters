// the air over the valley: haze, valley mist, cloud, spray at the falls; then the whole picture put together
// Ported from crossps/world-turtle-3js web/air.js (MIT License, Copyright (c) 2026 crossps), used with the author's permission.
// Changes: flat world (no dome), clouds above the peaks, no volcano/black hole; the visible sky comes from sky.js.
import * as THREE from 'three';
import { Pass, rt } from './lib.js';
import { G, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { SKYGLSL, STORMGLSL, SKYU } from './sky.js';

const AIR = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform sampler2D tDepth;
uniform mat4 uInvVP;
uniform float uSeed, uMist, uLakeMist;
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

float mistAt(vec3 p, float alt, float rr, float distanceAlongRay){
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
  float jf=(ma.r+ma.a*.7)*(1.-smoothstep(22.,140.,alt))*.0036*under*uMist;
  float af=ma.g*(1.-smoothstep(10.,70.,alt))*.0026*under*uMist;
  float lake=(1.-smoothstep(2.,40.,alt))*.0022*uMist;
  // Use the existing water mask and drifting noise. Keep the fishing area clear
  // and limit the length of the extra layer so the far bank stays readable.
  if(uLakeMist>0.){
    float height=smoothstep(.05,1.2,alt)*(1.-smoothstep(2.,9.,alt));
    float band=smoothstep(20.,55.,distanceAlongRay)*(1.-smoothstep(240.,560.,distanceAlongRay));
    lake+=.0018*uLakeMist*height*band;
  }
  lake*=textureLod(uMB,uv,2.).a;
  float d=(jf+af+lake)*wisp*smoothstep(-6.,10.,above+6.);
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
  float day=clamp(uSun.y*1.6+.25,0.,1.);
  vec3 hazeAmbient=uSkyCol*vec3(.85,1.02,1.28)*1.05;
  vec3 hazeDirect=uSunCol*(.040+.11*phF)*day;
  vec3 mistDirect=uSunCol*(.055+.19*phF);
  if(t1>t0){
    const int N=64;
    float len=min(t1-t0, 11000.);
    for(int i=0;i<N;i++){
      float u=(float(i)+jit)/float(N);
      float stepScale=len*pow(u,.75);
      float t=t0+stepScale*u;
      float ds=1.75*max(stepScale,len*pow(.004,.75))/float(N);
      if(t>t1) break;
      vec3 p=uCam+rd*t;
      vec2 e=p.xz/vec2(3000.,3000.); float rr=length(e);
      float alt=p.y;
      float inside=1.-smoothstep(.94,1.14,rr);
      float haze=.000062*exp(-max(alt,0.)/330.)*inside*smoothstep(-320.,-40.,alt)*(1.+2.2*uRain);
      float mist=mistAt(p,alt,rr,t);
      float sig=haze+mist;
      if(sig<1e-7) continue;
      float vis=1.;
      if(alt<260. && rr<1.){
        float baked=horizonShadow(p.xz,.05);
        vis=mix(baked,1.,smoothstep(30.,260.,alt));
        if(mist>0. && t<1500.) vis*=sunShadow(p,1.0);
      }
      vec3 hazeCol=hazeAmbient+hazeDirect*vis;
      vec3 mistCol=uSkyCol*1.05+mistDirect*vis;
      vec3 S=(hazeCol*haze+mistCol*mist)/sig;
      float a=exp(-sig*ds);
      L+=T*(1.-a)*S;
      T*=a;
      if(T<.012){ T=0.; break; }
    }
  }
  O=vec4(L,T);
}
`;

const COMP = `
${COMMON}
in vec2 vUv; layout(location=0) out vec4 O;
${SKYGLSL}
${STORMGLSL}
uniform sampler2D tColor, tDepth, tAir, tCloud;
uniform mat4 uInvVP;
uniform float uPix;
void main(){
  vec2 ndc=vUv*2.-1.;
  float depth=textureLod(tDepth,vUv,0.).r;
  vec3 col;
  vec4 cl=vec4(0.,0.,0.,1.);
  if(depth<=0.){
    vec4 pn=uInvVP*vec4(ndc,1.,1.);
    vec3 rd=normalize(pn.xyz/pn.w-uCam);
    col=skyDome(rd,uPix);
    cl=textureLod(tCloud,vUv,0.);
    // stars are points: a thin edge of cloud must already hide them
    col=(col-skyPoints)*cl.a+skyPoints*smoothstep(.35,1.,cl.a)+cl.rgb;
    col+=sunDisc(rd,uPix)*(1.-cl.a)*.55;          // the sun still shows through a passing cloud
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
  // the storm, in front of the air
  vec4 pn2=uInvVP*vec4(ndc,1.,1.);
  vec3 rd2=normalize(pn2.xyz/pn2.w-uCam);
  float tHit=1e9;
  if(depth>0.){ vec4 w=uInvVP*vec4(ndc,depth,1.); tHit=length(w.xyz/w.w-uCam); }
  col+=bolt(rd2,tHit,uPix)*(.35+.65*acc.a);
  if(uRain>.01){
    vec3 rainCol=uSkyCol*2.2+uSunCol*.06+vec3(.6,.65,.8)*uFlash;
    for(int k=0;k<3;k++){
      float r=2.*pow(2.4,float(k));
      vec4 rl=rainLayer(rd2,r,tHit,uPix,float(k));
      col=mix(col, rainCol, clamp(rl.a*(.26-.05*float(k)),0.,1.));
    }
  }
  if(!(col.r+col.g+col.b<1e6)) col=vec3(0.);
  O=vec4(max(col,0.),1.);
}
`;

// Temporal accumulation of the air (the reference averaged several sub-frames per frame; a game frame has
// one): the history is reprojected through the point each pixel sees and clamped to the current frame's
// neighbourhood, so the ray-march dither averages out instead of crawling.
const RESOLVE = `
uniform sampler2D tCur, tHist, tDepth; uniform mat4 uInvVP, uPrevVP; uniform float uReset, uKeep;
in vec2 vUv; layout(location=0) out vec4 O;
void main(){
  vec4 c=textureLod(tCur,vUv,0.);
  float d=textureLod(tDepth,vUv,0.).r;
  vec4 w=uInvVP*vec4(vUv*2.-1., d>0.?d:1e-6, 1.); w/=w.w;
  vec4 pc=uPrevVP*vec4(w.xyz,1.); vec2 puv=pc.xy/pc.w*.5+.5;
  if(uReset>.5 || pc.w<=0. || any(lessThan(puv,vec2(0.))) || any(greaterThan(puv,vec2(1.)))){ O=c; return; }
  vec4 h=textureLod(tHist,puv,0.);
  vec2 px=1./vec2(textureSize(tCur,0));
  vec4 mn=c, mx=c;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec4 s=textureLod(tCur,vUv+vec2(x,y)*px,0.); mn=min(mn,s); mx=max(mx,s); }
  O=mix(c, clamp(h,mn,mx), uKeep);
}`;

/** weather & time-of-day knobs for the air */
export const AIRU = { uCover: { value: .35 }, uMist: { value: .3 }, uLakeMist: { value: 0 }, uFall: { value: new THREE.Vector2() }, uMoon: SKYU.uMoon };

export function makeAir(W, H) {
  const rtAir = rt(W >> 1, H >> 1);
  const hist = [rt(W >> 1, H >> 1), rt(W >> 1, H >> 1)];
  let hi = 0, reset = 1;
  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4();
  const resolve = new Pass(RESOLVE, { tCur: { value: rtAir.texture }, tHist: { value: null }, tDepth: { value: null },
    uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: prevVP }, uReset: { value: 1 }, uKeep: { value: .9 } });
  const air = new Pass(AIR, Object.assign({ tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uSeed: { value: 0 }, uLakeMist: AIRU.uLakeMist, uMist: AIRU.uMist, uFall: AIRU.uFall }, G));
  const comp = new Pass(COMP, Object.assign({ tColor: { value: null }, tDepth: { value: null }, tAir: { value: null }, tCloud: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uPix: { value: .001 } }, SKYU, G));
  return {
    dispose() { for (const t of [rtAir, ...hist]) t.dispose(); },
    render(renderer, solid, out, invVP, pix, seed, cloudTex) {
      comp.uniforms.tCloud.value = cloudTex;
      air.uniforms.tDepth.value = solid.depthTexture; air.uniforms.uInvVP.value.copy(invVP); air.uniforms.uSeed.value = seed;
      air.render(renderer, rtAir);
      const r = resolve.uniforms;
      r.tHist.value = hist[hi].texture; r.tDepth.value = solid.depthTexture; r.uInvVP.value.copy(invVP); r.uReset.value = reset;
      resolve.render(renderer, hist[1 - hi]);
      hi = 1 - hi; reset = 0;
      prevVP.copy(vp.copy(invVP).invert());
      comp.uniforms.tAir.value = hist[hi].texture;
      comp.uniforms.tColor.value = solid.texture; comp.uniforms.tDepth.value = solid.depthTexture;
      comp.uniforms.uInvVP.value.copy(invVP); comp.uniforms.uPix.value = pix;
      comp.render(renderer, out);
    },
  };
}
