// A still of a species' 3D fish for the catch card and the diary, drawn once on its own small renderer.
import * as THREE from 'three';
import MODELS from '../data/fishModels.json';
import { fish } from '../models/fish.js';

const W = 640, H = 360;
let renderer = null;
const done = new Map();

/** @param {string} id species id  @returns {string|null} a transparent PNG data URL, or null if the species has no model */
export function fishPortrait(id) {
  const spec = MODELS[id];
  if (!spec || id.startsWith('_')) return null;
  if (done.has(id)) return done.get(id);
  renderer ??= new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  const scene = new THREE.Scene(), { root: group } = fish(id);
  group.rotation.set(0.04, -0.28, 0.05);
  scene.add(group, new THREE.HemisphereLight('#fff6e0', '#a89878', 2.4));
  const sun = new THREE.DirectionalLight('#fff0d0', 2);
  sun.position.set(0.5, 1, 1);
  scene.add(sun);
  const camera = new THREE.OrthographicCamera(-0.56, 0.56, 0.315, -0.315, 0.1, 10);
  camera.position.set(0, 0, 2);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL();
  group.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    o.material.map?.dispose();
    o.material.dispose();
  });
  done.set(id, url);
  return url;
}
