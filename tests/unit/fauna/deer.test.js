import { it, expect } from 'vitest';
import { Vector3 } from 'three';
import { land } from '../../../src/models/land.js';
import fauna from '../../../src/data/fauna.json';

it('gallops with suspension, grounded stance and no hoof slip', () => {
  const rig = land('deer'), cfg = fauna.deer.motion;
  const hooves = [-1,1].flatMap(f => [-1,1].map(s => rig.root.getObjectByName('hoof_' + f + '_' + s)));
  const last = new Map(), p = new Vector3();
  let airborne = 0, grounded = 0, slip = 0;
  rig.root.scale.setScalar(cfg.scale);
  for (let i=0; i<240; i++) {
    const cycle = i/120;
    rig.root.position.x = cfg.runLength * cycle;
    rig.update(cycle * 1.28, { cycle, cfg, running: true, moving: true });
    rig.root.updateMatrixWorld(true);
    for (const foot of hooves) {
      foot.getWorldPosition(p);
      const height = p.y - .088*cfg.scale;
      expect(height).toBeGreaterThanOrEqual(-1e-6);
      if (height > 1e-6) { last.delete(foot); continue; }
      if (last.has(foot)) slip = Math.max(slip, Math.abs(last.get(foot) - p.x));
      last.set(foot,p.x);
    }
    if (last.size) grounded++; else airborne++;
  }
  expect(grounded).toBeGreaterThan(100);
  expect(airborne).toBeGreaterThan(20);
  expect(slip).toBeLessThan(.001);
});
