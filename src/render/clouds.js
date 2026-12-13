// Volumetric cumulus/stratus + cirrus. Method ported from the author's game Pirates! (sky.gdshader):
// coarse-then-fine march through a shell at 1.5-5 km, sun/moon light marched toward the light,
// cheap multiple scattering, powder. Half resolution with temporal reprojection; a second low-res
// equirect map feeds the water reflections.
import * as THREE from 'three';
import { Pass, rt } from './lib.js';
import { G, COMMON } from './common.js';
import { SKYU } from './sky.js';

const CLOUDS = `
${COMMON}
uniform vec3 uMoon; uniform float uMoonLit, uCover, uSeed;
const float RG=6360., BOT=1.5, MAXD=55.;
float farHit(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; return h<0.?-1.:-b+sqrt(h); }
float cloudType(){ return mix(.6, .82, uOvercast); }
float topKm(){ return mix(2.5, 5.2, cloudType()); }
float density(vec3 p, bool detail){
  float h=length(p)-RG;
  float h01=(h-BOT)/(topKm()-BOT);
  if(h01<=-.1 || h01>=1.) return 0.;
  vec2 wp=p.xz*1000.+vec2(uT*9., uT*3.5);             // the wind carries the field, metres
  float weather=textureLod(uN2, wp/27000.+.21, 0.).r*.75+textureLod(uN2, wp/9000.+.63, 0.).r*.25;
  h01+=(textureLod(uN2, wp/6100., 0.).g-.5)*.16;       // uneven bases
  if(h01<=0.) return 0.;
  float c=uCover;
  float thr=mix(.8,.28,c);
  float cov=smoothstep(thr-.07, thr+.14, weather)*mix(.55,1.,c*c*c);
  cov=max(cov, smoothstep(.8,1.,c)*.85);               // overcast: a continuous deck
  if(cov<=0.) return 0.;
  float t=cloudType();
  float stratus=smoothstep(0.,.08,h01)*(1.-smoothstep(.15,.32,h01));
  float cumulus=smoothstep(0.,.12,h01)*(1.-smoothstep(.4,.95,h01));
  float grad=mix(stratus,cumulus,t);
  vec3 sp=vec3(wp.x, h*1000.+uT*2., wp.y);
  vec4 s=textureLod(uN3, sp/4200., 0.);
  float shape=clamp((s.r-.18)*1.35 + (s.a-.5)*.35, 0., 1.);
  shape=max(shape, smoothstep(.8,1.,c)*(.35+.35*s.r));
  float base=clamp((shape-(1.-cov))/max(cov,.05),0.,1.)*grad;
  if(base<=0.) return 0.;
  if(detail){
    float det=textureLod(uN3, sp/1100., 0.).g*.6+textureLod(uN3, sp/360.+.37, 0.).g*.4;
    base=clamp(base-(1.-det)*.68*(1.-base*.8),0.,1.);
  }
  return base;
}
float hg(float mu, float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(max(1.+g2-2.*g*mu,1e-4),1.5)); }
vec3 airTr(float y){
  float h=max(asin(clamp(y,-1.,1.)),-.035);
  float m=1./(sin(h)+.50572*pow(degrees(h)+6.07995,-1.6364));
  return exp(-(vec3(5.802e-3,13.558e-3,33.1e-3)*8.+vec3(4.4e-3*1.2))*m);
}
// what lights the clouds: the sun (reddened), the afterglow, then the moon
vec3 cloudLight(out vec3 ld, float bias){
  float el=asin(clamp(uSunDir.y,-1.,1.))+bias;
  if(el>-.07){
    ld=uSunDir;
    return 12.*airTr(sin(max(el,0.)))*smoothstep(-.07,.02,el);
  }
  ld=uMoon;
  return vec3(.72,.82,1.)*12.*.004*uMoonLit*9.*smoothstep(-.02,.1,uMoon.y);
}
vec4 clouds(vec3 rd, float jitter, bool cheap){
  if(rd.y<-.005) return vec4(0.,0.,0.,1.);
  vec3 ro=vec3(uCam.x/1000., RG+max(uCam.y,1.)/1000., uCam.z/1000.);
  ro.xz=vec2(0.); vec2 off=uCam.xz/1000.;
  float t0=farHit(ro,rd,RG+BOT-.1*(topKm()-BOT)), t1=min(farHit(ro,rd,RG+topKm()), MAXD);
  vec3 sky=skyAtmos(rd);
  vec3 ld; vec3 light=cloudLight(ld,.026);
  float mu=dot(rd,ld);
  float phase=.7*hg(mu,.78)*1.0 + .3*hg(mu,-.25);
  vec3 ambTop=skyAtmos(vec3(0.,1.,0.)), ambHor=skyAtmos(normalize(vec3(ld.x,.08,ld.z)));
  vec3 scat=vec3(0.); float T=1., hit=-1.;
  if(t0<t1){
    float coarse=clamp((t1-t0)/(cheap?16.:34.), .08, 1.8);
    float fine=clamp(coarse*.28,.045,.45);
    float t=t0+jitter*coarse; bool inside=false; int empty=0;
    int N=cheap?28:72;
    float sigMax=mix(46.,70.,uOvercast);
    for(int i=0;i<N;i++){
      if(t>=t1) break;
      vec3 p=ro+rd*t + vec3(off.x,0.,off.y);
      if(!inside){
        if(density(p,false)>0.){ inside=true; empty=0; t=max(t-coarse+fine*jitter, t0); } else t+=coarse;
        continue;
      }
      float d=density(p,!cheap);
      if(d<=0.){ if(++empty>6) inside=false; t+=fine; continue; }
      empty=0;
      d*=1.-smoothstep(MAXD*.7,MAXD,t);
      if(hit<0.) hit=t;
      float sig=d*sigMax;
      float od=0., prev=0.;
      float LS[5]=float[5](.06,.16,.34,.66,1.25);
      for(int j=0;j<(cheap?3:5);j++){ od+=density(p+ld*LS[j],false)*sigMax*(LS[j]-prev); prev=LS[j]; }
      float tl=mix(exp(-od), exp(-od*.22), .32);
      float powder=1.-.6*exp(-sig*.3);
      float h01=clamp((length(p-vec3(off.x,0.,off.y))-RG-BOT)/(topKm()-BOT),0.,1.);
      vec3 amb=mix(ambHor,ambTop,h01);
      amb=mix(vec3(dot(amb,vec3(.33))),amb,.6)*(.55+.75*h01)*(1.-.55*uRain);
      amb=mix(amb, max(amb, sky*1.25+vec3(.003,.004,.007)), uNight);   // never a black hole against the sky
      vec3 s=light*tl*powder*(phase*2.0+.085)*(1.-.75*uOvercast) + amb + vec3(.8,.85,1.)*uFlash*2.*(.3+h01);
      float st=exp(-sig*fine);
      scat+=T*s*(1.-st); T*=st;
      if(T<.015){ T=0.; break; }
      t+=fine;
    }
  }
  if(hit>0.){
    float aerial=exp(-hit/32.);
    scat=mix(sky*(1.-T), scat, aerial);
  }
  // cirrus, high above, lit a little after sunset
  if(rd.y>.01){
    float tc=farHit(ro,rd,RG+9.);
    vec2 wp=(rd*tc).xz*1000.+uCam.xz+vec2(uT*18.,uT*4.);
    float n1=textureLod(uN3, vec3(wp.x/17000., .37, wp.y/6500.),0.).r;
    float n2=textureLod(uN3, vec3(wp.x/2400., .71, wp.y/2400.),0.).b;
    float n=mix(n1, n1*.72+n2*.28, exp(-tc/30.));
    float dens=smoothstep(.55,.97,n)*exp(-tc/150.)*.55*(1.-uOvercast);
    if(dens>.001){
      vec3 ld2; vec3 l2=cloudLight(ld2,.052);
      vec3 cc=l2*(hg(dot(rd,ld2),.6)*1.2+.05)+ambTop*.8;
      // behind the cumulus
      scat+=T*cc*dens; T*=1.-dens;
    }
  }
  return vec4(scat,T);
}`;

const MAIN = `${CLOUDS}
uniform mat4 uInvVP;
in vec2 vUv; layout(location=0) out vec4 O;
void main(){
  vec4 pn=uInvVP*vec4(vUv*2.-1.,1.,1.);
  vec3 rd=normalize(pn.xyz/pn.w-uCam);
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uSeed*.61803);
  O=clouds(rd,j,false);
}`;

const ENV = `${CLOUDS}
in vec2 vUv; layout(location=0) out vec4 O;
void main(){
  float az=(vUv.x-.5)*TAU, el=vUv.y*vUv.y*PI*.5;
  vec3 rd=vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
  O=clouds(rd,.5,true);
}`;

const RESOLVE = `
uniform sampler2D tCur, tHist; uniform mat4 uInvVP, uPrevVP; uniform vec3 uCam; uniform float uReset;
in vec2 vUv; layout(location=0) out vec4 O;
void main(){
  vec4 c=textureLod(tCur,vUv,0.);
  vec4 w=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(w.xyz/w.w-uCam);
  vec4 pc=uPrevVP*vec4(uCam+rd*20000.,1.); vec2 puv=pc.xy/pc.w*.5+.5;
  if(uReset>.5 || pc.w<=0. || any(lessThan(puv,vec2(0.))) || any(greaterThan(puv,vec2(1.)))){ O=c; return; }
  vec4 h=textureLod(tHist,puv,0.);
  vec2 px=1./vec2(textureSize(tCur,0));
  vec4 mn=c, mx=c;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec4 s=textureLod(tCur,vUv+vec2(x,y)*px,0.); mn=min(mn,s); mx=max(mx,s); }
  O=mix(c, clamp(h,mn,mx), .92);
}`;

const EW = 1024, EH = 320, STRIPS = 16;     // fine enough that the reflection shows soft clouds, not blocks

/** Clouds for a WxH frame. render() returns the accumulated (rgb, transmittance) texture. */
export function makeClouds(W, H, uCover) {
  const cur = rt(W >> 1, H >> 1);
  const hist = [rt(W >> 1, H >> 1), rt(W >> 1, H >> 1)];
  const env = rt(EW, EH);
  env.texture.wrapS = THREE.RepeatWrapping;
  G.uCloudEnv.value = env.texture;
  const base = { uMoon: SKYU.uMoon, uMoonLit: SKYU.uMoonLit, uCover, uSeed: { value: 0 } };
  const march = new Pass(MAIN, Object.assign({ uInvVP: { value: new THREE.Matrix4() } }, base, G));
  const envPass = new Pass(ENV, Object.assign({}, base, G));
  const prevVP = new THREE.Matrix4(), tmp = new THREE.Matrix4();
  const resolve = new Pass(RESOLVE, { tCur: { value: cur.texture }, tHist: { value: null }, uInvVP: { value: new THREE.Matrix4() },
    uPrevVP: { value: prevVP }, uCam: G.uCam, uReset: { value: 1 } });
  let hi = 0, reset = 1, strip = 0;
  return {
    render(renderer, invVP, seed) {
      march.uniforms.uInvVP.value.copy(invVP); march.uniforms.uSeed.value = seed;
      march.render(renderer, cur);
      resolve.uniforms.tHist.value = hist[hi].texture; resolve.uniforms.uInvVP.value.copy(invVP); resolve.uniforms.uReset.value = reset;
      resolve.render(renderer, hist[1 - hi]);
      hi = 1 - hi;
      prevVP.copy(tmp.copy(invVP).invert());
      // the reflection map: whole on the first frame, then one strip per frame
      env.scissorTest = !reset;
      env.scissor.set((EW / STRIPS) * strip, 0, EW / STRIPS, EH);
      envPass.render(renderer, env);
      strip = (strip + 1) % STRIPS;
      reset = 0;
      return hist[hi].texture;
    },
    dispose() { for (const r of [cur, ...hist, env]) r.dispose(); },
  };
}
