import { it, expect, vi } from 'vitest';
import { makePost } from '../../../src/render/post.js';

it('skips both streak passes when the lens effect is disabled and restores them on demand', () => {
  const post = makePost(800, 450);
  const r = { render: vi.fn(), setRenderTarget: vi.fn() };
  const draw = amount => {
    post.uniforms.uStreak.value = amount;
    r.render.mockClear();
    post.render(r, { texture: {}, width: 800, height: 450 }, { smear: 0 });
    return r.render.mock.calls.length;
  };
  const normal = draw(0);
  expect(post.uniforms.tS.value).toBeNull();
  expect(draw(.12)).toBe(normal + 2);
  expect(post.uniforms.tS.value).toBeTruthy();
  expect(draw(0)).toBe(normal);
  post.dispose();
});
