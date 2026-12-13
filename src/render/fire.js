// The camp fire: flames, smoke and embers, plus the warm light it throws (G.uFire, read by the world shaders).
import * as THREE from 'three';
import { G, U, COMMON } from './common.js';

const VS = `
out vec3 vL, vW;
uniform float uSeed;
${'uniform float uT;'}
void main(){
  vec3 p=position;
  float h=clamp(p.y/.75,0.,1.);
  p.x+=sin(uT*7.+uSeed+p.y*9.)*.07*h; p.z+=cos(uT*5.3+uSeed*2.+p.y*11.)*.07*h;
  p.y*=.85+.25*sin(uT*9.+uSeed*3.);
  vL=position;
  vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `
uniform vec3 uColor; in vec3 vL, vW; layout(location=0) out vec4 O;
void main(){ float h=clamp(vL.y/.75,0.,1.); O=vec4(uColor*mix(1.25,.55,h),1.); }`;
const SMOKE_VS = `
out vec3 vW, vN;
void main(){
  vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const SMOKE_FS = `
${COMMON}
uniform float uFade; in vec3 vW, vN; layout(location=0) out vec4 O;
void main(){
  // thin toward the rim, so each puff is soft
  float a=pow(abs(dot(normalize(vN), normalize(uCam-vW))), 2.5)*uFade;
  O=vec4((uSkyCol+uSunCol*.12)*.75, a);
}`;
/** blends the colour over the scene and leaves the target's alpha alone */
const puff = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: SMOKE_VS, fragmentShader: SMOKE_FS, uniforms: U({ uFade: { value: 0 } }),
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
});

/** @returns {{group:THREE.Group, update:(t:number, power:number)=>void}} a fire standing at its group's origin */
export function makeFire() {
  const group = new THREE.Group();
  const flames = [['#ff5a12', 0.2, 0.75, 0, 0], ['#ff8a1c', 0.14, 0.58, 0.09, 0.04], ['#ffd257', 0.09, 0.4, -0.05, -0.06]].map(([c, r, h, x, z], i) => {
    const color = new THREE.Color(c).multiplyScalar(3);
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9, 5, true).translate(0, h / 2, 0),
      new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, uniforms: { uT: G.uT, uSeed: { value: i * 2.1 }, uColor: { value: color } } }));
    m.position.set(x, 0.08, z);
    m.frustumCulled = false;
    group.add(m);
    return m;
  });
  const ball = new THREE.IcosahedronGeometry(1, 3);
  const smoke = Array.from({ length: 7 }, () => {
    const m = new THREE.Mesh(ball, puff());
    group.add(m);
    return m;
  });
  return {
    group,
    update(t, power) {
      for (const f of flames) f.scale.setScalar(Math.max(0.001, power));
      smoke.forEach((m, i) => {
        const k = (t * 0.22 + i / smoke.length) % 1;
        m.position.set(Math.sin(i * 2.7 + t * 0.6) * 0.25 * k + 0.5 * k * k, 0.8 + k * 3.2, Math.cos(i * 1.9 + t * 0.5) * 0.25 * k);
        m.scale.setScalar(0.07 + 0.26 * k);
        m.material.uniforms.uFade.value = power * 0.45 * (1 - k) * Math.min(1, k * 6);
      });
    },
  };
}
