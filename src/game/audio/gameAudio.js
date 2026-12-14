// The game's sound: recorded takes (public/assets/sfx, built by tools/sfx.py) played once or looped as beds,
// with separate volumes for the surroundings and for effects. Browsers allow audio only after a gesture, so
// nothing loads until the first click or key. Values: src/data/audio.json.

export class GameAudio {
  /** @param {object} cfg src/data/audio.json @param {EventTarget} target where the unlocking gesture is heard */
  constructor(cfg, target = window) {
    this.cfg = cfg; this.ctx = null; this.volume = 0.8; this.levels = { ambient: 0.8, fx: 0.8 };
    this.takes = {}; this.loops = {}; this._last = {};
    const unlock = () => { this._start(); target.removeEventListener('pointerdown', unlock); target.removeEventListener('keydown', unlock); };
    target.addEventListener('pointerdown', unlock);
    target.addEventListener('keydown', unlock);
  }

  async _start() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (this.ctx || !C) return;
    const ctx = this.ctx = new C();
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.master = gain(this.volume, ctx.destination);
    this.ambient = gain(this.levels.ambient, this.master);
    this.fx = gain(this.levels.fx, this.master);
    try {
      const files = await (await fetch('/assets/sfx/takes.json')).json();
      await Promise.all(Object.entries(files).map(async ([id, names]) => {
        this.takes[id] = await Promise.all(names.map(async (n) => ctx.decodeAudioData(await (await fetch(`/assets/sfx/${n}`)).arrayBuffer())));
      }));
    } catch (e) {
      console.warn('sound files missing: run tools/sfx.py', e);
    }
  }

  /** @param {number} v master volume 0..1 */
  setVolume(v) {
    this.volume = v;
    if (this.ctx) this.master.gain.value = v;
  }

  /** @param {'ambient'|'fx'} bus @param {number} v 0..1 */
  setBus(bus, v) {
    this.levels[bus] = v;
    if (this.ctx) this[bus].gain.value = v;
  }

  /** a random take of a voice, not the one just heard */
  _take(voice) {
    const all = this.cfg.voices[voice].files.flatMap((id) => this.takes[id] ?? []);
    if (!all.length) return null;
    let i = Math.floor(Math.random() * all.length);
    if (i === this._last[voice]) i = (i + 1) % all.length;
    this._last[voice] = i;
    return all[i];
  }

  /**
   * @param {string} voice a key of audio.json voices
   * @param {{gain?:number, pan?:number, ambient?:boolean, delay?:number}} [opt] gain scales the voice's own
   */
  play(voice, { gain = 1, pan = 0, ambient = false, delay = 0 } = {}) {
    const v = this.cfg.voices[voice];
    if (!v || this.ctx?.state !== 'running' || !(gain > 0.01)) return;
    const buffer = this._take(voice);
    if (!buffer) return;
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    // animals vary more than tools, so one take does not sound like a recording played again
    src.playbackRate.value = (v.rate ?? 1) * (ambient ? 0.82 + Math.random() * 0.36 : 0.94 + Math.random() * 0.12);
    const g = this.ctx.createGain(); g.gain.value = v.gain * gain;
    const p = this.ctx.createStereoPanner(); p.pan.value = pan;
    src.connect(g).connect(p).connect(ambient ? this.ambient : this.fx);
    src.start(this.ctx.currentTime + delay);
  }

  /**
   * A constant bed, started the first time it is wanted.
   * @param {string} voice @param {number} level 0..1 of the voice's own gain
   * @param {{rate?:number, fx?:boolean}} [opt] rate: playback speed (engines rise with it)
   */
  loop(voice, level, { rate = 1, fx = false } = {}) {
    if (!this.ctx) return;
    let l = this.loops[voice];
    if (!l) {
      if (level <= 0.01) return;
      const buffer = this._take(voice);
      if (!buffer) return;
      const g = this.ctx.createGain(); g.gain.value = 0; g.connect(fx ? this.fx : this.ambient);
      // a short take runs as two copies, apart and a little out of step, so it is not heard coming round;
      // a long one (engines) runs alone, or the two would beat against each other
      const skews = this.cfg.voices[voice].seconds ? [1] : [1, 0.917];
      const parts = skews.map((skew, i) => {
        const src = this.ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
        const half = this.ctx.createGain(); half.gain.value = skews.length > 1 ? 0.6 : 1;
        src.connect(half).connect(g);
        src.start(0, (Math.random() * 0.4 + i * 0.5) * buffer.duration);
        return { src, skew };
      });
      l = this.loops[voice] = { parts, g };
    }
    l.g.gain.setTargetAtTime(this.cfg.voices[voice].gain * level, this.ctx.currentTime, 0.25);
    for (const { src, skew } of l.parts) src.playbackRate.setTargetAtTime(rate * skew, this.ctx.currentTime, 0.15);
  }

  /** @param {number} rain 0..1 */
  setRain(rain) { this.loop('rain', Math.min(1, rain)); }

  /** thunder `delay` seconds from a strike `dist` metres away */
  thunder(delay, dist) {
    this.play('thunder', { gain: 0.25 + 0.75 * Math.max(0, 1 - dist / 5000) ** 2, ambient: true, delay });
  }
}
