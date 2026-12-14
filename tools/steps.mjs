// Scripted play-mode screenshots: node tools/steps.mjs <outPrefix> <query> "<steps>" [width] [height]
// Steps, comma separated:  f:N wait N frames · d:Key / u:Key hold / let go a key (KeyW, ShiftLeft, Digit2…)
// · p:Key press a key · md / mu mouse button down / up · s:name screenshot <outPrefix>-<name>.png
// · lk mark the pointer as locked (headless browsers refuse pointer lock; the rod and camp need it)
// · e:js evaluate an expression in the page (write commas as %2C) · rl reload the page and wait until ready. Page errors are printed at the end.
import { chromium } from 'playwright';
const [, , out = 'shots/steps', query = 'nomenu&hour=10&weather=clear', steps = 'f:90,s:idle', w = '1280', h = '800'] = process.argv;
const browser = await chromium.launch({ args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[error] ${m.text()}`.slice(0, 400)); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(`http://localhost:5173/?${query}`);
await page.waitForFunction(() => window.__ww?.ready, null, { timeout: 90000 }).catch(() => logs.push('[timeout] not ready'));
await page.mouse.move(+w / 2, +h / 2);
const frames = async (n) => {
  const f0 = await page.evaluate(() => window.__ww?.frames ?? 0);
  await page.waitForFunction((k) => (window.__ww?.frames ?? 0) >= k, f0 + n, { timeout: 60000 }).catch(() => logs.push('[timeout] frames'));
};
for (const step of steps.split(',')) {
  const [op, ...rest] = step.split(':');
  const arg = rest.join(':');
  if (op === 'f') await frames(+arg);
  else if (op === 'd') await page.keyboard.down(arg);
  else if (op === 'u') await page.keyboard.up(arg);
  else if (op === 'p') await page.keyboard.press(arg);
  else if (op === 'lk') await page.evaluate(() => { if (window.__input) window.__input.locked = true; });
  else if (op === 'md') await page.mouse.down();
  else if (op === 'mu') await page.mouse.up();
  else if (op === 's') await page.screenshot({ path: `${out}-${arg}.png` });
  else if (op === 'e') { const js = decodeURIComponent(arg); console.log(js.slice(0, 80), '=>', JSON.stringify(await page.evaluate(js))); }
  else if (op === 'rl') {
    await page.reload();
    await page.waitForFunction(() => window.__ww?.ready, null, { timeout: 90000 }).catch(() => logs.push('[timeout] not ready after reload'));
  }
}
console.log(logs.slice(0, 15).join('\n') || 'no errors');
await browser.close();
