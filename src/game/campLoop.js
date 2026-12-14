// The camp wired to the world: choosing the spot (B), building it, sitting on the log (E) to roast a
// marshmallow, taking it down (X twice) and travelling back to it from the map.
import * as THREE from 'three';
import { G } from '../render/common.js';
import { makeCamp, makeGhost, makeStick, campLayout } from '../render/camp.js';
import { Camps, Roast, siteProblem } from './camp.js';

const LEGS = ['RightUpLeg', 'LeftUpLeg', 'RightLeg', 'LeftLeg'];

/**
 * @param {{scene:THREE.Scene, terrain:{heightAt:Function}, veg:object, cfg:object, storage:Storage,
 *   regionOf:(x:number,z:number)=>{id:string}, hud:object, sounds?:{snap:()=>void}}} o
 */
export function makeCampLoop({ scene, terrain, veg, cfg, storage, regionOf, hud, follow, tod, upgrades = new Set(), catches = () => [] }) {
  const camps = new Camps(storage), roast = new Roast(cfg.roast);
  const heightAt = (x, z) => terrain.heightAt(x, z);
  const world = { heightAt, blocked: (x, z, r) => veg.blocked(x, z, r) };
  const ghost = makeGhost(scene, heightAt, cfg.radius), stick = makeStick(scene);
  const built = new Map();
  let mode = 'free';                // free | placing | building | sitting | choosing | sleeping
  let slept = 0, wake = null;
  let seatOf = null, confirm = null, confirmLeft = 0, eaten = 0;
  const hand = new THREE.Vector3(), rest = new THREE.Vector3(), tip = new THREE.Vector3();

  const clearPlants = () => veg.clear(camps.list.map((c) => ({ x: c.x, z: c.z, r: cfg.clear })));
  const show = (camp, build) => built.set(camp, makeCamp(scene, heightAt, camp, cfg, build, upgrades, catches()));
  for (const c of camps.list) show(c, false);
  clearPlants();
  const larderKey = () => catches().map((f) => f.species.id + f.cm).join();
  let shown = larderKey();
  const rebuild = () => { for (const c of camps.list) { built.get(c)?.dispose(); show(c, false); } };

  const siteAt = (player, yaw) => {
    const x = player.pos.x + Math.sin(yaw) * cfg.ahead, z = player.pos.z + Math.cos(yaw) * cfg.ahead;
    return { x, z, yaw, region: regionOf(x, z).id };
  };

  /** bend the legs to sit, or straighten them again */
  function legs(fisher, sitting) {
    for (const n of LEGS) fisher.bone['mixamorig' + n]?.rotation.set(sitting ? (n.endsWith('UpLeg') ? -1.45 : 1.35) : 0, 0, 0);
  }

  function stand(player, fisher) {
    const p = built.get(seatOf).layout.stand;
    player.pos.copy(p);
    legs(fisher, false);
    stick.hide();
    mode = 'free'; seatOf = null;
  }

  // a standing camp is solid: the tent and the fire ring (the log is for sitting on)
  let shapes = [], shaped = '';
  function solids() {
    const big = upgrades.has('cabin'), key = camps.list.map((c) => `${c.x},${c.z},${c.yaw}`).join(';') + big;
    if (key !== shaped) {
      shaped = key;
      shapes = camps.list.flatMap((c) => {
        const s = Math.sin(c.yaw), co = Math.cos(c.yaw), y = heightAt(c.x, c.z);
        const deep = big ? 3.2 : 2.95;
        return [{ x: c.x + s * deep, z: c.z + co * deep, hw: big ? 1.7 : 1.15, hd: big ? 1.2 : 0.95, yaw: c.yaw, y1: y + (big ? 2.4 : 1.8) }, { x: c.x, z: c.z, r: 0.55, y1: y + 0.6 }];
      });
    }
    return shapes;
  }

  return {
    camps,
    solids,
    /** the standing camps as drawn */
    views: () => [...built.values()],
    /** builds every standing camp again, with whatever has been bought since */
    refresh: rebuild,
    get mode() { return mode; },
    /** fishing and walking wait while this is true */
    get busy() { return mode !== 'free' && mode !== 'placing'; },
    get asleep() { return mode === 'sleeping'; },
    get placing() { return mode === 'placing'; },
    get sitting() { return mode === 'sitting'; },

    /** a key went down during play; @returns {boolean} true if the camp used it */
    key(code, player, fisher, canBuild) {
      if (mode === 'sleeping') return true;
      if (mode === 'choosing') {
        const pick = cfg.wake[['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code.replace('Numpad', 'Digit'))];
        if (pick) { wake = pick; slept = 0; mode = 'sleeping'; }
        else if (code === 'KeyZ' || code === 'KeyE') { mode = 'free'; seatOf = null; }
        return true;
      }
      if (code === 'KeyZ') {
        const c = mode === 'sitting' ? seatOf : mode === 'free' && canBuild && camps.near(player.pos.x, player.pos.z, cfg.sitReach);
        if (!c || !built.get(c).built) return false;
        if (mode === 'sitting') stand(player, fisher);
        seatOf = c; mode = 'choosing';
        return true;
      }
      if (code === 'KeyB') {
        if (mode === 'placing') mode = 'free';
        else if (mode === 'free' && canBuild) mode = 'placing';
        return true;
      }
      if (code === 'KeyE') {
        if (mode === 'sitting') { stand(player, fisher); return true; }
        const c = mode === 'free' && canBuild && camps.near(player.pos.x, player.pos.z, cfg.sitReach);
        if (!c || !built.get(c).built) return false;
        seatOf = c; mode = 'sitting'; roast.reset(); eaten = 0;
        // look from the side, so the stick and the fire are both in sight (the mouse still turns it)
        follow.yaw = c.yaw + cfg.sitView.turn; follow.pitch = cfg.sitView.pitch;
        return true;
      }
      if (code === 'KeyX' && mode === 'free') {
        const c = camps.near(player.pos.x, player.pos.z, cfg.removeReach);
        if (!c) return false;
        if (confirm === c && confirmLeft > 0) {
          built.get(c).dispose(); built.delete(c); camps.remove(c); clearPlants();
          confirm = null; hud.say('removed');
        } else { confirm = c; confirmLeft = 3; hud.say('confirmRemove'); }
        return true;
      }
      return false;
    },

    /** where to put the player when travelling to a camp */
    arrival(camp) {
      const p = campLayout(heightAt, camp).stand;
      return { x: p.x, z: p.z, yaw: camp.yaw };
    },

    /**
     * @param {{pressed:boolean, held:boolean}} button primary mouse button
     * @param {boolean} moving the player is pushing a movement key
     */
    update(dt, { player, fisher, camYaw, button, moving }) {
      confirmLeft -= dt;
      // a fish caught or sold changes what hangs at the camps
      const key = mode === 'building' ? shown : larderKey();
      if (key !== shown) { shown = key; rebuild(); }
      let prompt = '', heat = null;
      if (mode === 'placing') {
        const site = siteAt(player, camYaw), problem = siteProblem(world, cfg, camps.list, site);
        ghost.show(site, !problem);
        prompt = problem ?? 'place';
        if (button.pressed && !problem) {
          camps.add(site); show(site, true); clearPlants();
          mode = 'building'; seatOf = site; player.yaw = site.yaw;
        }
      }
      if (mode !== 'placing') ghost.hide();
      if (mode === 'building' && built.get(seatOf).built) { mode = 'free'; seatOf = null; hud.say('ready'); }
      if (mode === 'building') prompt = 'building';

      let nearest = null, best = 60;
      for (const [c, view] of built) {
        view.update(dt, G.uT.value);
        const d = Math.hypot(c.x - player.pos.x, c.z - player.pos.z);
        if (d < best) { best = d; nearest = view; }
      }
      if (nearest) {
        const f = nearest.layout.at(0, 0, 0.6), flick = 1 + 0.12 * Math.sin(G.uT.value * 13) + 0.08 * Math.sin(G.uT.value * 23);
        G.uFire.value.set(f.x, f.y, f.z, nearest.power * flick);
      } else G.uFire.value.w = 0;

      if (mode === 'choosing') prompt = 'sleep';
      // walking away closes the question
      if (mode === 'choosing' && moving) { mode = 'free'; seatOf = null; }
      if (mode === 'sleeping') {
        const fade = cfg.sleepFade, before = slept;
        slept += dt;
        // dark in, the clock jumps in the middle, light again
        hud.fade(Math.min(1, slept / fade, Math.max(0, (fade * 3 - slept) / fade)));
        fisher.root.visible = slept < fade || slept > fade * 2;
        if (before < fade * 1.5 && slept >= fade * 1.5) {
          tod.sleepTo(wake.hour);
          player.pos.copy(built.get(seatOf).layout.stand);
          follow.yaw = player.yaw = seatOf.yaw;
        }
        if (slept >= fade * 3) { fisher.root.visible = true; hud.fade(0); hud.say(`woke_${wake.id}`); mode = 'free'; seatOf = null; }
      }
      if (mode === 'free') {
        const c = camps.near(player.pos.x, player.pos.z, cfg.sitReach);
        if (c) prompt = 'sit';
      }
      if (mode === 'sitting') {
        const view = built.get(seatOf), { layout } = view;
        if (moving) { stand(player, fisher); return; }
        const yaw = seatOf.yaw;
        fisher.root.rotation.y = player.yaw = yaw;
        legs(fisher, true);
        // drop the body until the hips rest on the log
        player.pos.copy(layout.seat);
        fisher.root.position.copy(layout.seat);
        fisher.root.updateMatrixWorld(true);
        const hips = fisher.bone.mixamorigHips.getWorldPosition(tip).y - fisher.root.position.y;
        fisher.root.position.y = layout.seat.y - hips + 0.1;
        player.pos.y = fisher.root.position.y;
        fisher.root.updateMatrixWorld(true);
        fisher.socket('hand_R').getWorldPosition(hand);

        eaten -= dt;
        if (eaten <= 0 && eaten > -dt) roast.reset();
        const result = eaten > 0 ? null : roast.update(dt, button.held);
        if (result) {
          hud.say(result);
          if (result !== 'raw') eaten = 1.6;
        }
        rest.copy(layout.at(0.35, -0.55, 0.9));
        tip.copy(layout.at(0.02, -0.03, 0.62));
        rest.lerp(tip, roast.closeness);
        stick.show(hand, rest, roast.heat, eaten > 0);
        prompt = 'roast';
        heat = roast.heat;
      }
      hud.update(dt, prompt, heat);
    },
  };
}
