// The bucket and the fish as things in the world: in the fisher's hand or set down on the ground.
import * as THREE from 'three';
import { material, mesh, fishModel } from './tackle.js';

function bucketModel() {
  const group = new THREE.Group();
  const tin = material('#8d9aa3', 0.7), rim = material('#5d6a73', 0.8), water = material('#3f7f93', 0.9);
  mesh(new THREE.CylinderGeometry(0.19, 0.145, 0.3, 18, 1, true).translate(0, 0.15, 0), tin, group);
  mesh(new THREE.CircleGeometry(0.145, 18).rotateX(-Math.PI / 2).translate(0, 0.005, 0), rim, group);
  mesh(new THREE.TorusGeometry(0.19, 0.012, 6, 24).rotateX(Math.PI / 2).translate(0, 0.3, 0), rim, group);
  mesh(new THREE.CircleGeometry(0.172, 18).rotateX(-Math.PI / 2).translate(0, 0.21, 0), water, group);
  mesh(new THREE.TorusGeometry(0.19, 0.008, 6, 20, Math.PI).translate(0, 0.3, 0), rim, group);   // handle
  return group;
}

/**
 * @param {THREE.Scene} scene
 * @param {{species:object[], heightAt:(x:number,z:number)=>number}} o
 */
export function makeItems(scene, { species, heightAt }) {
  const byId = new Map(species.map((s) => [s.id, s]));
  const made = new Map();                             // ground entry or 'held' key -> object
  const hand = new THREE.Vector3();

  const build = (item) => {
    if (item.type === 'bucket') { const g = bucketModel(); scene.add(g); return { item, group: g }; }
    const f = fishModel();
    f.len = f.paint(byId.get(item.fish.id), item.fish.cm);
    scene.add(f.group);
    return { item, group: f.group, len: f.len };
  };
  const drop = (key) => { const o = made.get(key); if (o) { scene.remove(o.group); made.delete(key); } };
  const want = (key, item) => {
    if (made.get(key)?.item !== item) { drop(key); made.set(key, build(item)); }
    return made.get(key);
  };

  return {
    /**
     * @param {import('../game/inventory.js').Inventory} inv
     * @param {{socket:(n:string)=>THREE.Object3D}} fisher
     * @param {number} yaw facing
     * @param {boolean} holding show what is in hand (not while camping)
     */
    update(inv, fisher, yaw, holding) {
      const keep = new Set();
      for (const g of inv.ground) {
        const o = want(g, g.item);
        keep.add(g);
        o.group.position.set(g.x, heightAt(g.x, g.z), g.z);
        if (g.item.type === 'fish') {
          o.group.position.y += 0.06 * o.len;
          o.group.rotation.set(Math.PI / 2, (g.x * 7 + g.z * 3) % 6, 0, 'YXZ');       // lying on its side
        }
      }
      const held = inv.held;
      if (holding && (held?.type === 'bucket' || held?.type === 'fish')) {
        const o = want('held', held);
        keep.add('held');
        fisher.socket('hand_R').getWorldPosition(hand);
        o.group.position.copy(hand);
        if (held.type === 'bucket') { o.group.position.y -= 0.47; o.group.rotation.set(0, yaw, 0); }   // hangs by its handle
        else { o.group.position.y -= o.len * 0.42; o.group.rotation.set(0, yaw + Math.PI / 2, Math.PI / 2, 'YXZ'); }   // held by the head
      }
      for (const key of [...made.keys()]) if (!keep.has(key)) drop(key);
    },
  };
}
