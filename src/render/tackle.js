// Rod, line, bobber and the caught fish: procedural geometry lit by the world's shared sun, sky and shadows.
// Presentation only (design/game-brief.md "First milestone"); the rules live in src/game/fishing.js.
import * as THREE from 'three';
import { U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import MODELS from '../data/fishModels.json';
import { buildFish, FISH_SWIM_GLSL, FishStroke } from './fishMesh.js';

const VS = `
uniform vec3 uColor, uBelly;
#ifdef SWIMMING
uniform float uWag, uPhase;
in vec2 aFin;
${FISH_SWIM_GLSL}
#endif
out vec3 vW, vN, vCol;
out vec2 vUv;
void main(){
  vUv=uv;
  vec3 p=position, n=normal;
  #ifdef SWIMMING
    swimFish(p,n,aFin,uPhase,uWag);
  #endif
  vec4 w=modelMatrix*vec4(p,1.);
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*n);
  vCol=mix(uBelly, uColor, smoothstep(-.35,.25,normal.y));   // two-tone by the local normal
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform float uGloss, uPainted;
uniform sampler2D uMap;
in vec3 vW, vN, vCol;
in vec2 vUv;
layout(location=0) out vec4 O;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam-vW);
  vec3 base=uPainted>.5 ? texture(uMap,vUv).rgb : vCol;
  float wrap=clamp((dot(N,uSun)+.3)/1.3,0.,1.);
  float sh=uSun.y>0. ? sunShadow(vW+uSun*.3, .6)*horizonShadow(vW.xz,.02)*contactShadow(vW+N*.05+uSun*.03) : 0.;
  vec3 col=base*uSunCol*(smoothstep(.34,.44,wrap)*.6+smoothstep(.66,.76,wrap)*.4)*sh*.95 + base*hemi(N)*1.2;
  col+=uSunCol*pow(max(dot(N,normalize(V+uSun)),0.),60.)*uGloss*sh;
  O=vec4(col,1.);
}`;

const FS_DEPTH = `layout(location=0) out vec4 O; void main(){ O=vec4(1.); }`;

export const material = (color, gloss = 0.2, belly = color, map = null, swim = null) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
  defines: swim ? { SWIMMING: 1 } : {},
  uniforms: U({ uColor: { value: new THREE.Color(color) }, uBelly: { value: new THREE.Color(belly) }, uGloss: { value: gloss }, uMap: { value: map }, uPainted: { value: map ? 1 : 0 }, ...swim }),
});
const depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: FS_DEPTH });

export function mesh(geometry, mat, parent) {
  const m = new THREE.Mesh(geometry, mat);
  m.userData.shadow = depth;
  m.frustumCulled = false;
  parent.add(m);
  return m;
}

const LINE_POINTS = 24;
const ROD_LENGTH = 1.9;
const UP = new THREE.Vector3(0, 1, 0);

/** species id to its built model: one painting and one set of geometry for every copy */
const built = new Map(), still = new Map();
function modelOf(id) {
  if (!built.has(id)) built.set(id, buildFish(MODELS[id]));
  return built.get(id);
}
/** the pieces with their materials; `swim` uniforms make a set of its own that wags */
function dress(id, swim) {
  const fish = modelOf(id), skin = material('#ffffff', 0.5, '#ffffff', fish.texture, swim), plain = new Map();
  for (const e of fish.extras) if (!plain.has(e.color)) plain.set(e.color, material(e.color, 1, e.color, null, swim));
  return [...fish.parts.map((g) => [g, skin]), ...fish.extras.map((e) => [e.geometry, plain.get(e.color)])];
}
/** @returns {[THREE.BufferGeometry, THREE.ShaderMaterial][]} the pieces of a species, one unit long along x */
export function fishPieces(id) {
  if (!still.has(id)) still.set(id, dress(id));
  return still.get(id);
}

/** a fish along x, one metre long until painted; with `swim` uniforms it can wag its tail */
export function fishModel(swim = null) {
  const group = new THREE.Group(), own = new Map();
  const shadow = swim ? new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS_DEPTH,
    defines: { SWIMMING: 1 }, uniforms: swim, side: THREE.DoubleSide,
  }) : depth;
  const pieces = (id) => {
    if (!swim) return fishPieces(id);
    if (!own.has(id)) own.set(id, dress(id, swim));
    return own.get(id);
  };
  let drawn = null;
  return {
    group,
    /** shape and size of a species (src/data/fishing.json); @returns {number} length in metres */
    paint(species, cm) {
      if (drawn !== species.id) {
        group.clear();
        for (const [geometry, mat] of pieces(species.id)) mesh(geometry, mat, group).userData.shadow = shadow;
        drawn = species.id;
      }
      const len = Math.max(0.36, cm / 100);
      group.scale.setScalar(len);
      return len;
    },
  };
}

/**
 * The fishing tackle in the world.
 * @param {THREE.Scene} scene
 */
export function makeTackle(scene) {
  // rod along +y from the grip
  const rod = new THREE.Group();
  const cork = material('#a9794a', 0.05), blank = material('#3a2618', 0.5), metal = material('#c9b06a', 0.9);
  mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.34, 10).translate(0, 0.03, 0), cork, rod);
  mesh(new THREE.CylinderGeometry(0.006, 0.017, ROD_LENGTH - 0.2, 8).translate(0, 0.2 + (ROD_LENGTH - 0.2) / 2, 0), blank, rod);
  mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 14).rotateZ(Math.PI / 2).translate(0, 0.22, 0.042), metal, rod);   // clear of the fist
  for (const y of [0.6, 1.0, 1.4, ROD_LENGTH]) mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 12).translate(0, y, 0.016), metal, rod);
  scene.add(rod);

  const bobber = new THREE.Group();
  const red = material('#c8362c', 0.6), white = material('#eee8da', 0.6);
  mesh(new THREE.SphereGeometry(0.085, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red, bobber);
  mesh(new THREE.SphereGeometry(0.085, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white, bobber);
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6).translate(0, 0.13, 0), red, bobber);
  scene.add(bobber);

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE_POINTS * 3), 3));
  lineGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(LINE_POINTS * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const line = new THREE.Line(lineGeo, material('#d8d4c8', 0));
  line.frustumCulled = false;
  scene.add(line);

  // Only one of the swimming and hanging versions is visible at once.
  const stroke = new FishStroke();
  const flick = { uWag: { value: 0 }, uPhase: { value: 0 } };
  const fish = fishModel(flick);
  fish.group.visible = false;
  let landed = null, landedAt = 0;
  scene.add(fish.group);
  // the one in the water, on its way to the bait or fighting on the line
  const swim = { uWag: { value: 0.3 }, uPhase: { value: 0 } }, live = fishModel(swim);
  live.group.visible = false;
  scene.add(live.group);

  const bubbles = new THREE.Group();
  const foam = material('#9fc9c4', 0.9);
  const rim = new THREE.TorusGeometry(1, 0.16, 5, 16).rotateX(Math.PI / 2);     // a bubble seen as the ring it leaves
  for (let i = 0; i < 16; i++) mesh(rim, foam, bubbles);
  scene.add(bubbles);

  const tip = new THREE.Vector3(), dir = new THREE.Vector3(), end = new THREE.Vector3();

  return {
    /** paints the rod like the one in hand (src/data/shop.json) */
    setRod(color) { blank.uniforms.uColor.value.set(color); blank.uniforms.uBelly.value.set(color); },
    /** rod, line and float are put away while camping */
    setVisible(on) { rod.visible = line.visible = on; if (!on) bobber.visible = fish.group.visible = false; else if (!fish.group.visible) bobber.visible = true; },
    /**
     * @param {THREE.Vector3} hand grip position
     * @param {THREE.Vector3} toward unit direction of the rod (character/animator.js)
     * @returns {THREE.Vector3} the rod tip
     */
    holdRod(hand, toward) {
      rod.position.copy(hand);
      rod.quaternion.setFromUnitVectors(UP, dir.copy(toward));
      return tip.copy(hand).addScaledVector(dir, ROD_LENGTH);
    },
    /**
     * Line from the tip to the float, with the float itself.
     * @param {{x,y,z}|null} bob null = reeled in: the float dangles under the tip
     * @param {number} slack sag in metres
     */
    setLine(bob, slack) {
      if (bob) end.set(bob.x, bob.y, bob.z); else end.copy(tip).y -= 0.55;
      bobber.position.copy(end);
      bobber.scale.setScalar(THREE.MathUtils.clamp(end.distanceTo(tip) / 8, 1, 2.2));   // stays readable far out
      const a = lineGeo.attributes.position;
      for (let i = 0; i < LINE_POINTS; i++) {
        const t = i / (LINE_POINTS - 1);
        a.setXYZ(i, THREE.MathUtils.lerp(tip.x, end.x, t), THREE.MathUtils.lerp(tip.y, end.y, t) - slack * 4 * t * (1 - t), THREE.MathUtils.lerp(tip.z, end.z, t));
      }
      a.needsUpdate = true;
    },
    /**
     * The patch of bubbles where fish bite faster.
     * @param {{x,y,z}|null} at water surface point, or null to hide
     */
    showBubbles(at, t) {
      bubbles.visible = !!at;
      if (!at) return;
      bubbles.position.set(at.x, at.y, at.z);
      bubbles.children.forEach((b, i) => {
        // each rises, swells and bursts, then comes up again somewhere else
        const clock = t * (0.55 + (i % 4) * 0.17) + i * 0.37, life = clock % 1, a = i * 2.4 + Math.floor(clock) * 1.9, r = 0.06 + ((i * 5 + Math.floor(clock) * 3) % 9) * 0.07;
        b.position.set(Math.cos(a) * r, 0.006, Math.sin(a) * r);
        b.scale.setScalar(0.008 + (0.012 + (i % 3) * 0.008) * life);
        b.visible = life < 0.85;
      });
    },
    /**
     * The fish of the line in the water (game/hooked.js), y in the world; null hides it.
     * @param {{x,y,z,heading:number,pitch:number,length:number,species:object,hurry:number}|null} at
     */
    swimFish(at, dt) {
      live.group.visible = !!at;
      if (!at) { stroke.heading = null; stroke.bank = 0; return; }
      live.paint(at.species, at.length * 100);
      live.group.scale.setScalar(at.length);
      live.group.position.set(at.x, at.y, at.z);
      stroke.update(dt, at.length, at.hurry, at.heading);
      live.group.rotation.set(stroke.bank, at.heading - Math.PI / 2, -at.pitch, 'YZX');
      swim.uPhase.value = stroke.phase;
      swim.uWag.value = stroke.wag;
    },
    /** show the caught fish under the rod tip, or hide it with null */
    showFish(caught, yaw, t) {
      fish.group.visible = !!caught;
      bobber.visible = !caught;
      if (!caught) { landed = null; return; }
      if (caught !== landed) { landed = caught; landedAt = t; }
      const elapsed = t - landedAt;
      const twitch = Math.max(0, Math.cos(elapsed * 5)) ** 4;
      flick.uPhase.value = stroke.phase + elapsed * 16;
      flick.uWag.value = .035 + (.22 + .16 * twitch) * Math.exp(-elapsed * .85);
      const len = fish.paint(caught.species, caught.cm);
      fish.group.position.copy(tip).y -= 0.25 + len * 0.5;
      fish.group.rotation.set(0, yaw + Math.sin(t * 5) * 0.25, Math.PI / 2 + Math.sin(t * 9) * 0.09, 'YXZ');
    },
  };
}
