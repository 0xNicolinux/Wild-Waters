// The lake surface and the stream above the falls.
// Shading ported from the water branch of crossps/world-turtle-3js web/terrain.js
// (MIT License, Copyright (c) 2026 crossps), used with the author's permission.
// The surface is real geometry: Gerstner waves (src/game/waves.js mirrors them for gameplay), a ripple
// simulation around the player, and rain rings further out (rings after the author's game Pirates!).
// Changes: drawn as its own pass over the opaque scene, whose colour/depth stand in for the reference's
// in-shader "floor" (so fish and the lit lake bed show through); interactive ripples (float, fish, boat, rain).
import * as THREE from 'three';
import { mat, Pass, rt } from './lib.js';
import { G, U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { waveSet, windScale } from '../game/waves.js';
import { makeRipples } from './ripples.js';
import CFG from '../data/water.json';
import { SKYU } from './sky.js';

const NW = CFG.waves.length;
const REFLECTION_STEPS = 18;

// The grid follows the camera: dense underfoot, coarse toward the far shore.
const VS = `
in vec3 position;
${COMMON}
${TERRAIN_GLSL}
uniform float uLevel, uStream, uScale;
uniform vec4 uWave[${NW}];      // dirX, dirZ, k, amplitude
uniform vec2 uWave2[${NW}];     // omega, steepness
out vec3 vW; out vec4 vClip; out vec2 vSlope; out float vCrest;
void main(){
  vec3 p=vec3(position.x+uCam.x, uLevel, position.z+uCam.z);
  float dist=length(p.xz-uCam.xz);
  vSlope=vec2(0.); vCrest=0.;
  if(uStream<.5){
    float depth=uLevel-textureLod(uRelief,tuv(p.xz),0.).r;
    float shore=smoothstep(.1,${CFG.shoreFadeDepth.toFixed(2)},depth);
    vec3 d=vec3(0.);
    for(int i=0;i<${NW};i++){
      vec4 w=uWave[i]; vec2 w2=uWave2[i];
      float len=TAU/w.z;
      float a=w.w*uScale*shore*(1.-smoothstep(len*14.,len*40.,dist));   // fade before the grid can't hold it
      float ph=w.z*dot(w.xy,p.xz)-w2.x*uT;
      float c=cos(ph), s=sin(ph);
      d+=vec3(w2.y*a*w.x*c, a*s, w2.y*a*w.y*c);
      vSlope+=w.xy*w.z*a*c;
      vCrest+=a*s;
    }
    p+=d;
  }
  vW=p; vClip=projectionMatrix*viewMatrix*vec4(p,1.); gl_Position=vClip;
}`;

const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform sampler2D tRefr;          // rgb: opaque scene, a: its distance from the camera
uniform int uReflectionSteps;
uniform vec2 uReflectionStride;    // second step length, geometric growth
uniform sampler2D tRip;           // ripple heightfield around the player
uniform vec4 uRipFrame;           // centre xz, width, texel (uv)
uniform float uLevel, uStream;
uniform vec3 uMoonDir;
in vec3 vW; in vec4 vClip; in vec2 vSlope; in float vCrest;
layout(location=0) out vec4 O;
// slope of the noise, read at the mip that matches the pixel (px = metres per pixel): read at full size from far
// away, every pixel lands on an unrelated bump and the lake turns to grain
vec2 bump(vec2 xz, float s, float h, float px){
  float lod=max(log2(px*1024./s)+.5, 0.);
  vec2 uv=xz/s; float e=1.5/1024.*exp2(lod);
  float c=textureLod(uN2,uv,lod).g, x=textureLod(uN2,uv+vec2(e,0),lod).g, z=textureLod(uN2,uv+vec2(0,e),lod).g;
  return vec2(x-c,z-c)*h/(e*s);
}
// raindrop rings in hashed cells, one drop per cell per cycle
vec2 rainRings(vec2 p, float cell, float period, inout float spl){
  vec2 g=vec2(0.), q=p/cell, c=floor(q);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 cc=c+vec2(i,j); float r0=hash12(cc+31.7);
    float tt=uT/period+r0, n=floor(tt), ph=fract(tt);
    vec2 o=cc+hash22(cc+n*7.13);
    vec2 d=(q-o)*cell; float l=length(d), R=ph*cell*1.1;
    float x=(l-R)/.035;
    float on=step(hash12(cc+n),uRain);
    g+=d/(l+1e-3)*(-x*exp(-x*x*.5))*(1.-ph)*(1.-ph)*on;
    spl+=exp(-l*l/.0022)*(1.-smoothstep(.0,.09,ph))*on + exp(-x*x)*(1.-ph)*(1.-ph)*on*.28;
  }
  return g;
}
float ggx(vec3 N, vec3 V, vec3 L, float a){
  vec3 H=normalize(V+L);
  float nh=max(dot(N,H),0.), nv=max(dot(N,V),1e-3), nl=max(dot(N,L),0.), vh=max(dot(V,H),0.);
  float a2=a*a, d=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*d*d);
  float G1=nv/(nv*(1.-a*.5)+a*.5), G2=nl/(nl*(1.-a*.5)+a*.5);
  float F=.02+.98*pow(1.-vh,5.);
  return D*G1*G2*F/(4.*nv+1e-3);
}
uniform vec4 uSurf;      // chop, chop per wind, drift, glint smoothing
uniform vec3 uSurfFar;   // flattening: start, end, share kept
uniform vec2 uFoam;      // white at the lake shore, streaks on wave crests (0 = none)
// the boat's hull, seen from above: the lake is not drawn inside it (hullHalf in src/game/boat.js)
uniform vec4 uHull;      // x, z, sin yaw, cos yaw
uniform vec2 uHullSize;  // half length, half beam at the waterline
bool inHull(vec2 p){
  if(uHullSize.x<=0.) return false;
  vec2 d=p-uHull.xy;
  float u=dot(d,uHull.zw)/uHullSize.x, side=d.x*uHull.w-d.y*uHull.z;
  if(abs(u)>=1.) return false;
  float half_=u>=0.?pow(1.-u*u,.65):1.-.45*u*u*u*u;
  return abs(side)<half_*uHullSize.y;
}
void main(){
  vec2 xz=vW.xz;
  if(uStream<.5 && inHull(xz)) discard;
  vec2 uv=tuv(xz);
  vec4 mb=textureLod(uMB,uv,0.);
  float rel=textureLod(uRelief,uv,0.).r;
  if(uStream>.5){ if(mb.g<.4) discard; } else if(rel>vW.y+.03) discard;
  vec3 V=uCam-vW; float dist=length(V); V/=dist;
  vec2 suv=vClip.xy/vClip.w*.5+.5;
  vec4 scene=textureLod(tRefr,suv,0.);
  float thick=max(scene.a-dist,0.);
  float depth=uStream>.5 ? 1.6 : max(vW.y-rel,.01);
  float sh=horizonShadow(xz,.035)*(dist<5200.?sunShadow(vW+vec3(0.,.6,0.),1.4):1.);

  // ---- surface slope: swells from the vertices, wind chop, ripples, rain
  float fw=length(fwidth(xz));                         // metres per pixel here
  float k1=1.-smoothstep(.012,.07,fw/17.), k2=1.-smoothstep(.012,.07,fw/4.7), k3=1.-smoothstep(.012,.07,fw/1.3);
  vec2 flow=uStream>.5 ? vec2(0.,-uT*2.2) : vec2(0.);
  // calm by default: the ruffle grows with the wind, travels slowly and flattens into the distance
  float rough=uSurf.x+uSurf.y*max(uWind-1.,0.), td=uT*uSurf.z;
  float farFlat=mix(1., uSurfFar.z, smoothstep(uSurfFar.x, uSurfFar.y, dist)*clamp(2.-uWind,0.,1.));
  // Skip three texture reads for each band that has faded below pixel resolution.
  vec2 chop=vec2(0.);
  if(k1>0.) chop+=bump(xz+vec2(td*1.5,td*.9)+flow,17.,.10,fw)*k1;
  if(k2>0.) chop+=bump(xz-vec2(td*.9,-td*1.2)+flow,4.7,.030,fw)*k2;
  if(k3>0.) chop+=bump(xz+vec2(-td*.45,td*.7)+flow,1.3,.0065,fw)*k3;
  vec2 wg=(vSlope+chop*rough)*farFlat;
  float foamSim=0.;
  vec2 ru=(xz-uRipFrame.xy)/uRipFrame.z+.5;
  float inSim=0., ripLight=0.;
  if(all(greaterThan(ru,vec2(.01)))&&all(lessThan(ru,vec2(.99)))){
    float e=uRipFrame.w, m=uRipFrame.z*e;
    float hx=textureLod(tRip,ru+vec2(e,0.),0.).r-textureLod(tRip,ru-vec2(e,0.),0.).r;
    float hz=textureLod(tRip,ru+vec2(0.,e),0.).r-textureLod(tRip,ru-vec2(0.,e),0.).r;
    vec2 ed=smoothstep(vec2(0.),vec2(.12),ru)*(1.-smoothstep(vec2(.88),vec2(1.),ru));
    inSim=ed.x*ed.y;
    wg+=vec2(hx,hz)/(2.*m)*inSim*7.;
    vec2 ripple=textureLod(tRip,ru,0.).rg;
    ripLight=ripple.r*inSim;
    foamSim=smoothstep(.05,.14,abs(ripple.g))*inSim;
  }
  float splash=0.;
  if(uRain>.01 && dist<90.){
    float near=1.-smoothstep(25.,90.,dist);
    wg+=(rainRings(xz,.55,.85,splash)+rainRings(xz+13.1,.9,1.1,splash))*near*(1.-inSim*.4)*.5;
    splash*=1.-smoothstep(10.,45.,dist);
  }
  vec3 N=normalize(vec3(-wg.x, 1., -wg.y));
  float nv=clamp(dot(N,V),.001,1.);
  float F=.02+.98*pow(1.-nv,5.);
  F=mix(F, F*.6+.05, uRain*.5);                        // a rain-beaten surface scatters

  // ---- the water body: absorption over the path to the bed, scattering for the rest
  vec2 ruv=clamp(suv+wg*min(thick,3.)*.035,.001,.999);
  vec4 under=textureLod(tRefr,ruv,0.);
  if(under.a<dist) under=scene;
  float path=max(under.a-dist,0.)+depth*.4;
  vec3 trans=exp(-vec3(.55,.19,.14)*path);
  float sunUp=clamp(uSun.y*1.6,0.,1.);
  vec3 lightIn=uSunCol*.20*sunUp*mix(.35,1.,sh)+uSkyCol*.9;
  vec3 deep=(uStream>.5?vec3(.030,.085,.070):vec3(.010,.052,.062))*lightIn;
  // light through the back of a wave toward the sun
  float sss=pow(max(dot(V,-uSun),0.),4.)*max(vCrest*9.+.25,0.)*(.5+.5*(1.-nv));
  deep+=vec3(.02,.20,.17)*uSunCol*sss*.12*sunUp;
  // Fine sunlight on submerged objects, over the broad caustics in
  // the terrain shader. Keep the pattern anchored near the refracted hit.
  if(uReflectionSteps>8 && uStream<.5 && depth<2.6 && uSunDir.y>0. && uOvercast<1.){
    float reach=uReflectionSteps>=18 ? 42. : 24.;
    float light=sh*smoothstep(.0,.5,uSunDir.y)*(1.-uOvercast)*(1.-smoothstep(reach*.6,reach,dist));
    light*=smoothstep(.06,.38,under.a-dist)*(1.-smoothstep(.7,2.6,depth))*(1.-smoothstep(.025,.09,fw));
    if(light>0.){
      vec2 p=(xz-V.xz*(under.a-dist)+wg*.45+uSunDir.xz*depth*.45)/10.;
      float lod=max(0.,log2(max(fw*102.4,1.)));
      vec2 net=textureLod(uN2,p+uT*vec2(.012,-.009),lod).rg;
      net+=textureLod(uN2,p.yx*1.3+uT*vec2(-.007,.011),lod+.38).gr;
      float line=min(abs(net.x-1.),abs(net.y-1.));
      float glint=1.-smoothstep(.006,.065+fw*.4,line);
      under.rgb*=1.+light*(glint*.44-.07);
    }
  }
  vec3 body=under.rgb*trans+deep*(1.-trans);

  // ---- reflection: sky and clouds, with the far bank marched over the height field
  vec3 R=reflect(-V,N); if(R.y<.015) R=normalize(vec3(R.x,.015+(.015-R.y)*.4,R.z));
  vec3 refl=skySoft(R);
  {
    vec3 R0=reflect(-V,normalize(vec3(-wg.x*.25,1.,-wg.y*.25))); R0.y=max(R0.y,.015); R0=normalize(R0);
    vec3 rp=vec3(vW.x, vW.y+.3, vW.z); float stp=2.5;
    for(int i=0;i<uReflectionSteps;i++){
      rp+=R0*stp;
      stp=i==0 ? uReflectionStride.x : stp*uReflectionStride.y;
      vec2 q=tuv(rp.xz);
      float rh=textureLod(uRelief,q,1.).r;
      vec4 m=textureLod(uMA,q,1.);
      float wat=textureLod(uMB,q,1.).a;
      float canopy=(m.r*19.+m.g*13.+m.b*4.+m.a*3.)*(1.-smoothstep(.05,.5,wat))*(1.-smoothstep(250.,420.,rh));
      canopy*=.55+.9*textureLod(uN2,rp.xz/23.,0.).g;     // ragged tree line
      if(rp.y<max(rh,uLevel-50.)+canopy && max(rh,0.)+canopy>uLevel+.4){
        vec3 leafC=mix(vec3(.018,.045,.022), vec3(.14,.07,.02), m.g/(m.g+m.r+m.a+.001));
        leafC=mix(leafC, vec3(.09,.09,.10), max(m.b, smoothstep(200.,380.,rh)));
        vec3 far=leafC*(uSunCol*.25*sh+uSkyCol*1.2);
        refl=mix(far, refl, smoothstep(500.,2600.,length(rp-vW))*.7);
        break;
      }
    }
  }
  vec3 col=mix(body, refl, F);

  // ---- sun and moon glitter, wider where the waves are too small to see
  float a=mix(.09,.34,smoothstep(.01,.5,fw))+.06*uRain;
  // where the slope changes faster than the pixels, spread the glint instead of letting it sparkle
  vec3 dNx=dFdx(N), dNy=dFdy(N);
  a=min(sqrt(a*a+min((dot(dNx,dNx)+dot(dNy,dNy))*uSurf.w,.12)),.6);
  col+=uSunCol*min(ggx(N,V,uSun,a),.6)*sh*(1.-uNight)*(1.-.95*uOvercast)*2.4;
  col+=vec3(.55,.65,.9)*min(ggx(N,V,uMoonDir,a*1.3),1.2)*uNight*(1.-.9*uOvercast)*.35;

  // ---- foam: soft broken lace at the shore, streaks on the stream and in a blow
  float foam=foamSim*.35;
  float wind=smoothstep(1.,2.4,uWind);
  // A still lake has no breaking surf. A wake or a gust leaves broken
  // ribbons that follow the depth contour and drift back with the wash.
  float wash=max(uFoam.x,max(wind*.55,foamSim*.7));
  if(uStream>.5){
    foam=max(foam,smoothstep(.62,.82,texture(uN2,xz/9.+vec2(0.,uT*.25)).g)*.7);
  } else if(wash>0. && depth<.6 && fw<.18){
    float lod=log2(max(fw*128.,1.));
    vec2 lace=textureLod(uN2,xz/8.+uT*vec2(.019,-.013),lod).rg;
    if(uReflectionSteps>8) lace=mix(lace,textureLod(uN2,xz/3.2-uT*.022,lod+1.32).rg,.32);
    float edge=.12+.19*lace.x+.065*sin(uT*1.8+lace.y*5.);
    float ribbon=1.-smoothstep(.012,.10+fw*.3,abs(depth-edge));
    float flecks=smoothstep(.30,.72,lace.y);
    foam=max(foam,wash*ribbon*flecks*(1.-smoothstep(.06,.18,fw)));
  }
  if(uFoam.y>0. && wind>0.){
    float streak=texture(uN2,xz/vec2(31.,7.)+vec2(uT*.02)).g;
    float flecks=texture(uN2,xz/.9-vec2(uT*.05)).g;
    foam=max(foam,smoothstep(.62,.9,streak)*smoothstep(.05,.11,vCrest)*flecks*wind*uFoam.y);
  }
  col=mix(col, vec3(.8,.84,.86)*(uSunCol*.20*sh+uSkyCol*.9), clamp(foam,0.,1.));
  col=mix(col, vec3(.75,.8,.86)*(uSkyCol*1.3+uSunCol*.12), clamp(splash,0.,1.)*.75);
  col*=1.+clamp(ripLight*15.,-.35,.6);             // crests catch the sky, troughs darken
  // the waterline itself is soft: thin water shows the bed
  col=mix(scene.rgb, col, uStream>.5?1.:smoothstep(.0,.12,depth));
  O=vec4(col,1.);
}`;

/** polar grid around the origin: rings spaced closely near the centre */
function radialGrid(sectors, rings, rMax) {
  const pos = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const r = 0.35 * j + (rMax - 0.35 * rings) * (j / rings) ** 4;
    for (let i = 0; i < sectors; i++) {
      const a = (i / sectors) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < sectors; i++) {
      const a = j * sectors + i, b = j * sectors + ((i + 1) % sectors), c = a + sectors, d = b + sectors;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Water: copies the opaque scene, then draws the lake and the plateau stream over it. */
export function makeWater(W, H) {
  const rtRefr = rt(W, H, { type: THREE.FloatType });
  const copy = new Pass(`uniform sampler2D tC, tD; uniform mat4 uInvVP; uniform vec3 uCam; in vec2 vUv; layout(location=0) out vec4 O;
    void main(){ float d=textureLod(tD,vUv,0.).r; float dist=1e6;
      if(d>0.){ vec4 w=uInvVP*vec4(vUv*2.-1.,d,1.); dist=length(w.xyz/w.w-uCam); }
      O=vec4(textureLod(tC,vUv,0.).rgb, dist); }`,
  { tC: { value: null }, tD: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uCam: G.uCam });
  const set = waveSet(CFG);
  const ripples = makeRipples(CFG.ripples);
  const scale = { value: 1 };
  const extra = {
    uReflectionSteps: { value: REFLECTION_STEPS }, uReflectionStride: { value: new THREE.Vector2(3.25, 1.3) },
    tRefr: { value: rtRefr.texture }, tRip: { value: ripples.texture }, uRipFrame: { value: ripples.frame },
    uWave: { value: set.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3])) },
    uWave2: { value: set.map((w) => new THREE.Vector2(w[4], w[5])) }, uScale: scale, uMoonDir: SKYU.uMoon,
    uHull: { value: new THREE.Vector4() }, uHullSize: { value: new THREE.Vector2() },
    uSurf: { value: new THREE.Vector4(CFG.surface.chop, CFG.surface.chopPerWind, CFG.surface.drift, CFG.surface.smoothing) },
    uSurfFar: { value: new THREE.Vector3(CFG.surface.farStart, CFG.surface.farEnd, CFG.surface.farKeep) },
    uFoam: { value: new THREE.Vector2(CFG.surface.shoreFoam, CFG.surface.crestFoam) },
  };
  const lakeMat = mat(VS, FS, U({ ...extra, uLevel: { value: 0 }, uStream: { value: 0 } }), { side: THREE.DoubleSide });
  const streamMat = mat(VS, FS, U({ ...extra, uLevel: G.uPlateau, uStream: { value: 1 } }), { side: THREE.DoubleSide });
  const grid = radialGrid(384, 220, 4200);
  const lake = new THREE.Mesh(grid, lakeMat);
  const stream = new THREE.Mesh(grid, streamMat);
  const scene = new THREE.Scene();
  for (const m of [lake, stream]) { m.frustumCulled = false; scene.add(m); }
  let last = G.uT.value;
  return {
    scene,
    /** Keep the first and last ray samples fixed as the preset changes. */
    setReflectionSteps(steps = REFLECTION_STEPS) {
      const n = THREE.MathUtils.clamp(Math.round(steps), 2, REFLECTION_STEPS);
      // The first sample is always at 2.5 m. Respace the remaining geometric series
      // so the sum of its lengths still reaches the opposite shore.
      const growth = 1.3 ** ((REFLECTION_STEPS - 1) / (n - 1));
      extra.uReflectionSteps.value = n;
      extra.uReflectionStride.value.set(3.25 * (growth - 1) / 0.3, growth);
    },
    /** Disturb the surface at (x,z). strength 0..2 */
    ripple(x, z, s = 1) { ripples.splash(x, z, 0.07 * s, 0.3); },
    /** keeps the surface out of a hull: centre, heading and half sizes at the waterline */
    setHull(x, z, yaw, halfLength, halfBeam) { extra.uHull.value.set(x, z, Math.sin(yaw), Math.cos(yaw)); extra.uHullSize.value.set(halfLength, halfBeam); },
    /** raw splash: depth of the dent (m) and radius (m) — bobber, fish, boat hull */
    splash: ripples.splash,
    /** @param {THREE.Vector3} [focus] the simulation window's centre (the player) */
    render(renderer, solid, camera, invVP, focus) {
      const dt = G.uT.value - last; last = G.uT.value;
      const at = focus && focus.lengthSq() > 0 ? focus : camera.position;
      ripples.update(renderer, at.x, at.z, dt, G.uRain.value);
      extra.tRip.value = ripples.texture;
      scale.value = windScale(CFG, G.uWind.value);
      copy.uniforms.tC.value = solid.texture; copy.uniforms.tD.value = solid.depthTexture; copy.uniforms.uInvVP.value.copy(invVP);
      copy.render(renderer, rtRefr);
      renderer.setRenderTarget(solid);
      renderer.render(scene, camera);
    },
    setSize(w, h) { rtRefr.setSize(w, h); },
    dispose() { rtRefr.dispose(); },
  };
}
