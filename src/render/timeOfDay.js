import { G } from './common.js';
import { smooth } from './lib.js';
import { AIRU } from './air.js';
import { SKYU } from './sky.js';

/**
 * Hour of day -> the light uniforms the reference shaders read.
 * The reference film holds one golden-hour sun: uSunCol (3.7,2.62,1.68), uSkyCol (.20,.31,.58), uGndCol (.17,.12,.085)
 * and skySoft's horizon/zenith constants. Those are the e=.40 key below; the other keys extend it through a day.
 * Values are linear, in the reference's units (albedo * colour, no PI).
 */
const KEYS = [
  { e: -0.30, sun: [0.16, 0.21, 0.36], sky: [0.010, 0.016, 0.040], gnd: [0.008, 0.008, 0.012], cool: [0.016, 0.024, 0.055], warm: [0.020, 0.024, 0.050], zen: [0.002, 0.004, 0.012], night: 1, expo: 1.9, mist: 0.25 },
  { e: -0.06, sun: [0.55, 0.30, 0.22], sky: [0.10, 0.11, 0.25], gnd: [0.09, 0.065, 0.06], cool: [0.16, 0.16, 0.34], warm: [1.10, 0.42, 0.18], zen: [0.012, 0.018, 0.065], night: 0.6, expo: 1.4, mist: 0.8 },
  { e: 0.06, sun: [2.9, 1.55, 0.72], sky: [0.25, 0.29, 0.50], gnd: [0.23, 0.16, 0.12], cool: [0.26, 0.33, 0.58], warm: [1.25, 0.60, 0.26], zen: [0.024, 0.044, 0.14], night: 0, expo: 1.08, mist: 1.0 },
  { e: 0.40, sun: [3.7, 2.62, 1.68], sky: [0.20, 0.31, 0.58], gnd: [0.17, 0.12, 0.085], cool: [0.30, 0.42, 0.66], warm: [1.15, 0.66, 0.32], zen: [0.030, 0.055, 0.16], night: 0, expo: 1.0, mist: 0.25 },
  { e: 0.85, sun: [4.0, 3.2, 2.35], sky: [0.22, 0.34, 0.62], gnd: [0.17, 0.13, 0.095], cool: [0.33, 0.46, 0.72], warm: [0.95, 0.72, 0.48], zen: [0.034, 0.064, 0.18], night: 0, expo: 0.95, mist: 0.1 },
];
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (out, a, b, t) => out.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));

/** J2000 equatorial -> world (x east, y up, z south->north is -z) for an observer at 23.5 S, at `hour`. */
function celestial(m, hour) {
  const lst = (266 * Math.PI) / 180 + (hour / 24) * Math.PI * 2;     // the galactic core is high at midnight
  const lat = (-23.5 * Math.PI) / 180;
  const c = Math.cos(lst), s = Math.sin(lst), cl = Math.cos(lat), sl = Math.sin(lat);
  m.set(-s, c, 0,
    cl * c, cl * s, sl,
    sl * c, sl * s, -cl);
}

/** Owns the hour; writes G.uSun/uSunCol/uSkyCol/uGndCol/skySoft colours, the moon and the mist. */
export class TimeOfDay {
  constructor(hour = 16.5) {
    this.hour = hour;
    this.day = 0;               // whole days passed (the moon's phase follows it)
    this.dayLengthSec = 24 * 60;
    this.paused = false;
    this.overcast = 0;          // set by weather, 0..1
    this.expo = 1;
    this.sunDir = { x: 0, y: 1, z: 0 };
  }

  /**
   * Sun direction: rises in the east (+x), crosses the north (-z), sets in the west. The lake is ringed by
   * mountains 10-20 degrees high, so the sun climbs quickly after 6h and stays low enough at noon to be seen.
   */
  sun(h) {
    const a = ((h - 6) / 24) * Math.PI * 2;
    const s = Math.sin(a), lift = (s * 3) / (1 + 2 * Math.abs(s));
    const x = Math.cos(a), y = lift * 0.58, z = -0.42 - 0.18 * s;
    const l = Math.hypot(x, y, z);
    return { x: x / l, y: y / l, z: z / l };
  }

  /** jump forward to the next time the clock reads `hour` (sleeping) */
  sleepTo(hour) {
    if (hour <= this.hour) this.day++;
    this.hour = hour;
  }

  update(dt) {
    if (!this.paused) {
      this.hour += (dt / this.dayLengthSec) * 24;
      if (this.hour >= 24) { this.hour -= 24; this.day++; }
    }
    const s = this.sun(this.hour);
    this.sunDir = s;
    G.uSunDir.value.set(s.x, s.y, s.z);
    celestial(SKYU.uCelestial.value, this.hour);
    // the moon runs the sun's road twelve hours behind: up at 18h in the east, down at 6h in the west
    const moon = this.sun((this.hour + 12) % 24);
    SKYU.uMoon.value.set(moon.x, moon.y, moon.z);
    let i = 0; while (i < KEYS.length - 2 && s.y > KEYS[i + 1].e) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = Math.min(1, Math.max(0, (s.y - A.e) / (B.e - A.e)));
    const night = lerp(A.night, B.night, t);
    // the light that casts: the sun by day, the moon once the sun is well down
    if (s.y > -0.04) G.uSun.value.set(s.x, s.y, s.z);
    // moonlight is never allowed to come in flat, or the whole valley would sit in mountain shadow
    else G.uSun.value.set(moon.x, Math.max(0.35, moon.y), moon.z).normalize();
    const oc = this.overcast, dim = 1 - 0.92 * oc;
    G.uOvercast.value = oc;
    if (s.y > -0.04) lerp3(G.uSunCol.value, A.sun, B.sun, t).multiplyScalar(dim * Math.min(1, (s.y + 0.04) * 12));
    else lerp3(G.uSunCol.value, KEYS[0].sun, KEYS[0].sun, 0).multiplyScalar(dim * Math.min(1, (-0.04 - s.y) * 10));
    lerp3(G.uSkyCol.value, A.sky, B.sky, t).multiplyScalar(1 - 0.25 * oc);
    lerp3(G.uGndCol.value, A.gnd, B.gnd, t);
    lerp3(G.uHorCool.value, A.cool, B.cool, t);
    lerp3(G.uHorWarm.value, A.warm, B.warm, t);
    lerp3(G.uZenith.value, A.zen, B.zen, t);
    // The lake steams in still air after first light. Fade it out as the sun climbs
    // and suppress it in rain, which already contributes its own haze.
    const morning = s.x > 0;
    AIRU.uLakeMist.value = morning
      ? smooth(-0.035, 0.04, s.y) * (1 - smooth(0.17, 0.47, s.y)) * (1 - G.uRain.value)
      : 0;

    // Amber sunlight against blue shadows at dawn, copper and violet in the evening.
    // Use solar elevation so the grade fades smoothly into the normal daylight keys.
    const glow = smooth(-0.05, 0.04, s.y) * (1 - smooth(0.18, 0.45, s.y)) * (1 - oc);
    SKYU.uAfterglow.value.set(0.10, morning ? 0.055 : 0.025, morning ? 0.019 : 0.038).multiplyScalar(glow);
    if (glow > 0) {
      const direct = G.uSunCol.value, ambient = G.uSkyCol.value;
      direct.x *= 1 + 0.05 * glow;
      direct.y *= 1 - (morning ? 0.02 : 0.11) * glow;
      direct.z *= 1 - (morning ? 0.09 : 0.16) * glow;
      ambient.x *= 1 + (morning ? -0.04 : 0.12) * glow;
      ambient.z *= 1 + 0.08 * glow;
    }
    // overcast: the sky goes to one grey, the sun's share moves into the sky light
    if (oc > 0) {
      const g = 0.32 * (1 - night * 0.9) * (1 - 0.5 * G.uRain.value);   // rain clouds are darker
      for (const k of ['uHorCool', 'uHorWarm']) G[k].value.lerp({ x: g, y: g * 1.04, z: g * 1.12 }, oc * 0.85);
      G.uZenith.value.lerp({ x: g * 0.55, y: g * 0.6, z: g * 0.68 }, oc * 0.85);
      G.uSkyCol.value.addScalar(0.06 * oc * (1 - night) * (1 - 0.6 * G.uRain.value));
    }
    G.uNight.value = night;
    SKYU.uMoonLit.value = 0.5 - 0.5 * Math.cos(SKYU.uMoonPhase.value);
    AIRU.uMist.value = lerp(A.mist, B.mist, t) + 0.5 * oc;
    this.expo = lerp(A.expo, B.expo, t);
    this.isNight = night > 0.5;
  }

  label() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
