import { describe, it, expect } from 'vitest';
import { Inventory } from '../../../src/game/inventory.js';
import { Hands } from '../../../src/game/hands.js';
import ITEMS from '../../../src/data/inventory.json';

const at = { x: 0, z: 0, yaw: 0, moving: false, pressed: false, ground: { height: 1, soil: true } };
const setup = (trees = [], rand = () => 0) => { const inv = new Inventory(ITEMS); return { inv, hands: new Hands(ITEMS, { inv, trees, rand }) }; };
const search = (hands) => {
  hands.update(1 / 60, { ...at, pressed: true });
  let event = null;
  for (let t = 0; t < ITEMS.forage.seconds + 0.2 && !event; t += 1 / 60) event = hands.update(1 / 60, at).event;
  return event;
};

describe('bare hands', () => {
  it('finds worms by a tree and crickets in the grass, once per patch', () => {
    const a = setup([[1, 0]]);
    expect(search(a.hands)).toMatchObject({ type: 'found', id: 'minhoca' });
    expect(a.hands.update(1 / 60, at).action).toBeNull();
    const b = setup();
    expect(search(b.hands)).toMatchObject({ type: 'found', id: 'grilo' });
    expect(b.inv.count('grilo')).toBe(1);
  });
  it('stops searching when the fisher walks off', () => {
    const { hands, inv } = setup();
    hands.update(1 / 60, { ...at, pressed: true });
    hands.update(1 / 60, { ...at, moving: true });
    for (let t = 0; t < 3; t += 1 / 60) hands.update(1 / 60, at);
    expect(inv.count('grilo')).toBe(0);
  });
  it('sets the bucket down and picks it up again', () => {
    const { hands, inv } = setup();
    inv.select(2);
    expect(hands.update(1 / 60, at).action).toBe('openBucket');
    expect(inv.drop(0, 0.8)).toBe(true);
    inv.select(0);
    expect(hands.update(1 / 60, { ...at, pressed: true }).event).toEqual({ type: 'picked' });
    expect(inv.carriesBucket).toBe(true);
  });
});
