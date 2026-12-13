// Painted-style minimap, north up, drawn from the real terrain: depth bands, shore, pines and the village.
// A tile twice the window is painted once and re-painted only when the player nears its edge.

const W = 271, H = 164, RES = 2;              // window in UI units, canvas pixels per unit
const WATER = [[0.6, '#9ed3d6'], [2, '#6fb6c6'], [5, '#4b98b4'], [10, '#347c9e'], [Infinity, '#245f83']];
const LAND = [[0.35, '#e3d3a1'], [3, '#a9c37a'], [9, '#8fb066'], [Infinity, '#789b58']];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const bands = (list) => list.map(([max, c]) => [max, rgb(c)]);
const WATER_RGB = bands(WATER), LAND_RGB = bands(LAND);
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{heightAt:(x:number,z:number)=>number}} terrain
 * @param {{metresAcross:number, village?:{x:number,z:number}}} opts
 */
export function makeMinimap(canvas, terrain, { metresAcross, village }) {
  canvas.width = W * RES; canvas.height = H * RES;
  const g = canvas.getContext('2d');
  const scale = canvas.width / metresAcross;           // canvas pixels per metre
  const tile = document.createElement('canvas');
  tile.width = canvas.width * 2; tile.height = canvas.height * 2;
  const t = tile.getContext('2d');
  const step = 3;                                      // tile pixels per terrain sample
  const low = document.createElement('canvas');
  low.width = Math.ceil(tile.width / step); low.height = Math.ceil(tile.height / step);
  const lg = low.getContext('2d'), img = lg.createImageData(low.width, low.height);
  let cx = null, cz = null;

  const toTile = (x, z) => [(x - cx) * scale + tile.width / 2, (z - cz) * scale + tile.height / 2];

  function paint(x, z) {
    cx = x; cz = z;
    const x0 = cx - tile.width / 2 / scale, z0 = cz - tile.height / 2 / scale, m = step / scale;
    for (let j = 0; j < low.height; j++) {
      for (let i = 0; i < low.width; i++) {
        const h = terrain.heightAt(x0 + i * m, z0 + j * m);
        const list = h < 0 ? WATER_RGB : LAND_RGB, v = Math.abs(h);
        const c = list.find((b) => v < b[0])[1], k = (j * low.width + i) * 4;
        img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
      }
    }
    lg.putImageData(img, 0, 0);
    t.drawImage(low, 0, 0, low.width * step, low.height * step);
    // pines on a jittered world grid, so they stay put between re-paints
    const G = 9;
    for (let gz = Math.floor(z0 / G); gz * G < z0 + tile.height / scale; gz++) {
      for (let gx = Math.floor(x0 / G); gx * G < x0 + tile.width / scale; gx++) {
        const r = hash(gx, gz);
        if (r > 0.45) continue;
        const px = gx * G + hash(gz, gx) * G, pz = gz * G + hash(gx + 7, gz) * G;
        if (terrain.heightAt(px, pz) < 1.2) continue;
        const [a, b] = toTile(px, pz), s = 8 + r * 12;
        t.fillStyle = r < 0.22 ? '#3f6b3a' : '#557f45';
        t.beginPath(); t.moveTo(a, b - s); t.lineTo(a + s * 0.6, b + s * 0.5); t.lineTo(a - s * 0.6, b + s * 0.5); t.fill();
      }
    }
    if (village) {
      const [a, b] = toTile(village.x, village.z);
      t.fillStyle = '#c96a3c'; t.strokeStyle = '#5a3418'; t.lineWidth = 3;
      t.beginPath(); t.moveTo(a - 12, b); t.lineTo(a, b - 12); t.lineTo(a + 12, b); t.lineTo(a + 12, b + 11); t.lineTo(a - 12, b + 11); t.closePath(); t.fill(); t.stroke();
    }
  }

  /** the yellow fishing-spot pin with a hook */
  function pin(x, y) {
    g.save(); g.translate(x, y); g.scale(RES, RES);
    g.fillStyle = '#f2c230'; g.strokeStyle = '#3a2a08'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-14, -13, -10, -24, 0, -24); g.bezierCurveTo(10, -24, 14, -13, 0, 0); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(2, -20); g.lineTo(2, -12); g.arc(-1.5, -12, 3.5, 0, Math.PI); g.stroke();
    g.restore();
  }

  return {
    /** @param {{x:number,z:number}} pos @param {number} yaw facing @param {{x:number,z:number}|null} spot bubbling water */
    draw(pos, yaw, spot) {
      const mx = canvas.width / 2 / scale, mz = canvas.height / 2 / scale;
      if (cx === null || Math.abs(pos.x - cx) > mx * 0.9 || Math.abs(pos.z - cz) > mz * 0.9) paint(pos.x, pos.z);
      const [px, pz] = toTile(pos.x, pos.z);
      g.drawImage(tile, px - canvas.width / 2, pz - canvas.height / 2, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
      const sx = canvas.width / 2, sy = canvas.height / 2;
      if (spot) pin(sx + (spot.x - pos.x) * scale, sy + (spot.z - pos.z) * scale);
      g.save(); g.translate(sx, sy); g.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw))); g.scale(RES, RES);
      g.fillStyle = '#ffd23a'; g.strokeStyle = '#2b2418'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -10); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill();
      g.restore();
    },
  };
}
