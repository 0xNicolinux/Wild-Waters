// Fish with a species' own shape and paint, built in code from src/data/fishModels.json: a lofted body, thin fins
// with rays, eyes, and one painted canvas for them all. The stroke is shared with the low-poly schools.
import * as THREE from 'three';

// Integrate the beat instead of multiplying elapsed time by a changing frequency.
// Smooth effort and banking on different time scales. Negative hurry means resting.
export class FishStroke {
  constructor(phase = 0) {
    this.phase = phase;
    this.heading = null;
    this.bank = 0;
  }

  update(dt, length, hurry, heading) {
    const effort = THREE.MathUtils.clamp(hurry, -0.4, 1);
    if (this.heading === null) this.effort = effort;
    else if (dt > 0) {
      const turn = heading - this.heading;
      const yawRate = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt;
      this.bank += (THREE.MathUtils.clamp(-yawRate * .09, -.34, .34) - this.bank) * (1 - Math.exp(-dt * 9));
    }
    this.heading = heading;
    // Exact integral of the exponential response keeps cadence independent of frame rate.
    const rate = effort > this.effort ? 14 : 6;
    const change = (effort - this.effort) * (1 - Math.exp(-dt * rate));
    const size = 1 / Math.sqrt(THREE.MathUtils.clamp(length, .36, 1.6));
    this.phase = (this.phase + ((6 + effort * 10) * dt - change * 10 / rate) * size) % (Math.PI * 2);
    this.effort += change;
    this.wag = .20 + this.effort * (this.effort < 0 ? .36 : .22);
  }
}

// The head stays rigid. The flanks follow the tangent of a travelling wave,
// keeping the highlights and the fin roots attached to the moving spine.
// aFin.x is the free span along the ray, aFin.y the side of a paired fin.
export const FISH_SWIM_GLSL = `
void swimFish(inout vec3 p, inout vec3 n, vec2 fin, float phase, float wag){
  float back=max(.28-p.x,0.);
  float a=phase-4.4*back;
  float wave=sin(a), bend=wag*back*back;
  float slope=4.4*bend*cos(a)-2.*wag*back*wave;
  if(fin.x>0.){
    float flap=sin(phase-.95*fin.x+fin.y*.32);
    if(fin.y!=0.){
      // The paired fins scull at rest and fold in during a dash.
      float stroke=(.027-.037*wag)*fin.x;
      p.z+=fin.y*stroke*(.35+flap);
      p.y+=stroke*cos(phase-.95*fin.x);
    } else {
      p.z+=fin.x*wag*.042*flap;
    }
  }
  vec2 axis=normalize(vec2(1.,slope));
  // Shorten the projected spine as it bends (small-angle chord correction).
  float sideways=bend*wave;
  p.x+=.5*sideways*wag*back*wave-axis.y*p.z;
  p.z=axis.x*p.z+sideways;
  n.xz=mat2(axis.x,axis.y,-axis.y,axis.x)*n.xz;
}`;

const LOFT = 90, RING = 48, PAINT_W = 1024, PAINT_H = 512;
// the atlas: the side view of the body on top, one cell per fin below
const BOX = { x0: -0.5, x1: 0.5, y0: -0.2, y1: 0.2 };
const FIN_CELL = 1 / 8;

/** smooth value of profile column `c` at x (Catmull-Rom through the stations) */
function along(profile, x, c) {
  const n = profile.length;
  let i = 0;
  while (i < n - 2 && x > profile[i + 1][0]) i++;
  const p = [profile[Math.max(0, i - 1)], profile[i], profile[i + 1], profile[Math.min(n - 1, i + 2)]];
  const t = Math.min(1, Math.max(0, (x - p[1][0]) / (p[2][0] - p[1][0])));
  const [a, b, d, e] = p.map((q) => q[c]);
  return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
}

/** where the side view of (x, y) lies on the atlas; uv origin bottom left */
const bodyUv = (x, y) => [(x - BOX.x0) / (BOX.x1 - BOX.x0), 0.5 + 0.5 * (y - BOX.y0) / (BOX.y1 - BOX.y0)];

/** half width of the body at (x, y), for seating eyes and paired fins on the skin */
function skinZ(spec, x, y) {
  const top = along(spec.profile, x, 1), bot = along(spec.profile, x, 2), mid = (top + bot) / 2, h = (top - bot) / 2;
  const k = Math.max(0, 1 - Math.abs((y - mid) / h) ** 2.2);
  return along(spec.profile, x, 3) * k ** (1 / 2.2);
}

function bodyGeometry(spec) {
  const x0 = spec.profile[0][0], x1 = spec.profile.at(-1)[0];
  const pos = [], uv = [], index = [];
  for (let i = 0; i <= LOFT; i++) {
    const x = x0 + (x1 - x0) * i / LOFT;
    const top = along(spec.profile, x, 1), bot = along(spec.profile, x, 2), mid = (top + bot) / 2, h = (top - bot) / 2;
    // the gill cover stands a hair proud of the flank behind it
    const proud = spec.gill && x > spec.gill ? 1 + 0.07 * Math.max(0, 1 - (x - spec.gill) / 0.06) : 1;
    const w = along(spec.profile, x, 3) * proud;
    for (let j = 0; j <= RING; j++) {
      const a = j / RING * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const y = mid + h * Math.sign(c) * Math.abs(c) ** (2 / 2.2), z = w * Math.sign(s) * Math.abs(s) ** (2 / 2.2);
      pos.push(x, y, z); uv.push(...bodyUv(x, y));
    }
  }
  for (let i = 0; i < LOFT; i++) {
    for (let j = 0; j < RING; j++) {
      const a = i * (RING + 1) + j, b = a + RING + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  // nose and tail closed
  for (const [ring, x, flip] of [[0, x0, false], [LOFT, x1, true]]) {
    const centre = pos.length / 3, y = (along(spec.profile, x, 1) + along(spec.profile, x, 2)) / 2;
    pos.push(x, y, 0); uv.push(...bodyUv(x, y));
    for (let j = 0; j < RING; j++) {
      const a = ring * (RING + 1) + j;
      index.push(centre, flip ? a + 1 : a, flip ? a : a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** the outline as a smooth curve from the first root point to the last */
const outline = (fin) => new THREE.SplineCurve(fin.points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(64);

/** a fan from the root out to the outline; uv: across the rays, and root (0) to edge (1) in the fin's cell */
function finGeometry(fin, cell, side = 0) {
  const edge = outline(fin), first = edge[0], last = edge.at(-1), STEPS = 6;
  const pos = [], uv = [], index = [];
  const weights = [];
  edge.forEach((p, i) => {
    const s = i / (edge.length - 1), rx = first.x + (last.x - first.x) * s, ry = first.y + (last.y - first.y) * s;
    for (let k = 0; k <= STEPS; k++) {
      const t = k / STEPS;
      // a shallow ripple along the rays, so the fin is not a card
      pos.push(rx + (p.x - rx) * t, ry + (p.y - ry) * t, Math.sin(s * Math.PI * 9) * 0.0035 * t);
      // Fade toward both sewn ends of the outline as well as the root.
      weights.push(t * Math.min(1, 6 * s, 6 * (1 - s)), side);
      uv.push((cell + 0.02 + 0.96 * s) * FIN_CELL, 0.02 + 0.46 * t);
    }
  });
  for (let i = 0; i < edge.length - 1; i++) {
    for (let k = 0; k < STEPS; k++) {
      const a = i * (STEPS + 1) + k, b = a + STEPS + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFin', new THREE.Float32BufferAttribute(weights, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** a deterministic 0..1 scatter for the scales and the mottling */
const noise = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

function paintBody(c, spec) {
  const col = spec.colors, W = PAINT_W, H = PAINT_H / 2;
  const X = (x) => (x - BOX.x0) / (BOX.x1 - BOX.x0) * W, Y = (y) => (BOX.y1 - y) / (BOX.y1 - BOX.y0) * H;
  const sx = W / (BOX.x1 - BOX.x0), sy = H / (BOX.y1 - BOX.y0);
  const x0 = spec.profile[0][0], x1 = spec.profile.at(-1)[0], g = spec.gill;
  const top = (x) => along(spec.profile, x, 1), bot = (x) => along(spec.profile, x, 2);
  /** height at x, from -1 (belly edge) to 1 (back edge) */
  const at = (x, f) => (top(x) + bot(x)) / 2 + f * (top(x) - bot(x)) / 2;
  // back, flank and belly follow the body's own outline, column by column
  for (let px = 0; px < W; px += 4) {
    const x = Math.min(x1, Math.max(x0, BOX.x0 + px / W * (BOX.x1 - BOX.x0)));
    const fade = c.createLinearGradient(0, Y(top(x)), 0, Y(bot(x)));
    for (const [stop, color] of [[0, col.back], [0.18, col.back], [0.44, col.side], [0.66, col.side], [0.9, col.belly], [1, col.belly]]) fade.addColorStop(stop, color);
    c.fillStyle = fade; c.fillRect(px, 0, 5, H);
  }
  const blob = (x, y, rx, ry, color, alpha) => {
    c.save(); c.translate(X(x), Y(y)); c.scale(rx * sx, ry * sy);
    const grad = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, color); grad.addColorStop(0.55, color); grad.addColorStop(1, `${color}00`);
    c.globalAlpha = alpha; c.fillStyle = grad; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore();
  };
  const line = (pts, width, color) => {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.beginPath(); c.moveTo(X(pts[0][0]), Y(pts[0][1]));
    for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(X(pts[i][0]), Y(pts[i][1]), X((pts[i][0] + pts[i + 1][0]) / 2), Y((pts[i][1] + pts[i + 1][1]) / 2));
    c.lineTo(X(pts.at(-1)[0]), Y(pts.at(-1)[1])); c.stroke();
  };
  for (const [x, y, rx, ry, color, alpha] of spec.blobs ?? []) blob(x, y, rx, ry, col[color], alpha);
  // bars fall from the back and fade out before the belly, each a little uneven
  (spec.bars ?? []).forEach(([x, w], n) => {
    for (let i = 0; i < 9; i++) blob(x + (noise(n, i) - 0.5) * 0.016 - i * 0.002, at(x, 1 - i * 0.17), w * (0.55 - i * 0.022), 0.03, col.mark, (spec.barAlpha ?? 1) * (0.8 - i * 0.05));
  });
  // stripes run from the gill to the tail: [height -1..1, thickness, opacity, colour]
  for (const [f, thick, alpha, color] of spec.stripes ?? []) {
    c.globalAlpha = alpha;
    const pts = Array.from({ length: 8 }, (_, i) => { const x = g - i / 7 * (g - x0); return [x, at(x, f)]; });
    line(pts, thick * sy * 1.6, `${col[color]}66`); line(pts, thick * sy * 0.8, col[color]);
    c.globalAlpha = 1;
  }
  // scales: an arc each, offset row by row
  if (spec.scales !== 0) {
    const d = spec.scales ?? 0.016;
    c.lineWidth = 1.6;
    for (let row = 0, y = -0.19; y < 0.19; row++, y += d * 0.78) {
      for (let x = x0 + (row % 2) * d / 2; x < g; x += d) {
        c.strokeStyle = '#2a1c0650'; c.beginPath(); c.arc(X(x), Y(y), d * 0.53 * sx, Math.PI * 0.6, Math.PI * 1.4); c.stroke();
        c.strokeStyle = '#fff6c838'; c.beginPath(); c.arc(X(x) + 2.5, Y(y), d * 0.53 * sx, Math.PI * 0.65, Math.PI * 1.35); c.stroke();
      }
    }
  }
  // bony plates: rows of chevrons down the flank
  if (spec.plates) {
    for (let x = x0 + 0.02; x < g; x += 0.032) {
      const rows = [[x, at(x, 0.95)], [x - 0.022, at(x, 0.4)], [x, at(x, 0)], [x - 0.022, at(x, -0.5)], [x, at(x, -0.95)]];
      for (let i = 0; i < rows.length - 1; i++) { line([rows[i], rows[i + 1]], 3.5, '#0c0a04aa'); line([[rows[i][0] + 0.006, rows[i][1]], [rows[i + 1][0] + 0.006, rows[i + 1][1]]], 2, '#d8c88055'); }
    }
  }
  // freckles: [count, from x, to x, from height, to height, radius, opacity]
  (spec.spots ?? []).forEach(([n, a, b, lo, hi, r, alpha], k) => {
    for (let i = 0; i < n; i++) {
      const x = a + noise(i, k + 1) * (b - a), size = r * (0.6 + noise(i, k + 7) * 0.8);
      blob(x, at(x, lo + noise(i, k + 3) * (hi - lo)), size, size, col.mark, alpha);
    }
  });
  // single marks: [x, height, radius, ringed]
  for (const [x, f, r, ringed] of spec.marks ?? []) {
    if (ringed) blob(x, at(x, f), r * 1.5, r * 1.5, col.ring, 1);
    blob(x, at(x, f), r, r, col.mark, ringed ? 1 : 0.9);
  }
  // gill cover, mouth and teeth
  const cover = [[g + 0.045, at(g + 0.045, 0.8)], [g - 0.012, at(g, 0.2)], [g + 0.002, at(g, -0.45)], [g + 0.07, at(g + 0.07, -0.85)]];
  line(cover, 7, '#2a1c06a0');
  line(cover.map(([x, y]) => [x + 0.008, y]), 3, '#fff6c870');
  line(spec.mouth, 7, '#2a140a');
  line(spec.mouth.map(([x, y]) => [x, y - 0.009]), 3, '#ffd9b0aa');
  if (spec.teeth) {
    const [a, m, b] = spec.mouth;
    c.fillStyle = '#f8f4e4';
    for (let i = 0; i < 9; i++) {
      const t = i / 9, x = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * m[0] + t * t * b[0], y = (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * m[1] + t * t * b[1];
      c.beginPath(); c.moveTo(X(x), Y(y) - 1); c.lineTo(X(x) - 4, Y(y) + 9); c.lineTo(X(x) - 9, Y(y) - 1); c.fill();
    }
  }
}

function paintFin(c, spec, fin, cell) {
  const col = spec.colors, w = PAINT_W * FIN_CELL, h = PAINT_H / 2, x = cell * w;
  // row 0 of the cell (t = 0, the root) is at the bottom of the canvas
  const g = c.createLinearGradient(0, PAINT_H, 0, h);
  g.addColorStop(0, col.side); g.addColorStop(0.45, col[fin.color]); g.addColorStop(1, col[fin.color]);
  c.fillStyle = g; c.fillRect(x, h, w, h);
  c.strokeStyle = col.ray; c.lineWidth = 2.5;
  for (let i = 0; i <= 14; i++) { c.globalAlpha = 0.55; c.beginPath(); c.moveTo(x + i / 14 * w, PAINT_H); c.lineTo(x + i / 14 * w, h); c.stroke(); }
  // banded or freckled fins
  if (spec.finBands) for (let i = 0; i < 4; i++) { c.globalAlpha = 0.35; c.fillStyle = col.mark; c.fillRect(x, h + h * (0.1 + i * 0.22), w, h * 0.08); }
  if (spec.finSpots) for (let i = 0; i < 26; i++) { c.globalAlpha = 0.8; c.fillStyle = col.mark; c.beginPath(); c.ellipse(x + noise(i, cell) * w, h + noise(i, cell + 9) * h, 4, 9, 0, 0, Math.PI * 2); c.fill(); }
  c.globalAlpha = 0.5; c.fillStyle = col.ring; c.fillRect(x, h, w, h * 0.09); c.globalAlpha = 1;
}

/**
 * Everything that makes one species' fish.
 * @param {object} spec one entry of fishModels.json
 * @returns {{texture:THREE.CanvasTexture, parts:THREE.BufferGeometry[], extras:{geometry:THREE.BufferGeometry, color:string}[]}}
 *   parts carry uv into the texture; extras are the plain coloured things: eyes and whiskers
 */
export function buildFish(spec) {
  const canvas = document.createElement('canvas');
  canvas.width = PAINT_W; canvas.height = PAINT_H;
  const c = canvas.getContext('2d');
  paintBody(c, spec);
  const parts = [bodyGeometry(spec)];
  Object.values(spec.fins).forEach((fin, cell) => {
    paintFin(c, spec, fin, cell);
    if (!fin.pair) { parts.push(finGeometry(fin, cell)); return; }
    // a pair: hinged at the root, swung out from the flank
    const [rx, ry] = fin.points[0];
    const z = Math.max(skinZ(spec, rx - 0.02, ry), fin.pair * 0.4);
    for (const side of [1, -1]) {
      parts.push(finGeometry(fin, cell, side).translate(-rx, -ry, 0).rotateY(side * fin.splay).translate(rx, ry, side * z * 0.96));
    }
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const { x, y, radius, iris } = spec.eye, out = skinZ(spec, x, y);
  const extras = [];
  for (const side of [1, -1]) {
    const ball = (r, dx, dy, dz, color) => extras.push({ color, geometry: new THREE.SphereGeometry(r, 18, 12).scale(1, 1, 0.55).translate(x + dx, y + dy, side * (out - radius * 0.25 + dz)) });
    ball(radius, 0, 0, 0, iris);
    ball(radius * 0.58, 0.003, 0, radius * 0.3, '#0c0a08');
    ball(radius * 0.17, 0.010, 0.009, radius * 0.6, '#ffffff');
  }
  for (const { radius: r, points } of spec.barbels ?? []) {
    for (const side of [1, -1]) {
      const path = new THREE.CatmullRomCurve3(points.map(([px, py, pz]) => new THREE.Vector3(px, py, side * pz)));
      extras.push({ color: spec.colors.back, geometry: new THREE.TubeGeometry(path, 24, r, 6) });
    }
  }
  for (const g of [parts[0], ...extras.map(e => e.geometry)]) {
    g.setAttribute('aFin', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  return { texture, parts, extras };
}
