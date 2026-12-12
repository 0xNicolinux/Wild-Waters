// The lake surface and the stream above the falls.
// Shading ported from the water branch of crossps/world-turtle-3js web/terrain.js
// (MIT License, Copyright (c) 2026 crossps), used with the author's permission.
// Changes: drawn as its own pass over the opaque scene, whose colour/depth stand in for the reference's
// in-shader "floor" (so fish and the lit lake bed show through); interactive ripples (float, fish, boat, rain).
import * as THREE from 'three';
import { mat, Pass, rt } from './lib.js';
import { G, U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';

const MAXR = 24;

const VS = `
in vec3 position;
${COMMON}
out vec3 vW; out vec4 vClip;
uniform float uLevel;
void main(){ vW=vec3(position.x, uLevel, position.z); vClip=projectionMatrix*viewMatrix*vec4(vW,1.); gl_Position=vClip; }`;

const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform sampler2D tRefr;          // rgb: opaque scene, a: its distance from the camera
uniform float uLevel, uStream;
uniform vec4 uRip[${MAXR}];
in vec3 vW; in vec4 vClip;
layout(location=0) out vec4 O;
vec2 bump(vec2 xz, float s, float h){
  vec2 uv=xz/s; float e=1.5/1024.;
  float c=textureLod(uN2,uv,0.).g, x=textureLod(uN2,uv+vec2(e,0),0.).g, z=textureLod(uN2,uv+vec2(0,e),0.).g;
  return vec2(x-c,z-c)*h/(e*s);
}
vec2 rainRipple(vec2 p){
  vec2 g=vec2(0.), c=floor(p);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 cc=c+vec2(i,j); float r0=hash12(cc); vec2 o=cc+hash22(cc+3.1);
    float ph=fract(uT*1.3+r0); vec2 d=p-o; float l=length(d);
    g+=d/(l+1e-3)*sin((l-ph*1.2)*28.)*smoothstep(.0,.1,l)*(1.-ph)*smoothstep(1.2*ph+.15,1.2*ph,l);
  }
  return g;
}
void main(){
  vec2 xz=vW.xz;
  vec2 uv=tuv(xz);
  vec4 mb=textureLod(uMB,uv,0.);
  float rel=textureLod(uRelief,uv,0.).r;
  if(uStream>.5){ if(mb.g<.4) discard; } else if(rel>uLevel+.6) discard;
  vec3 V=uCam-vW; float dist=length(V); V/=dist;
  vec2 suv=vClip.xy/vClip.w*.5+.5;
  vec4 scene=textureLod(tRefr,suv,0.);
  float thick=max(scene.a-dist,0.);
  float depth=uStream>.5 ? 1.6 : max(uLevel-rel,.05);
  float sh=horizonShadow(xz,.035)*(dist<5200.?sunShadow(vW+vec3(0.,1.5,0.),1.4):1.);
  vec3 up=vec3(0.,1.,0.);
  float rough=.55*(1.+.6*uWind);
  vec2 flow=uStream>.5 ? vec2(0.,-uT*2.2) : vec2(0.);
  vec2 w1=bump(xz+vec2(uT*3.1,uT*1.7)+flow,61.,.34), w2=bump(xz-vec2(uT*1.9,-uT*2.6)+flow,17.,.10), w3=bump(xz+vec2(-uT*.9,uT*1.4)+flow,4.7,.024);
  vec2 wg=(w1+w2*(1.-smoothstep(900.,2600.,dist))+w3*(1.-smoothstep(150.,600.,dist)))*rough;
  // things touching the water: the float, fish, the boat, footsteps
  for(int i=0;i<${MAXR};i++){
    vec4 r=uRip[i]; float age=uT-r.z; if(age<0.||age>4.) continue;
    vec2 d=xz-r.xy; float l=length(d); float fr=age*1.5;
    wg+=d/(l+1e-3)*sin((l-fr)*10.)*exp(-abs(l-fr)*3.2)*exp(-age*1.2)*r.w*.35;
  }
  if(uRain>.01) wg+=rainRipple(xz*1.3)*uRain*.18*smoothstep(60.,5.,dist);
  vec3 N=normalize(vec3(-wg.x, 1., -wg.y));
  float nv=clamp(dot(N,V),.02,1.);
  float F=.022+.978*pow(1.-nv,5.);
  vec3 R=reflect(-V,N); if(R.y<.02) R=normalize(R+up*(.04-R.y));
  vec3 refl=skySoft(R)*1.05;
  // walk the mirrored ray until it meets a bank or the trees on it
  {
    vec3 rp=vec3(vW.x, vW.y+.5, vW.z); float stp=3.;
    float hit=0., hh=0.;
    vec4 m=vec4(0.);
    for(int i=0;i<10;i++){
      rp+=R*stp*(i==0?.6+.8*hash12(gl_FragCoord.xy+fract(uT*5.1)*19.):1.); stp*=1.42;
      vec2 ru=tuv(rp.xz);
      float rh=textureLod(uRelief,ru,0.).r;
      m=textureLod(uMA,ru,0.);
      float wat=textureLod(uMB,ru,1.).a;
      float canopy=(m.r*19.+m.g*13.+m.b*4.+m.a*3.)*(1.-smoothstep(.05,.5,wat))*(.55+.9*textureLod(uN2,rp.xz/37.,0.).b)*smoothstep(420.,250.,rh);
      if(rp.y<max(rh,uLevel)+canopy){ hit=1.; hh=clamp((rp.y-rh)/max(canopy,1.),0.,1.); break; }
    }
    if(hit>0.){
      vec3 leafC=mix(vec3(.006,.030,.018), vec3(.12,.045,.006), m.g/(m.g+m.r+m.a+.001));
      leafC=mix(leafC, vec3(.09,.10,.13), m.b);
      float mot=textureLod(uN2,(rp.xz+vec2(rp.y*2.))/23.,0.).g;
      vec3 bankCol=leafC*(.45+1.6*hh*sh)*(.4+1.3*mot)*(1.+1.2*sh);
      refl=mix(refl, bankCol, .93);
    }
  }
  // what lies under it: the opaque scene, bent by the waves
  vec2 ruv=clamp(suv+wg*min(thick,6.)*.006,.001,.999);
  vec4 under=textureLod(tRefr,ruv,0.);
  if(under.a<dist) under=scene;              // never pull in something above the water
  vec3 floorC=under.rgb;
  float path=min(max(under.a-dist,0.), depth*2.5+2.);
  vec3 absorb=vec3(.55,.28,.30);
  vec3 deep=uStream>.5 ? vec3(.004,.07,.07) : vec3(.006,.022,.012);
  vec3 trans=exp(-absorb*path*.62);
  vec3 body=floorC*trans + deep*(1.-trans)*(uSunCol*.55*sh+uSkyCol*2.2);
  vec3 col=mix(body, refl, F);
  vec3 H=normalize(V+uSun);
  float gl=pow(max(dot(N,H),0.),1400.);
  col+=uSunCol*gl*28.*sh*F*4.*(1.-uNight);
  // foam at the shore
  float fo=texture(uN2,xz/13.+vec2(uT*.05,-uT*.03)).g*.6+texture(uN2,xz/4.2-vec2(uT*.09)).r*.4;
  float shore=smoothstep(1.7,.15,depth)*(1.-uStream);
  float surf=uStream>.5 ? smoothstep(.55,.9,fo)*.6 : 0.;
  float foam=clamp((shore*.9*.45+surf)*smoothstep(.46,.74,fo),0.,1.)*.85;
  col=mix(col, vec3(.78,.84,.86)*(uSunCol*.32*sh+uSkyCol*.8), foam);
  O=vec4(col,1.);
}`;

/** Water: copies the opaque scene, then draws the lake and the plateau stream over it. */
export function makeWater(W, H) {
  const rtRefr = rt(W, H, { type: THREE.FloatType });
  const ripples = Array.from({ length: MAXR }, () => new THREE.Vector4(0, 0, -100, 0));
  let ri = 0;
  const copy = new Pass(`uniform sampler2D tC, tD; uniform mat4 uInvVP; uniform vec3 uCam; in vec2 vUv; layout(location=0) out vec4 O;
    void main(){ float d=textureLod(tD,vUv,0.).r; float dist=1e6;
      if(d>0.){ vec4 w=uInvVP*vec4(vUv*2.-1.,d,1.); dist=length(w.xyz/w.w-uCam); }
      O=vec4(textureLod(tC,vUv,0.).rgb, dist); }`,
  { tC: { value: null }, tD: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uCam: G.uCam });
  const extra = { tRefr: { value: rtRefr.texture }, uRip: { value: ripples } };
  const lakeMat = mat(VS, FS, U({ ...extra, uLevel: { value: 0 }, uStream: { value: 0 } }), { side: THREE.DoubleSide });
  const streamMat = mat(VS, FS, U({ ...extra, uLevel: G.uPlateau, uStream: { value: 1 } }), { side: THREE.DoubleSide });
  const plane = (size, seg) => new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(plane(5200, 1), lakeMat);
  const stream = new THREE.Mesh(plane(5200, 1), streamMat);
  const scene = new THREE.Scene();
  for (const m of [lake, stream]) { m.frustumCulled = false; scene.add(m); }
  return {
    scene, ripples,
    /** Add a ring at (x,z). strength 0..2 */
    ripple(x, z, s = 1) { ripples[ri++ % MAXR].set(x, z, G.uT.value, s); },
    render(renderer, solid, camera, invVP) {
      copy.uniforms.tC.value = solid.texture; copy.uniforms.tD.value = solid.depthTexture; copy.uniforms.uInvVP.value.copy(invVP);
      copy.render(renderer, rtRefr);
      renderer.setRenderTarget(solid);
      renderer.render(scene, camera);
    },
    setSize(w, h) { rtRefr.setSize(w, h); },
  };
}
