// What every material in the world shares: the light, the sky as water sees it, shadows.
// Ported from crossps/world-turtle-3js web/common.js (MIT License, Copyright (c) 2026 crossps), used with the author's permission.
// Changes for the game: no dome / black hole / fall; the sun moves (day cycle), so terrain self-shadow comes
// from baked 8-direction horizon maps instead of one baked sun shadow; sky colours are uniforms driven by the time of day.
import * as THREE from 'three';
import { NOISE } from './lib.js';

const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const f1 = (x = 0) => ({ value: x });

export const G = {
  uT: f1(), uNight: f1(), uWet: f1(), uRain: f1(), uWind: f1(1), uFlash: f1(),
  uCam: v3(), uSun: v3(-.8, .4, -.3), uPlayer: v3(),
  uSunCol: v3(3.7, 2.62, 1.68), uSkyCol: v3(.20, .31, .58), uGndCol: v3(.17, .12, .085),
  // skySoft's colours (reference constants by day)
  uHorCool: v3(.30, .42, .66), uHorWarm: v3(1.15, .66, .32), uZenith: v3(.030, .055, .16),
  uN2: { value: null }, uN3: { value: null },
  uRelief: { value: null }, uMA: { value: null }, uMB: { value: null }, uLM: { value: null }, uHZA: { value: null }, uHZB: { value: null },
  uShadowA: { value: null }, uShadowB: { value: null }, uShadowMA: { value: new THREE.Matrix4() }, uShadowMB: { value: new THREE.Matrix4() },
  uTMin: { value: new THREE.Vector2() }, uTSize: { value: new THREE.Vector2(1, 1) }, uTCell: f1(4), uPlateau: f1(58),
};

export const pick = (...names) => { const o = {}; for (const n of names) { if (!G[n]) throw new Error('no uniform ' + n); o[n] = G[n]; } return o; };
/** every shared uniform, plus extras */
export const U = (extra = {}) => Object.assign({}, G, extra);

export const COMMON = `
uniform float uT, uNight, uWet, uRain, uWind, uFlash, uTCell, uPlateau;
uniform vec3 uCam, uSun, uPlayer, uSunCol, uSkyCol, uGndCol, uHorCool, uHorWarm, uZenith;
uniform vec2 uTMin, uTSize;
uniform sampler2D uN2;
uniform highp sampler3D uN3;
${NOISE}
vec3 hemi(vec3 n){ return mix(uGndCol, uSkyCol, n.y*.5+.5); }

// the sky as water and wet things see it
vec3 skySoft(vec3 d){
  float up=clamp(d.y,0.,1.);
  float s=max(dot(d,uSun),0.);
  vec3 hor=mix(uHorCool, uHorWarm, pow(max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(uSun.x,0.,uSun.z)+1e-5)),0.),2.));
  vec3 col=mix(hor, uZenith, pow(up,.42));
  col+=vec3(1.,.62,.3)*pow(s,24.)*1.2*(1.-uNight);
  return col;
}
`;

export const TERRAIN_GLSL = `
uniform sampler2D uRelief, uMA, uMB, uLM, uHZA, uHZB;
vec2 tuv(vec2 xz){ return ((xz-uTMin)/uTCell+.5)/uTSize; }
float reliefAt(vec2 xz){ return textureLod(uRelief, tuv(xz), 0.).r; }
// terrain self-shadow for any sun: the skyline's elevation, baked in 8 azimuths (0 = +x, toward +z)
float horizonShadow(vec2 xz, float soft){
  vec2 uv=tuv(xz);
  vec4 a=textureLod(uHZA,uv,0.), b=textureLod(uHZB,uv,0.);
  float hz[8]=float[8](a.r,a.g,a.b,a.a,b.r,b.g,b.b,b.a);
  float az=atan(uSun.z,uSun.x); if(az<0.) az+=TAU;
  float f=az/TAU*8.; int i0=int(floor(f))%8, i1=(i0+1)%8;
  float h=mix(hz[i0],hz[i1],fract(f));
  float el=asin(clamp(uSun.y,-1.,1.))/(PI*.5);
  return smoothstep(h-soft, h+soft*.5, el);
}
`;

export const SHADOW = `
uniform sampler2D uShadowA, uShadowB;
uniform mat4 uShadowMA, uShadowMB;
float shTap(sampler2D m, vec3 p, float bias, float rad){
  vec2 tx=1./vec2(textureSize(m,0));
  float s=0.;
  float a=hash12(gl_FragCoord.xy+fract(uT*7.31)*37.)*TAU;
  mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  vec2 k[6]=vec2[6](vec2(.2,.1),vec2(-.65,.3),vec2(.55,-.55),vec2(-.15,-.85),vec2(.8,.45),vec2(-.4,.9));
  for(int i=0;i<6;i++){ float d=textureLod(m, p.xy+R*k[i]*tx*rad, 0.).r; s+=step(d-bias, p.z); }
  return s/6.;
}
// reversed depth: a nearer occluder holds a larger value
float sunShadow(vec3 w, float bias){
  vec4 a=uShadowMA*vec4(w,1.); vec3 pa=vec3(a.xy*.5+.5, a.z);
  if(all(greaterThan(pa.xy,vec2(.002))) && all(lessThan(pa.xy,vec2(.998))) && pa.z>0. && pa.z<1.){
    float s=shTap(uShadowA, pa, bias*.0007, 2.2);
    float edge=smoothstep(.40,.498,max(abs(pa.x-.5),abs(pa.y-.5)));
    if(edge<=0.) return s;
    vec4 b=uShadowMB*vec4(w,1.); vec3 pb=vec3(b.xy*.5+.5,b.z);
    return mix(s, shTap(uShadowB,pb,bias*.0012,1.6), edge);
  }
  vec4 b=uShadowMB*vec4(w,1.); vec3 pb=vec3(b.xy*.5+.5,b.z);
  if(all(greaterThan(pb.xy,vec2(.002))) && all(lessThan(pb.xy,vec2(.998))) && pb.z>0. && pb.z<1.) return shTap(uShadowB,pb,bias*.0012,1.6);
  return 1.;
}
`;
