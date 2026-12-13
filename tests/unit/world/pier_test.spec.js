import { describe, it, expect } from 'vitest';
import { deckAt, walkable } from '../../../src/game/pier.js';

const PIER = { x0: 0, x1: 20, z: 0, width: 3, y: 0.75 };

describe('village pier', () => {
  it('has a deck only inside its rectangle', () => {
    expect(deckAt(PIER, 10, 1)).toBe(0.75);
    expect(deckAt(PIER, 10, 2)).toBeNull();
    expect(deckAt(PIER, 21, 0)).toBeNull();
  });
  it('lifts the walker over deep water and never below the land', () => {
    const t = walkable({ heightAt: (x) => (x < 5 ? 2 : -4) }, PIER);
    expect(t.heightAt(10, 0)).toBe(0.75);
    expect(t.heightAt(2, 0)).toBe(2);
    expect(t.heightAt(10, 5)).toBe(-4);
  });
});
