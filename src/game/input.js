// Keyboard and mouse state. Mouse look uses pointer lock (click the canvas to capture, Esc to release).

/** Collects input; read `keys`, consume mouse deltas with `takeLook()` and wheel with `takeWheel()`. */
export class Input {
  /** @param {HTMLElement} el element that captures the pointer */
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.locked = false;
    this._dx = 0; this._dy = 0; this._wheel = 0;
    addEventListener('keydown', (e) => { this.keys.add(e.code); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => this.keys.clear());
    el.addEventListener('click', () => { if (!this.locked) el.requestPointerLock?.(); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; });
    addEventListener('mousemove', (e) => { if (this.locked) { this._dx += e.movementX; this._dy += e.movementY; } });
    addEventListener('wheel', (e) => { this._wheel += Math.sign(e.deltaY); }, { passive: true });
  }

  /** @param {...string} codes KeyboardEvent.code values */
  down(...codes) { return codes.some((c) => this.keys.has(c)); }

  /** mouse movement since the last call, pixels */
  takeLook() { const d = [this._dx, this._dy]; this._dx = this._dy = 0; return d; }

  /** wheel notches since the last call (+ = toward the user) */
  takeWheel() { const w = this._wheel; this._wheel = 0; return w; }
}
