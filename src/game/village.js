import { pushOut } from './collision.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Pick a greeting from the current weather, time and previous conversations. */
export function greeting(person, sky, cfg) {
  const def = person.def;
  return sky.rain >= cfg.rain ? def.rain : sky.night ? def.night : person.visits ? def.again : def.hello;
}

/** Residents follow short walking circuits. Obstacles and shorelines are sampled before stepping. */
export class Village {
  constructor(cfg, terrain, solids) {
    this.cfg = cfg;
    this.terrain = terrain;
    this.solids = solids;
    this.people = cfg.residents.map((def, index) => {
      const [x,z] = def.path[0];
      return { def, portrait:index+1, x, z, y: terrain.heightAt(x,z), yaw: 0, next: 1, visits: 0,
        travel: 0, wait: cfg.rest + index, blocked: 0, r: cfg.radius, noCam: true };
    });
  }

  /** Find the nearest reachable conversation partner without talking through walls. */
  nearest(pos) {
    let best = null, radius = this.cfg.reach;
    for (const p of this.people) {
      const distance = Math.hypot(pos.x-p.x, pos.z-p.z);
      if (distance > radius || Math.abs(p.y-pos.y) > this.cfg.maxHeight) continue;
      const clear = this.solids.reach({ ...pos, y: pos.y+1 }, { x:p.x, y:p.y+1, z:p.z }, .05);
      if (clear < 1) continue;
      best = p;
      radius = distance;
    }
    return best;
  }

  /** Walk, pause to meet a visitor, or return to the first stop at night and in rain. */
  update(dt, visitor, sky) {
    const cfg = this.cfg, home = sky.night || sky.rain >= cfg.rain;
    for (const p of this.people) {
      p.travel = 0;
      const distance = Math.hypot(visitor.x-p.x,visitor.z-p.z);
      if (distance > cfg.active) continue;
      const route = p.def.path;
      if (home && !p.home) { p.next=0; p.wait=0; }
      if (!home && p.home) { p.next=1; p.wait=0; }
      p.home = home;
      const watching = distance < cfg.reach + cfg.attention;
      const [gx,gz] = route[p.next];
      const dx = gx-p.x, dz = gz-p.z, gap = Math.hypot(dx,dz);
      const target = watching ? Math.atan2(visitor.x-p.x,visitor.z-p.z) : Math.atan2(dx,dz);
      if (watching || (p.wait <= 0 && gap > cfg.arrive))
        p.yaw += wrap(target-p.yaw)*(1-Math.exp(-cfg.turn*dt));
      if (watching || (p.wait -= dt) > 0) continue;
      if (gap <= cfg.arrive) {
        if (!home) { p.next=(p.next+1)%route.length; p.wait=cfg.rest; }
        continue;
      }
      if (Math.abs(wrap(p.yaw-target)) > .75) continue;
      const step = Math.min(gap,p.def.speed*dt);
      const nearby = this.solids.near(p.x,p.z,1+p.r);
      for (const angle of [0,.7,-.7,1.36,-1.36]) {
        const yaw = target + angle, x = p.x + Math.sin(yaw)*step, z = p.z + Math.cos(yaw)*step;
        const y = this.terrain.heightAt(x,z);
        if (y < cfg.minGround || Math.abs(y-p.y) > cfg.maxStep) continue;
        let clear = true;
        for (const o of nearby) if (o !== p && !o.camOnly && pushOut(o,x,z,p.r)) { clear=false; break; }
        if (!clear) continue;
        p.x=x; p.z=z; p.y=y; p.travel=step;
        break;
      }
      p.blocked = p.travel ? 0 : p.blocked+dt;
      if (p.blocked >= cfg.retry) {
        p.next = home ? 0 : (p.next+1)%route.length;
        p.wait = cfg.rest; p.blocked=0;
      }
    }
  }
}
