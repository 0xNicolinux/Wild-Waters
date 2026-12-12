// Screenshot helper: node tools/shot.mjs "<query>" out.png [waitFrames] [width] [height]
import { chromium } from 'playwright';
const [, , query = '', out = 'shots/shot.png', wait = '60', w = '1600', h = '900'] = process.argv;
const browser = await chromium.launch({ args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`.slice(0, 600)); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(`http://localhost:5173/?${query}`);
await page.waitForFunction(() => window.__ww?.ready, null, { timeout: 60000 }).catch(() => logs.push('[timeout] not ready'));
const f0 = await page.evaluate(() => window.__ww?.frames ?? 0);
const t0 = Date.now();
await page.waitForFunction((n) => (window.__ww?.frames ?? 0) >= n, f0 + +wait, { timeout: 60000 }).catch(() => logs.push('[timeout] frames'));
const fps = ((await page.evaluate(() => window.__ww?.frames ?? 0)) - f0) / ((Date.now() - t0) / 1000);
await page.screenshot({ path: out });
const info = await page.evaluate(() => window.__ww?.info?.() ?? '');
console.log(`saved ${out} fps~${fps.toFixed(1)} ${info}`);
console.log(logs.slice(0, 15).join('\n'));
await browser.close();
