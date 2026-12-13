// The map look of the real terrain, shared by the minimap, and the full map: a clean relief
// chart (smooth height tints, hill shading, fine contour lines, a pale coastline), with no vegetation.

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** colour by height in metres, blended between stops */
const STOPS = [
  [-30, '#123a57'], [-14, '#17506f'], [-6, '#22718c'], [-2.5, '#3695a5'], [-0.8, '#62bcb9'], [-0.01, '#9ad8c9'],
  [0, '#e9d9ab'], [0.7, '#e4d3a2'], [1.6, '#b9c084'], [6, '#8fab6c'], [22, '#6f9160'], [60, '#62805a'],
  [120, '#8a8566'], [190, '#94877a'], [260, '#b9b2ab'], [340, '#f1f2ee'],
].map(([h, c]) => [h, rgb(c)]);
export const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

/** @returns {[number,number,number]} the tint of a height */
export function tint(h) {
  let i = 1;
  while (i < STOPS.length - 1 && h > STOPS[i][0]) i++;
  const [h0, a] = STOPS[i - 1], [h1, b] = STOPS[i];
  const t = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Paints the area starting at world (x0, z0), north up, filling `canvas`.
 * @param {HTMLCanvasElement} canvas
 * @param {{heightAt:(x:number,z:number)=>number}} terrain
 * @param {{x0:number, z0:number, scale:number, step:number}} o scale = canvas pixels per metre, step = canvas pixels per sample
 */
export function paintTerrain(canvas, terrain, { x0, z0, scale, step }) {
  const w = Math.ceil(canvas.width / step), h = Math.ceil(canvas.height / step), m = step / scale, W = w + 2;
  const height = new Float32Array(W * (h + 2));
  for (let j = 0; j < h + 2; j++) for (let i = 0; i < W; i++) height[j * W + i] = terrain.heightAt(x0 + (i - 1) * m, z0 + (j - 1) * m);

  const low = document.createElement('canvas');
  low.width = w; low.height = h;
  const lg = low.getContext('2d'), img = lg.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = (j + 1) * W + i + 1, y = height[k], left = height[k - 1], right = height[k + 1], up = height[k - W], down = height[k + W];
      let [r, g, b] = tint(y);
      // light from the north-west
      const slope = (right - left + down - up) / (2 * m);
      const light = y >= 0 ? Math.min(1.28, Math.max(0.62, 1 + slope * 0.55)) : Math.min(1.08, Math.max(0.92, 1 + slope * 0.12));
      r *= light; g *= light; b *= light;
      const gap = y >= 0 ? 14 : 6, line = Math.floor(y / gap);
      if (line !== Math.floor(right / gap) || line !== Math.floor(down / gap)) { const f = y >= 0 ? 0.9 : 1.1; r *= f; g *= f; b *= f; }
      // the coastline
      if (y < 0 && (left >= 0 || right >= 0 || up >= 0 || down >= 0)) { r = 235; g = 248; b = 240; }
      const p = (j * w + i) * 4;
      img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
    }
  }
  lg.putImageData(img, 0, 0);
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(low, 0, 0, w * step, h * step);
}
