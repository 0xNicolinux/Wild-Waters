// Player preferences, kept in localStorage. A setting is a slider (min/max) or a choice (options).

export const SETTINGS = {
  quality: { options: ['auto', 'low', 'medium', 'high'], value: 'auto' },
  volume: { min: 0, max: 1, step: 0.05, value: 0.8 },
  ambientVolume: { min: 0, max: 1, step: 0.05, value: 0.8 },
  fxVolume: { min: 0, max: 1, step: 0.05, value: 0.8 },
  sensitivity: { min: 0.3, max: 2.5, step: 0.1, value: 1 },
  uiScale: { min: 0.8, max: 1.4, step: 0.1, value: 1 },
};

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
