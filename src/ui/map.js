// The full-screen map (M): the painted lake, covered where the player has not been. Display only.
import { STR } from './strings.js';
import { paintTerrain, hash } from './terrainPaint.js';
import { regionAt } from '../game/regions.js';

const LOCK = '<svg viewBox="0 0 24 24"><path d="M6 10V7a6 6 0 0 1 12 0v3h2v12H4V10Zm3 0h6V7a3 3 0 0 0-6 0Z" fill-rule="evenodd"/></svg>';
const STALL = '<svg viewBox="0 0 24 24"><path d="M4 4h16l2 6a3.3 3.3 0 0 1-5 2 3.3 3.3 0 0 1-5 0 3.3 3.3 0 0 1-5 0 3.3 3.3 0 0 1-5-2Zm0 10h3v2h10v-2h3v7h-5v-3H9v3H4Z"/></svg>';
const TENT = '<svg viewBox="0 0 24 24"><path d="M12 4 2 20h7l3-6 3 6h7Z"/></svg>';
const ARROW = '<svg viewBox="-12 -12 24 24"><path d="M0-10 8 9 0 5-8 9Z"/></svg>';

/** world metres -> 0..1 across a map reaching `half` metres from the centre, north up */
export const toMap = (x, z, half) => [(x + half) / (2 * half), (z + half) / (2 * half)];

/** smooth value noise in 0..1 */
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
  const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - s) + hash(i + 1, j) * s) * (1 - t) + (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s) * t;
}

/**
 * @param {HTMLElement} root
 * @param {{heightAt:(x:number,z:number)=>number}} terrain
 * @param {{cfg:object, regions:object, islands:object[], village:{x:number,z:number}, discovery:{has:(id:string)=>boolean}, onClose:()=>void}} o
 */
export function makeMap(root, terrain, { cfg, regions, islands, village, discovery, onClose, onTravel }) {
  const el = document.createElement('div');
  el.className = 'map'; el.hidden = true;
  el.innerHTML = `<div class="map-sheet"><canvas></canvas></div>
    <div class="map-labels"></div>
    <div class="map-north">▲<b>N</b></div>
    <header><h2>${STR.map.title}</h2><button type="button" data-do="close">${STR.map.close}</button></header>
    <footer><strong class="explored"></strong><span class="map-locked">${LOCK}${STR.map.locked}</span><span>${STR.map.help}</span></footer>`;
  root.appendChild(el);
  const q = (s) => el.querySelector(s);
  const sheet = q('.map-sheet canvas'), labels = q('.map-labels');
  const half = cfg.halfSize, size = cfg.pixels;
  sheet.width = sheet.height = size;
  let base = null, marks = [];

  /** terrain once, clouds over the unknown regions every time */
  function paint() {
    if (!base) {
      base = document.createElement('canvas');
      base.width = base.height = size;
      paintTerrain(base, terrain, { x0: -half, z0: -half, scale: size / (2 * half), step: 1.4 });
    }
    const g = sheet.getContext('2d'), n = cfg.fogCells;
    g.drawImage(base, 0, 0);
    const fog = document.createElement('canvas');
    fog.width = fog.height = n;
    const fg = fog.getContext('2d'), img = fg.createImageData(n, n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * 2 * half - half, z = ((j + 0.5) / n) * 2 * half - half;
        // wobbled lookup, so the clouds end in a ragged edge and not a ruled line
        const wx = x + (noise(x / 140, z / 140) - 0.5) * 160, wz = z + (noise(z / 140, x / 140) - 0.5) * 160;
        if (discovery.has(regionAt(regions, [], wx, wz).id)) continue;
        // unexplored: deep slate mist with slow swirls
        const k = (j * n + i) * 4, puff = noise(x / 260, z / 260) * 20 + noise(x / 90, z / 90) * 8;
        img.data[k] = 24 + puff * 0.7; img.data[k + 1] = 38 + puff; img.data[k + 2] = 52 + puff * 1.15; img.data[k + 3] = 252;
      }
    }
    fg.putImageData(img, 0, 0);
    g.filter = 'blur(7px)';
    g.drawImage(fog, -10, -10, size + 20, size + 20);
    g.filter = 'none';
    // chart grid, every 450 m
    g.strokeStyle = '#ffffff14'; g.lineWidth = 1.5;
    g.beginPath();
    for (let p = 0; p <= size; p += size / 6) { g.moveTo(p, 0); g.lineTo(p, size); g.moveTo(0, p); g.lineTo(size, p); }
    g.stroke();
  }

  function addMark(cls, x, z, html) {
    const m = document.createElement('div');
    m.className = `mark ${cls}`; m.innerHTML = html;
    labels.appendChild(m);
    marks.push({ el: m, x, z });
    return m;
  }

  /** puts the HTML labels over the sheet */
  function place() {
    const r = sheet.getBoundingClientRect();
    for (const m of marks) {
      const [u, v] = toMap(m.x, m.z, half);
      m.el.style.translate = `${r.left + u * r.width}px ${r.top + v * r.height}px`;
    }
  }

  function close() {
    if (el.hidden) return;
    el.hidden = true;
    onClose();
  }
  el.addEventListener('click', (e) => { if (e.target.closest('button')) close(); });
  addEventListener('resize', () => { if (!el.hidden) place(); });

  return {
    get isOpen() { return !el.hidden; },
    close,
    /** @param {{pos:{x,z}, yaw:number, spot:{x,z}|null}} s */
    open({ pos, yaw, spot, camps = [], boat = false }) {
      el.hidden = false;
      paint();
      q('.explored').textContent = STR.regionsFound(regions.anchors.filter(a => discovery.has(a.id)).length, regions.anchors.length);
      q('header button').focus({preventScroll:true});
      labels.textContent = ''; marks = [];
      for (const a of regions.anchors) {
        const known = discovery.has(a.id);
        addMark(known ? 'region' : 'region unknown', a.x, a.z, known ? '<b></b>' : STR.map.unknown).querySelector('b')?.append(a.name);
      }
      q('.map-locked').style.visibility = boat ? 'hidden' : '';       // the islands open up with the boat
      if (!boat) for (const i of islands) addMark('lock', i.x, i.z, LOCK).title = i.name;
      addMark('market', village.x, village.z, `${STALL}<b>${STR.market.name}</b>`);
      if (spot) addMark('spot', spot.x, spot.z, '');
      addMark('you', pos.x, pos.z, ARROW).querySelector('svg').style.rotate = `${Math.atan2(Math.sin(yaw), -Math.cos(yaw))}rad`;
      for (const c of camps) {
        const m = addMark('camp', c.x, c.z, `<button type="button" aria-label="${STR.travel}">${TENT}</button>`);
        m.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); close(); onTravel(c); });
      }
      place();
    },
  };
}
