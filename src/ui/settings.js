// Player preferences, kept in localStorage. A setting is a slider (min/max) or a choice (options); `tab` is where
// the menu shows it, `unit` how a slider is written (percent when absent).

export const SETTINGS = {
  character: { tab: 'character', options: ['m', 'f'], value: 'm' },
  quality: { tab: 'graphics', options: ['auto', 'low', 'medium', 'high'], value: 'auto' },
  fov: { tab: 'graphics', min: 45, max: 75, step: 5, value: 55, unit: '°' },
  uiScale: { tab: 'graphics', min: 0.8, max: 1.4, step: 0.1, value: 1 },
  hud: { tab: 'graphics', options: ['on', 'off'], value: 'on' },
  shake: { tab: 'graphics', options: ['on', 'off'], value: 'on' },
  volume: { tab: 'audio', min: 0, max: 1, step: 0.05, value: 0.8 },
  ambientVolume: { tab: 'audio', min: 0, max: 1, step: 0.05, value: 0.8 },
  fxVolume: { tab: 'audio', min: 0, max: 1, step: 0.05, value: 0.8 },
  sensitivity: { tab: 'controls', min: 0.3, max: 2.5, step: 0.1, value: 1 },
  invertY: { tab: 'controls', options: ['off', 'on'], value: 'off' },
};

export const TABS = ['character', 'graphics', 'audio', 'controls'];

const KEY = 'wildwaters.settings';

/** saved values over the defaults; numbers are clamped, unknown choices dropped */
export function loadSettings(storage) {
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(KEY)) ?? {}; } catch { /* corrupt save: defaults */ }
  return Object.fromEntries(Object.entries(SETTINGS).map(([k, d]) => {
    if (d.options) return [k, d.options.includes(saved[k]) ? saved[k] : d.value];
    const v = Number(saved[k] ?? d.value);
    return [k, Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : d.value];
  }));
}

/** @param {object} values as returned by loadSettings */
export const saveSettings = (storage, values) => storage?.setItem(KEY, JSON.stringify(values));
