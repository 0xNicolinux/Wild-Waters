// Play-mode screenshots of the fisher in motion: node tools/playshots.mjs <outPrefix> [query] [width] [height]
// Starts the game without the title menu, then: standing, walking (W held), running (Shift+W),
// a cast (fishing button held and let go). Each shot is <outPrefix>-<step>.png; page errors are printed.
import { chromium } from 'playwright';
const [, , out = 'shots/play', query = 'nomenu&hour=10&weather=clear', w = '1280', h = '800'] = process.argv;
const browser = await chromium.launch({ args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[error] ${m.text()}`.slice(0, 400)); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(`${process.env.WW_ORIGIN ?? 'http://127.0.0.1:5187'}/?${query}`);
await page.waitForFunction(() => window.__ww?.ready, null, { timeout: 90000 }).catch(() => logs.push('[timeout] not ready'));
const frames = async (n) => {
  const f0 = await page.evaluate(() => window.__ww?.frames ?? 0);
  await page.waitForFunction((k) => (window.__ww?.frames ?? 0) >= k, f0 + n, { timeout: 60000 }).catch(() => logs.push('[timeout] frames'));
};
await frames(90);
await page.screenshot({ path: `${out}-idle.png` });
await page.keyboard.down('KeyW'); await frames(50);
await page.screenshot({ path: `${out}-walk.png` });
await page.keyboard.down('ShiftLeft'); await frames(50);
await page.screenshot({ path: `${out}-run.png` });
await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW'); await frames(60);
await page.screenshot({ path: `${out}-stop.png` });
console.log(logs.slice(0, 15).join('\n') || 'no errors');
await browser.close();
