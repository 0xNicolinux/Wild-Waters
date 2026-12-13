// Interactive ripples: a heightfield wave simulation in a square around the player (method of Evan
// Wallace's "WebGL Water"): r = height, g = velocity. Splashes (steps, fish, bobber, boat) and raindrops
// are pushed into it as points; the water shader reads its slope.
import * as THREE from 'three';
import { Pass, rt } from './lib.js';

const MAXD = 64;

const SIM = `
uniform sampler2D t; uniform vec2 uShift; uniform float uSpeed, uDamp;
in vec2 vUv; layout(location=0) out vec4 O;
vec2 at(vec2 uv){ return (any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))?vec2(0.):textureLod(t,uv,0.).rg; }
void main(){
  vec2 px=1./vec2(textureSize(t,0));
  vec2 uv=vUv+uShift;                 // the window follows the player; the water stays put
  vec2 c=at(uv);
  float avg=(at(uv-vec2(px.x,0.)).r+at(uv+vec2(px.x,0.)).r+at(uv-vec2(0.,px.y)).r+at(uv+vec2(0.,px.y)).r)*.25;
  float v=(c.g+(avg-c.r)*uSpeed*4.)*uDamp;
  vec2 edge=smoothstep(0.,.06,vUv)*smoothstep(1.,.94,vUv);
  float soak=edge.x*edge.y;           // waves die at the border instead of bouncing
  O=vec4((c.r+v)*soak*.999, v*soak, 0., 1.);
}`;

/** @param {{size:number, extent:number, speed:number, damping:number, rainPerSec:number, rainStrength:number, rainRadius:number}} cfg */
export function makeRipples(cfg) {
  const N = cfg.size, cell = cfg.extent / N;
  const targets = [rt(N, N, { type: THREE.HalfFloatType }), rt(N, N, { type: THREE.HalfFloatType })];
  let cur = 0;
  const sim = new Pass(SIM, { t: { value: null }, uShift: { value: new THREE.Vector2() }, uSpeed: { value: cfg.speed }, uDamp: { value: cfg.damping } });

  // drops: additive point splats into the height channel
  const pos = new Float32Array(MAXD * 3), amp = new Float32Array(MAXD * 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('drop', new THREE.BufferAttribute(amp, 2));
  const dropMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `precision highp float; in vec3 position; in vec2 drop; out float vA;
      void main(){ vA=drop.x; gl_Position=vec4(position.xy,0.,1.); gl_PointSize=drop.y; }`,
    fragmentShader: `precision highp float; in float vA; layout(location=0) out vec4 O;
      void main(){ vec2 d=gl_PointCoord*2.-1.; float f=max(1.-dot(d,d),0.); O=vec4(-vA*f*f,0.,0.,0.); }`,
  });
  const points = new THREE.Points(geo, dropMat); points.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(points);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const pending = [];
  const center = new THREE.Vector2(), snapped = new THREE.Vector2(1e9, 1e9);
  let acc = 0, seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  return {
    /** xz of the window's centre and its width, for the water shader */
    frame: new THREE.Vector4(0, 0, cfg.extent, 1 / N),
    get texture() { return targets[cur].texture; },
    /** push a splash at world (x,z): depth of the dent in metres, radius in metres */
    splash(x, z, depth = 0.04, radius = 0.25) { if (pending.length < 256) pending.push([x, z, depth, radius]); },
    update(renderer, cx, cz, dt, rain) {
      center.set(Math.round(cx / cell) * cell, Math.round(cz / cell) * cell);
      if (snapped.x > 1e8) snapped.copy(center);
      acc = Math.min(acc + dt, 0.1);
      let steps = 0;
      while (acc >= 1 / 60) { acc -= 1 / 60; steps++; }
      for (let s = 0; s < steps; s++) {
        // rain: a shower of small drops over the window
        const n = Math.min(MAXD - 8, Math.round(cfg.rainPerSec * rain / 60));
        for (let i = 0; i < n; i++) pending.push([center.x + (rand() - 0.5) * cfg.extent, center.y + (rand() - 0.5) * cfg.extent, cfg.rainStrength * (0.5 + rand()), cfg.rainRadius * (0.7 + rand())]);
        sim.uniforms.t.value = targets[cur].texture;
        sim.uniforms.uShift.value.set((center.x - snapped.x) / cfg.extent, (center.y - snapped.y) / cfg.extent);
        snapped.copy(center);
        sim.render(renderer, targets[1 - cur]);
        cur = 1 - cur;
        const m = Math.min(MAXD, pending.length);
        if (!m) continue;
        for (let i = 0; i < m; i++) {
          const [x, z, d, r] = pending[i];
          pos[i * 3] = (x - center.x) / cfg.extent * 2; pos[i * 3 + 1] = (z - center.y) / cfg.extent * 2;
          amp[i * 2] = d; amp[i * 2 + 1] = Math.max(2, (r * 2) / cell);
        }
        pending.splice(0, m);
        geo.setDrawRange(0, m); geo.attributes.position.needsUpdate = geo.attributes.drop.needsUpdate = true;
        renderer.setRenderTarget(targets[cur]);
        renderer.render(scene, cam);
      }
      this.frame.set(snapped.x, snapped.y, cfg.extent, 1 / N);
    },
  };
}
