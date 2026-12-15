// Screenshot helper: node tools/shot.mjs "<query>" out.png [waitFrames] [width] [height]
import { chromium } from 'playwright';
const [, , query = '', out = 'shots/shot.png', wait = '60', w = '1600', h = '900'] = process.argv;
const backend = process.env.WW_SOFTWARE ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=vulkan'];
const browser = await chromium.launch({ args: [...backend, '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`.slice(0, 600)); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(`${process.env.WW_ORIGIN ?? 'http://localhost:5173'}/?${query}`);
await page.waitForFunction(() => window.__ww?.ready, null, { timeout: 60000 }).catch(() => logs.push('[timeout] not ready'));
const sample = await page.evaluate(async count => {
  if (!window.__ww) return 'unavailable';
  const { P } = window.__ww;
  let last = P.renderedFrames;
  const start = performance.now(), intervals = [];
  let previous = start;
  for (let i = 0; i < count; i++) {
    await new Promise(resolve => requestAnimationFrame(resolve));
    const now = performance.now();
    if (P.renderedFrames !== last) {
      intervals.push(now - previous);
      last = P.renderedFrames;
      previous = now;
    }
    if (now - start > 60000) break;
  }
  if (!intervals.length) return 'no frames rendered';
  intervals.sort((a, b) => a - b);
  const p95 = intervals[Math.ceil(intervals.length * 0.95) - 1];
  return `frames=${intervals.length} fps~${(1000 * intervals.length / (performance.now() - start)).toFixed(1)} p95=${p95.toFixed(1)}ms ${P.size.W}x${P.size.H}`;
}, +wait);
// On a software renderer several submitted frames can still be waiting for rasterization.
if (process.env.WW_SOFTWARE) await page.evaluate(() => {
  window.requestAnimationFrame = () => 0;
});
await page.screenshot({ path: out, timeout: 150000 });
const info = await page.evaluate(() => window.__ww?.info?.() ?? '');
console.log(`saved ${out} ${sample} ${info}`);
console.log(logs.slice(0, 15).join('\n'));
await browser.close();
