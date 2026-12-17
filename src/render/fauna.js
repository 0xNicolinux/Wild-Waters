import * as THREE from 'three';
import { animalBatch, animalView } from './animalBatch.js';
import { land } from '../models/land.js';
import { air } from '../models/air.js';
import { fish } from '../models/fish.js';

// how far the head bends when grazing, and which kinds are big enough to cast a shadow
const DIP = { deer: 1.5, capybara: 0.55, rabbit: 0.45, heron: 1.7, swan: 0.7 };
const CASTS = ['rabbit', 'deer', 'capybara', 'duck', 'bird', 'heron', 'swan', 'otter'];

// Studio meshes face +X, while a zero heading in the world points along +Z.
// [factory, metres/unit, local waterline, phase -> clip seconds]
const MODELS = {
  rabbit: [land, .32, 0], deer: [land, null, 0, 1.28 / (2 * Math.PI)],
  capybara: [land, .44, 0, 1.34 / (2 * Math.PI)], frog: [land, .119, 0],
  heron: [air, .45, 0, 2.45 / (2 * Math.PI)],
  duck: [air, .39, .23, 1 / 4.82], duckling: [air, .155, .23, 1 / 6.4],
  swan: [air, .539, .22, 1 / 3.44], turtle: [land, .217, .39, .23],
  otter: [land, .333, .5, .14],
  kingfisher: [air, .165, 0, 1 / 13], bird: [air, .53, 0, 1 / 8.4],
  butterfly: [air, .109, 0, 1 / 8], dragonfly: [air, .11, 0, 1 / 32],
  firefly: [air, .036, 0, 1 / 4.32],
  minnow: [fish, .134, 0, 1 / 10.25], leaper: [fish, .44, 0, 1 / 8.2],
};

function makeSpecies(type, scene, capacity, scale, motion) {
  const [factory, , waterline, rate] = MODELS[type];
  let sampled = -1;
  const rig = factory(type, { school: true }), group = new THREE.Group(), body = rig.root.children[0];
  group.name = 'fauna:' + type;
  rig.root.rotation.y = -Math.PI / 2;
  rig.root.position.y = -waterline;
  group.add(rig.root);
  const batch = animalBatch(scene, group.name, group, capacity, CASTS.includes(type));
  let grazer;
  rig.root.traverse(o => {
    if (o.userData.part === (type === 'deer' || type === 'heron' ? 'Pescoço' : 'Cabeça')) grazer = o;
  });
  return {
    batch,
    pose(a, height, frame) {
      group.position.set(a.x, height, a.z);
      group.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
      group.scale.setScalar(a.size * scale);
      // The simulation already provides the ballistic trajectory. Sample
      // only the tucked/extended part of the clip and remove its root motion.
      if (type === 'rabbit' || type === 'frog') {
        const rabbit = type === 'rabbit', period = rabbit ? 3.5 : 3.21;
        const u = rabbit ? (a.phase / Math.PI) % 1 : a.jump;
        rig.update(u == null || !a.gait ? 0 : .53 * period + u * (rabbit ? .54 : .66));
        body.position.y = 0;
        if (rabbit) body.rotation.z *= a.gait;
        else body.rotation.z = 0;
      } else if (motion) {
        const cycle = a.phase / (2 * Math.PI);
        rig.update(a.phase * rate, { cycle, cfg: motion, moving: a.speed > 0, running: a.speed > 0 && a.fear > 0 });
      } else if (factory !== fish || sampled !== frame) {
        // The deforming fish geometry is shared. Sample it only once per frame.
        sampled = frame;
        rig.update(a.phase * rate);
        if (type === 'leaper') {
          body.position.set(0, 0, 0);
          body.rotation.z = 0;
        }
      }
      const angle = grazer?.rotation.z;
      if (grazer) grazer.rotation.z -= a.head * (DIP[type] ?? 0) * .63;
      batch.add();
      if (grazer) grazer.rotation.z = angle;
    },
  };
}

/** Render one articulated model per species at every distance. */
export function makeFauna(scene, cfg) {
  const view = animalView(), models = new Map();
  let frame = 0;
  const counts = Object.fromEntries(Object.keys(MODELS).map(type => [type, 0]));
  return {
    update(fauna, waterAt, camera) {
      frame++;
      view.begin(camera);
      for (const type of Object.keys(counts)) counts[type] = 0;
      for (const model of models.values()) model.batch.begin();
      fauna.each((a, type) => {
        counts[type]++;
        const c = cfg[type], scale = c.motion?.scale ?? MODELS[type][1];
        const afloat = a.afloat || c.afloat || c.overWater || ['swimmer', 'leaper', 'minnow'].includes(c.kind);
        const y = a.y + (afloat ? waterAt(a.x, a.z) : 0);
        if (camera && !view.sees(a.x, y, a.z, 4 * scale * a.size)) return;
        if (!models.has(type)) {
          const capacity = type === 'duckling' ? cfg.duck.groups * cfg.duck.young.count[1]
            : c.groups ? c.groups * c.group[1] : Math.ceil(c.time / c.every[0]) + 1;
          models.set(type, makeSpecies(type, scene, capacity, scale, c.motion));
        }
        models.get(type).pose(a, y, frame);
      });
      for (const model of models.values()) model.batch.end();
    },
    get counts() { return { ...counts }; },
  };
}
