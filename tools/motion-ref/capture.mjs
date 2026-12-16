// Reference sheets of the fishers' motion in the studio (estudio.html), stepped at a fixed 1/60 s.
// node tools/motion-ref/capture.mjs <outDir> [label]
// With the dev server on WW_ORIGIN (default http://127.0.0.1:5187). For each body and motion it writes one
// contact sheet: rows are views (perfil, frente, três quartos), columns are moments of the motion.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [, , outDir = 'production/qa/evidence/motion-ref', label = 'antes'] = process.argv;
const origin = process.env.WW_ORIGIN ?? 'http://127.0.0.1:5187';
mkdirSync(outDir, { recursive: true });

// frames between columns and number of columns; the cast covers its whole 8 s loop
const MOTIONS = {
  idle: { every: 30, count: 8, warm: 60 },
  walk: { every: 7, count: 8, warm: 120 },
  run: { every: 5, count: 8, warm: 120 },
  cast: { every: 30, count: 16, warm: 0 },
};
const VIEWS = [['side', 'perfil'], ['front', 'frente'], ['three', 'três quartos']];
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const BODIES = [['m', 'Pescador'], ['f', 'Pescadora']];

const backend = process.env.WW_GPU ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: backend });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 420, height: 560 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  const sheet = await browser.newPage({ viewport: { width: 1610, height: 400 } });
  for (const [body, bodyName] of BODIES) for (const [motion, m] of Object.entries(MOTIONS)) {
    await page.goto(`${origin}/estudio.html#${body}/${motion}`);
    await page.reload();                       // fresh animator: the studio caches bodies across hash changes
    await page.waitForFunction(() => window.__studio?.ready(), null, { timeout: 120000 });
    await page.evaluate(() => { __studio.pause(); document.querySelector('header').style.display = document.querySelector('footer').style.display = 'none'; });
    await page.evaluate(n => __studio.step(n), m.warm);
    const rows = VIEWS.map(() => []);
    for (let c = 0; c < m.count; c++) {
      for (const [r, [view]] of VIEWS.entries()) rows[r].push(await page.evaluate(v => { __studio.view(v); return __studio.snap(); }, view));
      await page.evaluate(n => __studio.step(n), m.every);
    }
    const title = `${bodyName} · ${motion} · ${label} · passo ${m.every}/60 s entre quadros`;
    await sheet.setContent(`<body style="margin:0;background:#20323a;color:#eee;font:14px sans-serif">
      <div style="padding:6px 10px">${title}</div>
      ${rows.flatMap((row, r) => chunk(row, 8).map((part, k) => `<div style="display:flex;align-items:center"><div style="width:70px;padding-left:8px">${k ? '' : VIEWS[r][1]}</div>
        ${part.map((src, c) => `<div style="position:relative"><img src="${src}" style="width:190px;display:block">
          <span style="position:absolute;left:3px;top:2px;font-size:12px">${((m.warm + (k * 8 + c) * m.every) / 60).toFixed(2)}s</span></div>`).join('')}</div>`)).join('')}
      </body>`);
    await sheet.waitForFunction(() => [...document.images].every(i => i.complete));
    const file = `${outDir}/${label}-${body}-${motion}.jpg`;
    await sheet.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 88 });
    console.log('saved', file);
  }
} finally { await browser.close(); }
console.log(errors.length ? errors.slice(0, 10).join('\n') : 'no page errors');
