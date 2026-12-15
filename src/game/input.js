// Keyboard and mouse state. Mouse look uses pointer lock (click the canvas to capture, Esc to release).

/** Collects input; read `keys`, consume mouse deltas with `takeLook()` and wheel with `takeWheel()`. */
export class Input {
  /** @param {HTMLElement} el element that captures the pointer */
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.locked = false;
    this._dx = 0; this._dy = 0; this._wheel = 0;
    this._edges = [];
    this.held = false; this._pressed = false; this._released = false;
    addEventListener('keydown', (e) => { this.keys.add(e.code); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    el.addEventListener('click', () => { if (!this.locked) el.requestPointerLock?.(); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; });
    addEventListener('mousemove', (e) => { if (this.locked) { this._dx += e.movementX; this._dy += e.movementY; } });
    const primary = (e) => {
      const held = e.type === 'mousedown';
      if (e.button !== 0 || held === this.held || (held && !this.locked)) return;
      this._edges.push({ time: e.timeStamp, held });
      this.held = held;
      if (held) this._pressed = true;
      else this._released = true;
    };
    addEventListener('mousedown', primary);
    addEventListener('mouseup', primary);
    addEventListener('blur', () => this.reset());
    addEventListener('wheel', (e) => { this._wheel += Math.sign(e.deltaY); }, { passive: true });
  }

  /** @param {...string} codes KeyboardEvent.code values */
  down(...codes) { return codes.some((c) => this.keys.has(c)); }

  /** forget pending mouse input (used while a menu is up) */
  reset() { this._edges.length = 0; this.keys.clear(); this.held = this._pressed = this._released = false; this._dx = this._dy = this._wheel = 0; }

  /** primary button: edges since the last call, and whether it is down */
  takeButton(now = performance.now()) {
    const b = { pressed: this._pressed, held: this.held, released: this._released };
    if (this._edges.length) {
      b.edges = this._edges.map(e => ({ age: (now - e.time) / 1000, held: e.held }));
      this._edges.length = 0;
    }
    this._pressed = this._released = false;
    return b;
  }

  /** mouse movement since the last call, pixels */
  takeLook() { const d = [this._dx, this._dy]; this._dx = this._dy = 0; return d; }

  /** wheel notches since the last call (+ = toward the user) */
  takeWheel() { const w = this._wheel; this._wheel = 0; return w; }
}
