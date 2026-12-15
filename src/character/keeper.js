// The market keeper wears a separate Blender model in the head bone's local space.
import { MathUtils } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadFisherman } from './fisherman.js';
import { material, depth } from '../render/camp.js';

export async function loadKeeper() {
  const [body, accessory] = await Promise.all([
    loadFisherman('f'),
    new GLTFLoader().loadAsync('/assets/market_hat.glb').catch(error => {
      console.warn('Market hat unavailable, keeping the cap', error);
    }),
  ]);
  const hat = accessory?.scene.getObjectByName('market_hat');
  if (hat) {
    hat.material.dispose();
    hat.material = material(0xffffff, 0.23);
    hat.material.vertexColors = true;
    hat.userData.shadow = depth;
    body.bone.mixamorigHead.add(hat);
    body.setPart('hat', false);
  }
  return body;
}

// Only look at customers on the front side of the stall. Fade out before
// the player passes behind the counter, keeping the neck within a natural arc.
export function customerYaw(root, customer) {
  const x = customer.x - root.position.x, z = customer.z - root.position.z;
  const angle = Math.atan2(x, z) - root.rotation.y;
  const direction = Math.atan2(Math.sin(angle), Math.cos(angle));
  const near = 1 - MathUtils.smoothstep(Math.hypot(x, z), 3, 7);
  const front = 1 - MathUtils.smoothstep(Math.abs(direction), 1.1, 1.8);
  return MathUtils.clamp(direction, -0.72, 0.72) * near * front;
}
