// Draws the schools of src/game/schools.js as one instanced mesh: a spindle with tail and back fin that bends
// as it swims. They are drawn with the solid world, so the lake is laid over them like over the bed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';

const VS = `
uniform float uT;
in float aPhase, aBeat;
out vec3 vW, vN, vCol;
void main(){
  // nose at +x: the body waves from head to tail
  vec3 p=position;
  float tail=smoothstep(.35,-.65,p.x);
  p.z+=sin(uT*aBeat+aPhase+p.x*5.)*.11*tail;
  vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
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
  return mergeGeometries([
    new THREE.SphereGeometry(0.5, 12, 8).scale(1, 0.3, 0.26),
    new THREE.ConeGeometry(0.16, 0.26, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.14).translate(-0.56, 0, 0),
    new THREE.ConeGeometry(0.09, 0.14, 4).scale(1.5, 1, 0.14).translate(-0.05, 0.17, 0),
  ]);
}

/**
 * @param {THREE.Scene} scene
 * @param {number} max fish drawn at once
 */
export function makeSchools(scene, max) {
  const geo = body();
  const phase = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  const beat = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute('aPhase', phase); geo.setAttribute('aBeat', beat);
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: U() });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), e = new THREE.Euler();
  mesh.setColorAt(0, c);                                  // makes the colour buffer before the first compile
  mesh.count = 0;
  scene.add(mesh);
  return {
    /**
     * @param {import('../game/schools.js').Schools} schools
     * @param {{x,y,z,heading,pitch,length,species}|null} [one] the fish on the line (game/hooked.js), y in the world
     */
    update(schools, one = null) {
      let i = 0;
      schools.each((x, y, z, heading, length, species, ph, hurry) => {
        if (i >= max) return;
        q.setFromAxisAngle(up, heading - Math.PI / 2);       // the model's nose is +x, heading 0 is +z
        mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.setScalar(length)));
        mesh.setColorAt(i, c.set(species.color));
        phase.array[i] = ph;
        beat.array[i] = Math.max(2, 6 + 10 * hurry) + 1.5 / Math.max(length, 0.2);   // hurry < 0: hanging still
        i++;
      });
      if (one && i < max) {
        q.setFromEuler(e.set(0, one.heading - Math.PI / 2, -one.pitch, 'YZX'));
        mesh.setMatrixAt(i, m.compose(p.set(one.x, one.y, one.z), q, s.setScalar(one.length)));
        mesh.setColorAt(i, c.set(one.species.color).multiplyScalar(2.6));   // the one that matters stands out
        phase.array[i] = 0;
        beat.array[i] = 7 + 12 * one.hurry;
        i++;
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = phase.needsUpdate = beat.needsUpdate = true;
    },
  };
}
