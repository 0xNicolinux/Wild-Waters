// Draws the schools of src/game/schools.js as one instanced mesh: a spindle with tail and back fin that bends
// as it swims. They are drawn with the solid world, so the lake is laid over them like over the bed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { fish as createFish } from '../models/fish.js';
import { FISH_SWIM_GLSL, FishStroke } from './fishMesh.js';

const VS = `
${FISH_SWIM_GLSL}
in float aPhase, aWag;
in vec2 aFin;
out vec3 vW, vN, vCol;
void main(){
  // nose at +x: the body waves from head to tail
  vec3 p=position, n=normal;
  swimFish(p,n,aFin,aPhase,aWag);
  vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*n);
  vCol=mix(vec3(.75,.77,.72), instanceColor*.38, smoothstep(-.3,.15,normal.y));     // dark back: reads against the bed
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
in vec3 vW, vN, vCol;
layout(location=0) out vec4 O;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam-vW);
  float wrap=clamp((dot(N,uSun)+.3)/1.3,0.,1.);
  float sh=uSun.y>0. ? horizonShadow(vW.xz,.02) : 0.;
  vec3 col=vCol*(uSunCol*wrap*sh*.8+hemi(N)*1.2);
  col+=uSunCol*pow(max(dot(N,normalize(V+uSun)),0.),40.)*.5*sh;      // the flash of a turning flank
  O=vec4(col,1.);
}`;

/** one metre long along x */
function body() {
  const pieces = [
    new THREE.SphereGeometry(0.5, 12, 8).scale(1, 0.3, 0.26),
    new THREE.ConeGeometry(0.16, 0.26, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.14).translate(-0.56, 0, 0),
    new THREE.ConeGeometry(0.09, 0.14, 4).scale(1.5, 1, 0.14).translate(-0.05, 0.17, 0),
  ];
  for (const side of [-1, 1]) {
    pieces.push(new THREE.ConeGeometry(.052, .16, 3).scale(1, 1, .18)
      .rotateZ(-Math.PI / 2).rotateY(side * .58).translate(.09, -.038, side * .15));
  }
  for (const [i, g] of pieces.entries()) {
    const pos = g.attributes.position;
    const fin = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    for (let j = 0; j < pos.count; j++) {
      if (i === 1) fin.setX(j, pos.getX(j) < -.6 ? 1 : 0);
      if (i === 2) fin.setX(j, pos.getY(j) > .2 ? 1 : 0);
      if (i >= 3) fin.setXY(j, pos.getX(j) < .1 ? 1 : 0, Math.sign(pos.getZ(j)));
    }
    g.setAttribute('aFin', fin);
  }
  return mergeGeometries(pieces).scale(.85, .85, .85);
}

/**
 * @param {THREE.Scene} scene
 * @param {number} max fish drawn at once
 */
export function makeSchools(scene, max) {
  const geo = body();
  const phase = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  const wag = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute('aPhase', phase); geo.setAttribute('aWag', wag);
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: U() });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
  mesh.setColorAt(0, c);                                  // makes the colour buffer before the first compile
  mesh.count = 0;
  scene.add(mesh);
  // Each fish has a stable random phase even when a neighbour leaves and
  // the instance indices shift. Reclaim its stroke when it leaves the view.
  const strokes = new Map();
  // Give the closest three individuals their own articulated body. Retain
  // a small distance advantage to prevent swapping on every crossing.
  const detailCount = 3, detailRadius = 4.5;
  const nearby = [], models = new Map(), candidates = [];
  function nearFish(candidate, dt) {
    const { species, stroke } = candidate;
    let model = models.get(species.id);
    if (!model) {
      model = createFish(species.id);
      models.set(species.id, model);
    }
    if (model.frame !== frame) {
      // One surface animation per species, with individual banking and yaw.
      model.clock = (model.clock ?? stroke.phase) + dt * (.9 + 1.65 * stroke.effort);
      model.update(model.clock);
      model.frame = frame;
    }
    const slot = nearby.length;
    let group = model.copies?.[slot];
    if (!group) {
      model.copies ??= [];
      group = model.copies[slot] = model.root.clone();
    }
    group.children[0].position.copy(model.root.children[0].position);
    group.children[0].quaternion.copy(model.root.children[0].quaternion);
    group.position.set(candidate.x, candidate.y, candidate.z);
    group.rotation.set(stroke.bank, candidate.heading - Math.PI / 2, .035 * Math.sin(stroke.phase), 'YZX');
    group.scale.setScalar(candidate.length);
    scene.add(group);
    nearby.push(group);
  }
  let lastTime = null, frame = 0;
  function strokeFor(key, dt, length, hurry, heading) {
    let stroke = strokes.get(key);
    if (!stroke) {
      stroke = new FishStroke(key ?? 0);
      strokes.set(key, stroke);
    }
    stroke.frame = frame;
    stroke.update(dt, length, hurry, heading);
    return stroke;
  }
  return {
    /**
     * @param {import('../game/schools.js').Schools} schools
     * @param {{x,y,z,heading,pitch,length,species}|null} [one] the fish on the line (game/hooked.js), y in the world
     */
    update(schools, one = null) {
      const dt = Math.max(0, schools.t - (lastTime ?? schools.t));
      lastTime = schools.t;
      frame++;
      for (const group of nearby) scene.remove(group);
      nearby.length = candidates.length = 0;
      let i = 0;
      function instance(x, y, z, heading, length, species, stroke) {
        q.setFromEuler(e.set(stroke.bank, heading - Math.PI / 2, 0, 'YZX'));
        mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.setScalar(length)));
        mesh.setColorAt(i, c.set(species.color));
        phase.array[i] = stroke.phase;
        wag.array[i] = stroke.wag;
        i++;
      }
      schools.each((x, y, z, heading, length, species, ph, hurry) => {
        if (i + candidates.length >= max) return;
        const stroke = strokeFor(ph, dt, length, hurry, heading);
        const distance = p.set(x, y, z).distanceTo(G.uPlayer.value) - (stroke.close ? .55 : 0);
        if (species.id && distance < detailRadius) {
          candidates.push({ x, y, z, heading, length, species, stroke, distance });
        } else {
          stroke.close = false;
          instance(x, y, z, heading, length, species, stroke);
        }
      });
      candidates.sort((a, b) => a.distance - b.distance);
      for (const candidate of candidates) {
        const { x, y, z, heading, length, species, stroke } = candidate;
        stroke.close = nearby.length < detailCount;
        if (stroke.close) nearFish(candidate, dt);
        else instance(x, y, z, heading, length, species, stroke);
      }
      if (one && i < max) {
        const stroke = strokeFor(null, dt, one.length, one.hurry, one.heading);
        q.setFromEuler(e.set(stroke.bank, one.heading - Math.PI / 2, -one.pitch, 'YZX'));
        mesh.setMatrixAt(i, m.compose(p.set(one.x, one.y, one.z), q, s.setScalar(one.length)));
        mesh.setColorAt(i, c.set(one.species.color).multiplyScalar(2.6));   // the one that matters stands out
        phase.array[i] = stroke.phase;
        wag.array[i] = stroke.wag;
        i++;
      }
      for (const key of strokes.keys()) if (strokes.get(key).frame !== frame) strokes.delete(key);
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = phase.needsUpdate = wag.needsUpdate = true;
    },
  };
}
