// The lake's waves (sum of Gerstner waves), shared by the water shader and gameplay: whatever floats
// (bobber, boat) asks heightAt() and sits exactly on the drawn surface. Pure math, no three.js.
const G_ = 9.81;

/**
 * Each wave as [dirX, dirZ, k, amplitude, omega, steepness q].
 * @param {object} cfg src/data/water.json
 * @returns {number[][]}
 */
export function waveSet(cfg) {
  return cfg.waves.map(([deg, len, amp, steep]) => {
    const a = (deg * Math.PI) / 180, k = (Math.PI * 2) / len;
    return [Math.cos(a), Math.sin(a), k, amp, Math.sqrt(G_ * k), steep];
  });
}

/** amplitude multiplier for a wind strength (1 = calm day): a lake lies almost flat until the wind picks up */
export const windScale = (cfg, wind) => (cfg.calm ?? 1) + Math.max(0, wind - 1) * cfg.windGain;

/** Where the surface point that started at (x,z) is now: {x, y, z}. */
export function displace(set, x, z, t, scale = 1) {
  let dx = 0, dy = 0, dz = 0;
  for (const [cx, cz, k, amp, w, q] of set) {
    const a = amp * scale, ph = k * (cx * x + cz * z) - w * t;
    const c = Math.cos(ph);
    dx += q * a * cx * c;
    dz += q * a * cz * c;
    dy += a * Math.sin(ph);
  }
  return { x: x + dx, y: dy, z: z + dz };
}

/**
 * Water height above the still level at world (x,z): the horizontal drift is undone by iteration.
 * @param {number[][]} set from waveSet()
 */
export function heightAt(set, x, z, t, scale = 1, iterations = 4) {
  let px = x, pz = z;
  for (let i = 0; i < iterations; i++) {
    const p = displace(set, px, pz, t, scale);
    px += x - p.x;
    pz += z - p.z;
  }
  return displace(set, px, pz, t, scale).y;
}
