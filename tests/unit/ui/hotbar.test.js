import { expect, it, vi } from 'vitest';
import { makeHotbar } from '../../../src/ui/hotbar.js';

it('redraws slots only when selection, item or bait count changes', () => {
  const nodes = {};
  const root = { appendChild(node) { nodes[node.className] = node; } };
  vi.stubGlobal('document', { createElement: () => ({ ...root, addEventListener(){}, setAttribute(){} }) });
  try {
    const inv = { selected:0, slots:[{type:'hands'}, {type:'bait', id:'grilo', n:3}], get held(){return this.slots[this.selected];} };
    const bar = makeHotbar(root, root, { inv, species:[], baits:[{id:'grilo',name:'Grilo'}] });
    const draw = vi.fn();
    Object.defineProperty(nodes['hotbar-slots'], 'innerHTML', { set:draw });
    const frame = () => bar.update(.016, {action:null, searching:null});
    frame();
    frame();
    expect(draw).toHaveBeenCalledTimes(1);
    inv.selected = 1;
    frame();
    expect(nodes['hotbar-name'].textContent).toBe('Grilo ×3');
    inv.held.n--;
    frame();
    expect(nodes['hotbar-name'].textContent).toBe('Grilo ×2');
    inv.slots[1] = null;
    frame();
    expect(nodes['hotbar-name'].textContent).toBe('');
    expect(draw).toHaveBeenCalledTimes(4);
  } finally { vi.unstubAllGlobals(); }
});
