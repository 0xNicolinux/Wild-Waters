import { describe, it, expect, vi } from 'vitest';
import { toggleFullscreen } from '../../../src/ui/menu.js';

// a stand-in document: just the parts of the Fullscreen API the menu touches
const fakeDoc = ({ full = null, request, exit } = {}) => ({ fullscreenElement: full, documentElement: { requestFullscreen: request }, exitFullscreen: exit });

describe('the full screen button', () => {
  it('asks for full screen when the page is windowed', async () => {
    const request = vi.fn(() => Promise.resolve());
    await toggleFullscreen(fakeDoc({ request }));
    expect(request).toHaveBeenCalledOnce();
  });

  it('leaves full screen when the page is already in it', async () => {
    const exit = vi.fn(() => Promise.resolve());
    await toggleFullscreen(fakeDoc({ full: {}, exit }));
    expect(exit).toHaveBeenCalledOnce();
  });

  it('does nothing without throwing where the browser has no full screen (iPhone Safari)', async () => {
    await expect(toggleFullscreen(fakeDoc())).resolves.toBeUndefined();
  });

  it('does nothing without throwing when the browser refuses', async () => {
    await expect(toggleFullscreen(fakeDoc({ request: () => Promise.reject(new TypeError('denied')) }))).resolves.toBeUndefined();
  });
});
