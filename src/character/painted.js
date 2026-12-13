// "Painted" character material: banded wrap light with a brushy edge, baked AO, per-slot patterns
// (stripes, knit, canvas, strands, denim, rubber), palette slots for tinting. Lit by the world's shared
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
uniform vec3 uSlot[14]; uniform vec3 uLining, uStripe;
in vec3 vW, vN, vObj; in vec4 vCol; in float vAux, vHide; flat in int vSlot;
layout(location=0) out vec4 O;

float fbm3(vec3 p){ return vn3(p)*.55+vn3(p*2.03+7.1)*.3+vn3(p*4.1+3.3)*.15; }

void main(){
  if(vHide>.5) discard;
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam-vW);
  int s=vSlot;
  vec3 alb=uSlot[s]*vCol.rgb;
  float ao=vCol.a, gloss=0., rough=1.;
  vec3 o=vObj;
  float paint=fbm3(o*38.);                       // brush grain shared by everything
  if(s==8){                                      // shirt: wobbly horizontal stripes
    float y=o.y*15.5+ (vn3(o*9.)-.5)*.35;
    alb=mix(alb, uStripe, smoothstep(.46,.54,abs(fract(y)-.5)*2.));
  } else if(s==4){                               // beanie: vertical ribs, rolled brim crosswise
    float a=atan(o.x,o.z);
    float rib= o.y>1.56 ? abs(sin(a*28.)) : abs(sin(o.y*190.));
    alb*=.78+.26*smoothstep(.1,.9,rib);
  } else if(s==5){                               // oilskin canvas, red lining inside
    alb=mix(alb, uLining, smoothstep(.35,.65,vAux));
    alb*=.92+.12*vn(o.xy*vec2(420.,410.))*vn(o.zy*vec2(400.,430.));
    gloss=.35*(1.-vAux);
  } else if(s==3){                               // hair: strands
    float a=atan(o.x,o.z+.02);
    float st=vn(vec2(a*55.+o.z*30., o.y*7.));
    alb*=.84+.3*st;
    alb=mix(alb, alb*vec3(1.25,1.1,.9), smoothstep(.6,.9,fbm3(o*14.)));
  } else if(s==9){                               // denim-ish twill
    alb*=.88+.16*vn(vec2((o.y+o.x)*480., o.z*60.));
  } else if(s==6||s==7){                         // knit cuffs, fleece collar
    alb*=.86+.2*fbm3(o*120.);
  } else if(s==12||s==13){                       // rubber
    gloss=s==12?.7:.15;
  } else if(s==1){ gloss=1.; }
  else if(s==11){ gloss=.9; }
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
  if(s==1) col+=vec3(.6)*pow(max(dot(N,normalize(V+vec3(0,.6,0))),0.),40.);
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
    uLining: { value: vec(pal.lining) }, uStripe: { value: vec(pal.stripe) },
    uShowA: { value: new THREE.Vector3(1, 1, 1) }, uShowB: { value: new THREE.Vector3(1, 1, 1) },
  });
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VS, fragmentShader: FS });
  const depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VS, fragmentShader: FS_DEPTH });
  return {
    material, depth,
    /** re-tint a palette slot (or 'lining' / 'stripe'), CSS colour or hex */
    setSlot(name, color) {
      const u = name === 'lining' ? uniforms.uLining.value : name === 'stripe' ? uniforms.uStripe.value : uniforms.uSlot.value[SLOTS[name]];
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

// THREE.Color parses CSS colours as sRGB and stores them linear (colour management on)
function vec(color) { const c = new THREE.Color(color); return new THREE.Vector3(c.r, c.g, c.b); }
