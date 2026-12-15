// "Painted" character material: banded wrap light with a brushy edge, baked AO, per-slot patterns
// (flannel plaid, canvas, strands, rubber, iris), palette slots for tinting. Lit by the world's shared
// sun/sky/shadow uniforms; skinning and morph targets come from three's shader chunks.
import * as THREE from 'three';
import { U, COMMON, SHADOW, TERRAIN_GLSL } from '../render/common.js';
import PAL from '../data/character-palette.json';

/** Palette slot ids and default colours per body, as written by tools/character (src/data/character-palette.json). */
export const SLOTS = PAL.slots;
export const PALETTES = PAL.bodies;
/** parts that can hide what is under them, in the order of the _cova/_covb attributes */
export const COVER = ['hat', 'hair', 'beard', 'torso', 'legs', 'feet'];

const VS = `
#define TAU 6.28318530718
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
in vec4 color; in vec2 _aux; in vec3 _cova, _covb;
uniform vec3 uShowA, uShowB;
out vec3 vW, vN, vObj; out vec4 vCol; out float vAux, vHide; flat out int vSlot;
void main(){
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.);
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); vObj=position;
  vCol=color; vAux=_aux.y; vSlot=int(_aux.x+.5);
  vHide=dot(_cova,uShowA)+dot(_covb,uShowB);   // under a part that is shown
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const FS = `
#define TAU 6.28318530718
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform vec3 uSlot[20]; uniform vec3 uLining, uStripe, uCheck;
in vec3 vW, vN, vObj; in vec4 vCol; in float vAux, vHide; flat in int vSlot;
layout(location=0) out vec4 O;

float fbm3(vec3 p){ return vn3(p)*.55+vn3(p*2.03+7.1)*.3+vn3(p*4.1+3.3)*.15; }
/** 1 inside a band of half width w round every whole number of u, soft edged */
float bands(float u, float w){ float d=abs(fract(u)-.5); return smoothstep(.5-w-.03,.5-w+.03,d); }

void main(){
  if(vHide>.5) discard;
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam-vW);
  int s=vSlot;
  vec3 alb=uSlot[s]*vCol.rgb;
  float ao=vCol.a, gloss=0.;
  vec3 o=vObj;
  float paint=fbm3(o*38.);                       // brush grain shared by everything
  if(s==8||s==6||s==7){                          // flannel: a plaid laid along the body, and along the sleeves
    vec2 uv= abs(o.x)>.215 ? vec2(atan(o.z+.012,o.y-1.425)*.075, o.x) : o.xy;
    uv+= (vn3(o*7.)-.5)*.012;
    float a=bands(uv.x*11.,.17), b=bands(uv.y*11.,.17);
    alb=mix(alb, uStripe, .55*a+.55*b-.25*a*b);
    alb=mix(alb, uCheck, .55*(bands(uv.x*11.+.5,.025)+bands(uv.y*11.+.5,.025))*(1.-max(a,b)));
    alb*=.92+.12*vn(o.xy*vec2(380.,360.));       // brushed cotton
  } else if(s==5||s==17){                        // vest canvas, darker lining inside
    if(s==5) alb=mix(alb, uLining, smoothstep(.35,.65,vAux));
    alb*=.9+.14*vn(o.xy*vec2(520.,500.))*vn(o.zy*vec2(480.,520.));
  } else if(s==4){                               // hat: canvas with stitched rows round the brim
    alb*=.9+.12*vn(o.xz*vec2(460.,470.));
    alb*=1.-.12*smoothstep(.6,1.,abs(sin(length(o.xz)*260.)))*step(o.y,1.69);
  } else if(s==3){                               // hair: strands
    float a=atan(o.x,o.z+.02);
    float st=vn(vec2(a*60.+o.z*30., o.y*9.));
    alb*=.8+.34*st;
    alb=mix(alb, alb*vec3(1.25,1.12,.92), smoothstep(.6,.9,fbm3(o*14.)));
    gloss=.15;
  } else if(s==9||s==16){                        // canvas trousers and their patches
    alb*=.88+.16*vn(vec2((o.y+o.x)*480., o.z*60.));
  } else if(s==12){ gloss=.65; alb*=.95+.08*fbm3(o*30.); }  // rubber boots
  else if(s==13){                                // soles: a tread underfoot
    alb*=o.y<.02 ? .75+.25*step(.5,fract(o.z*90.)) : 1.;
    gloss=.12;
  } else if(s==15){                              // iris: a dark ring, light streaks toward the pupil
    float r=vAux;
    alb*=mix(1.35, .55, smoothstep(.65,.98,r))*(.85+.3*vn(vec2(atan(o.y-1.626, o.x)*14., r*3.)));
    gloss=1.;
  } else if(s==14){ gloss=.9; alb*=.96; }        // sclera
  else if(s==1){ gloss=1.; }                     // pupil and lashes
  else if(s==11){ gloss=.9; }                    // brass
  else if(s==19){ gloss=.4; }                    // buttons
  else if(s==0){ alb*=.93+.12*fbm3(o*60.); }

  // painted light: wrap diffuse cut into two soft bands, the edges broken by the brush grain
  float ndl=dot(N,uSun);
  float wrap=clamp((ndl+.3)/1.3,0.,1.);
  float j=(paint-.5)*.16;
  float band=smoothstep(.34+j,.42+j,wrap)*.62+smoothstep(.66+j,.74+j,wrap)*.38;
  float sh=uSun.y>0. ? sunShadow(vW+uSun*.55+N*.05, .6)*horizonShadow(vW.xz,.02)*contactShadow(vW+N*.05+uSun*.03) : 0.;
  float lit=band*sh;
  vec3 col=alb*uSunCol*lit*.95;
  col+=alb*hemi(N)*mix(.55,1.,ao)*1.25;
  col*=mix(.55,1.,ao);
  // cool rim from the sky so the silhouette reads against the lake
  float fr=pow(1.-clamp(dot(N,V),0.,1.),3.);
  col+=fr*uSkyCol*.9*ao*(1.-uNight*.7);
  // highlights for oilskin, rubber, eyes, brass
  vec3 H=normalize(V+uSun);
  float sp=pow(max(dot(N,H),0.), mix(18.,90.,gloss));
  col+=uSunCol*sp*gloss*.6*sh*smoothstep(.2,.8,paint+.3);
  // a catch-light in the eye from the sky, whatever the sun does
  if(s==1||s==15||s==14) col+=vec3(.7)*pow(max(dot(N,normalize(V+vec3(.25,.7,0))),0.),s==14?120.:60.);
  col+=alb*fireLight(vW,N);
  O=vec4(col,1.);
}`;

const FS_DEPTH = `layout(location=0) out vec4 O; in float vHide; void main(){ if(vHide>.5) discard; O=vec4(1.); }`;

/**
 * A painted material (and its shadow-pass twin) for one character.
 * @param {string} body 'm' or 'f': which default palette
 */
export function makePaintedMaterial(body = 'm') {
  const pal = PALETTES[body];
  const uniforms = U({
    uSlot: { value: Object.keys(SLOTS).map((k) => vec(pal[k])) },
    uLining: { value: vec(pal.lining) }, uStripe: { value: vec(pal.stripe) }, uCheck: { value: vec(pal.check) },
    uShowA: { value: new THREE.Vector3(1, 1, 1) }, uShowB: { value: new THREE.Vector3(1, 1, 1) },
  });
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VS, fragmentShader: FS });
  const depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VS, fragmentShader: FS_DEPTH });
  return {
    material, depth,
    /** re-tint a palette slot (or 'lining' / 'stripe' / 'check'), CSS colour or hex */
    setSlot(name, color) {
      const extra = { lining: uniforms.uLining, stripe: uniforms.uStripe, check: uniforms.uCheck }[name];
      const u = extra ? extra.value : uniforms.uSlot.value[SLOTS[name]];
      u.copy(vec(color));
    },
    /** tell the skin and clothes underneath whether a covering part is drawn */
    setCover(part, shown) {
      const k = COVER.indexOf(part);
      if (k < 0) return;
      (k < 3 ? uniforms.uShowA : uniforms.uShowB).value.setComponent(k % 3, shown ? 1 : 0);
    },
  };
}

// ------------------------------------------------------------------ textured fishers (Blender + MPFB2)
/** how each kind of piece is drawn: alpha cut-out (cards), two-sided, gloss, skin softness */
export const TEX_KINDS = { skin: 0, cloth: 1, hair: 2, card: 3, eye: 4, mouth: 5, rubber: 6 };

const VS_TEX = `
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
out vec3 vW, vN, vObj; out vec2 vUv;
void main(){
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.);
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); vObj=position; vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const FS_TEX = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform sampler2D uMap; uniform float uWetLine; uniform int uKind; uniform vec3 uTint; uniform float uCut;
in vec3 vW, vN, vObj; in vec2 vUv;
layout(location=0) out vec4 O;
float fbm3(vec3 p){ return vn3(p)*.55+vn3(p*2.03+7.1)*.3+vn3(p*4.1+3.3)*.15; }
void main(){
  vec4 tx=texture(uMap, vUv);
  if(tx.a<uCut) discard;
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam-vW);
  vec3 alb=tx.rgb*uTint;
  float paint=fbm3(vObj*38.);
  // the painted look: flatten the photo detail a little and push it towards its own mean colour
  alb=mix(alb, vec3(dot(alb,vec3(.3,.5,.2)))*normalize(alb+1e-4)*1.7, .18);
  float gloss= uKind==4 ? 1. : uKind==6 ? .6 : uKind==2 ? .18 : uKind==0 ? .08 : 0.;
  if(uKind==1 || uKind==6){
    float wet=max(.65*uWet, 1.-smoothstep(-.04,.04,vObj.y-uWetLine+(paint-.5)*.065));
    alb*=1.-wet*(uKind==1 ? .33 : .18);
    gloss=mix(gloss, uKind==1 ? .28 : .82, wet);
  }
  float ndl=dot(N,uSun);
  float wrap=clamp((ndl+(uKind==0 ? .45 : .3))/(uKind==0 ? 1.45 : 1.3),0.,1.);
  float j=(paint-.5)*.16;
  float band=smoothstep(.30+j,.42+j,wrap)*.62+smoothstep(.62+j,.76+j,wrap)*.38;
  float sh=uSun.y>0. ? sunShadow(vW+uSun*.55+N*.05, .6)*horizonShadow(vW.xz,.02)*contactShadow(vW+N*.05+uSun*.03) : 0.;
  float lit=band*sh;
  vec3 col=alb*uSunCol*lit*.95;
  col+=alb*hemi(N)*1.1;
  if(uKind==0) col+=alb*vec3(.9,.25,.15)*.10*smoothstep(.0,.4,wrap)*(1.-lit);   // warm light through the skin
  float fr=pow(1.-clamp(dot(N,V),0.,1.),3.);
  // hair cards face every way, so a full sky rim turns dark hair blue: keep only a trace of it there
  col+=fr*uSkyCol*.8*(1.-uNight*.7)*(uKind==3 ? 0. : uKind==2 ? .15 : 1.);
  vec3 H=normalize(V+uSun);
  col+=uSunCol*pow(max(dot(N,H),0.), mix(18.,90.,gloss))*gloss*.6*sh;
  if(uKind==4) col+=vec3(.7)*pow(max(dot(N,normalize(V+vec3(.25,.7,0))),0.),60.);
  col+=alb*fireLight(vW,N);
  O=vec4(col,1.);
}`;

const FS_TEX_DEPTH = `uniform sampler2D uMap; uniform float uCut; in vec2 vUv; layout(location=0) out vec4 O;
void main(){ if(texture(uMap,vUv).a<uCut) discard; O=vec4(1.); }`;

/**
 * Painted material over a colour texture, for the textured fishers.
 * @param {THREE.Texture} map base colour (sRGB) with alpha for cards and hair
 * @param {keyof TEX_KINDS} kind
 * @returns {{material:THREE.ShaderMaterial, depth:THREE.ShaderMaterial, uniforms:object}}
 */
export function makeTexturedPaint(map, kind = 'cloth') {
  const k = TEX_KINDS[kind] ?? 1;
  const cut = kind === 'card' ? 0.22 : kind === 'hair' ? 0.4 : 0.0;
  const uniforms = U({
    uMap: { value: map }, uWetLine: { value: -0.1 }, uKind: { value: k }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uCut: { value: cut },
  });
  const side = kind === 'card' || kind === 'hair' ? THREE.DoubleSide : THREE.FrontSide;
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VS_TEX, fragmentShader: FS_TEX, side });
  const depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VS_TEX, fragmentShader: FS_TEX_DEPTH, side });
  return { material, depth, uniforms };
}

// THREE.Color parses CSS colours as sRGB and stores them linear (colour management on)
function vec(color) { const c = new THREE.Color(color); return new THREE.Vector3(c.r, c.g, c.b); }
