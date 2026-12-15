// The HUD minimap: the painted terrain around the player, turning with the camera, with the player arrow,
// the north badge and markers drawn over it.
import { paintTerrain } from './terrainPaint.js';
import { bearing } from './geo.js';

const ARROW = '<svg class="you" viewBox="-12 -12 24 24"><path d="M0-10 8 9 0 5-8 9Z"/></svg>';
const STALL = '<svg class="pin village" viewBox="0 0 24 24"><path d="M4 4h16l2 6a3.3 3.3 0 0 1-5 2 3.3 3.3 0 0 1-5 0 3.3 3.3 0 0 1-5 0 3.3 3.3 0 0 1-5-2Zm0 10h3v2h10v-2h3v7h-5v-3H9v3H4Z"/></svg>';
const TENT = '<svg viewBox="0 0 24 24"><path d="M12 4 2 20h7l3-6 3 6h7Z"/></svg>';
const HOOK = '<svg class="pin spot" viewBox="0 0 24 24"><path d="M14 2v12a4 4 0 0 1-8 0v-2h2v2a2 2 0 0 0 4 0V2Z"/></svg>';

/**
 * Where on a w x h panel a marker sits when it is `angle` radians clockwise from "up".
 * @returns {[number,number]} a point on the rectangle inset by `inset`
 */
export function onEdge(angle, w, h, inset) {
  const x = Math.sin(angle), y = -Math.cos(angle);
  const k = Math.min((w / 2 - inset) / Math.abs(x), (h / 2 - inset) / Math.abs(y));
  return [w / 2 + x * k, h / 2 + y * k];
}

/**
 * @param {HTMLElement} box the minimap panel
 * @param {{heightAt:(x:number,z:number)=>number}} terrain
 * @param {{patch:number, metresAcross:number}} cfg src/data/menu.json minimap
 * @param {{x:number,z:number}} [village]
 */
export function makeMinimap(box, terrain, cfg, village) {
  box.innerHTML = `<canvas></canvas>${village ? STALL : ''}${HOOK}${ARROW}<b class="north">N</b>`;
  const q = (s) => box.querySelector(s);
  const you = q('.you'), north = q('.north'), spotPin = q('.spot'), house = q('.village');

  const canvas = q('canvas'), g = canvas.getContext('2d');
  const size = cfg.patch;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  let cx = null, cz = null;

  /** repaint the terrain patch centred on (x, z) */
  function paint(x, z) {
    cx = x; cz = z;
    paintTerrain(sheet, terrain, { x0: x - size / 2, z0: z - size / 2, scale: sheet.width / size, step: 2 });
  }

  // Reading clientWidth after HUD writes can synchronously lay out the page.
  let w = 0, h = 0, last = '';
  new ResizeObserver(([entry]) => {
    w = entry.contentRect.width;
    h = entry.contentRect.height;
    last = '';
  }).observe(box);
  const tents = [];
  /** the player sits a little below the middle, so there is more room ahead */
  let ox = 0, oy = 0, scale = 1, turn = 0, at = null;
  const project = (x, z) => {
    const dx = (x - at.x) * scale, dz = (z - at.z) * scale, c = Math.cos(turn), s = Math.sin(turn);
    return [ox + dx * c - dz * s, oy + dx * s + dz * c];
  };
  /** a marker on its spot, or held on the edge of the panel when it is out of view */
  function mark(el, pos, x, z, cameraBearing) {
    let [px, py] = project(x, z);
    if (px < 10 || px > w - 10 || py < 10 || py > h - 10) {
      const to = Math.atan2(x - pos.x, -(z - pos.z));
      [px, py] = onEdge(to - cameraBearing, w, h, 11);
    }
    el.style.translate = `${px}px ${py}px`;
  }

  return {
    /** @param {{x:number,z:number}} pos @param {number} yaw facing @param {number} cameraYaw @param {{x:number,z:number}|null} spot bubbling water */
    draw(pos, yaw, cameraYaw, spot, camps = []) {
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio, 2);
      const key = [dpr, pos.x.toFixed(1), pos.z.toFixed(1), yaw.toFixed(2), cameraYaw.toFixed(3), spot?.x, spot?.z, ...camps.map((c) => `${c.x}:${c.z}`)].join();
      if (key === last) return;
      last = key;
      const width = Math.round(w * dpr), height = Math.round(h * dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (cx === null || Math.hypot(pos.x - cx, pos.z - cz) > size * 0.12) paint(pos.x, pos.z);

      at = pos; ox = w / 2; oy = h * 0.62; scale = w / cfg.metresAcross; turn = cameraYaw - Math.PI;
      g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      g.fillStyle = '#1b2a36';
      g.fillRect(0, 0, w, h);
      g.translate(ox, oy);
      g.rotate(turn);
      g.scale(scale, scale);
      g.drawImage(sheet, cx - size / 2 - pos.x, cz - size / 2 - pos.z, size, size);

      const cameraBearing = bearing(cameraYaw) * Math.PI / 180;
      you.style.translate = `${ox}px ${oy}px`;
      you.style.rotate = `${cameraYaw - yaw}rad`;
      const [nx, ny] = onEdge(-cameraBearing, w, h, 11);
      north.style.translate = `${nx}px ${ny}px`;
      while (tents.length < camps.length) {
        const t = document.createElement('div');
        t.innerHTML = TENT;
        box.appendChild(t.firstChild);
        tents.push(box.lastChild);
        tents.at(-1).classList.add('pin', 'camp');
      }
      tents.forEach((t, i) => { t.style.display = camps[i] ? '' : 'none'; if (camps[i]) mark(t, pos, camps[i].x, camps[i].z, cameraBearing); });
      if (house) mark(house, pos, village.x, village.z, cameraBearing);
      spotPin.style.display = spot ? '' : 'none';
      if (spot) mark(spotPin, pos, spot.x, spot.z, cameraBearing);
    },
  };
}
