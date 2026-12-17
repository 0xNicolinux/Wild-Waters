import * as THREE from 'three';
import { fish as createFish } from '../models/fish.js';
import { FishStroke } from './fishMesh.js';
import { animalBatch, animalView } from './animalBatch.js';

/** Draw schools with the species model at every distance, sharing surface deformation. */
export function makeSchools(scene, max) {
  const models = new Map(), strokes = new Map(), view = animalView();
  let lastTime = null, frame = 0;
  return {
    update(schools, one = null, camera = null) {
      const dt = Math.max(0, schools.t - (lastTime ?? schools.t));
      lastTime = schools.t;
      frame++;
      view.begin(camera);
      for (const model of models.values()) model.batch.begin();
      let count = 0;
      function draw(x, y, z, heading, length, species, key, hurry, pitch = 0) {
        if (count >= max) return;
        let stroke = strokes.get(key);
        if (!stroke) {
          stroke = new FishStroke(key ?? 0);
          strokes.set(key, stroke);
        }
        stroke.frame = frame;
        stroke.update(dt, length, hurry, heading);
        if (camera && !view.sees(x, y, z, length)) return;
        const id = species.id;
        if (!models.has(id)) {
          const rig = createFish(id, { school: true }), root = new THREE.Group();
          root.add(rig.root);
          const batch = animalBatch(scene, 'school:' + id, root, max);
          models.set(id, { rig, root, batch, clock: stroke.phase });
        }
        const model = models.get(id);
        if (model.frame !== frame) {
          model.clock += dt * (.9 + 1.65 * stroke.effort);
          model.rig.update(model.clock);
          model.frame = frame;
        }
        model.root.position.set(x, y, z);
        model.root.rotation.set(stroke.bank, heading - Math.PI / 2, -pitch + .035 * Math.sin(stroke.phase), 'YZX');
        model.root.scale.setScalar(length);
        model.batch.add();
        count++;
      }
      schools.each(draw);
      if (one) draw(one.x, one.y, one.z, one.heading, one.length, one.species, null, one.hurry, one.pitch);
      for (const [key, stroke] of strokes) if (stroke.frame !== frame) strokes.delete(key);
      for (const model of models.values()) model.batch.end();
    },
  };
}
