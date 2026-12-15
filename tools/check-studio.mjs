// Smoke test with npm run dev running. Set WW_ORIGIN to override the port.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage({viewport: {width: 780, height: 560}});
  const errors = [];
  p.on('pageerror', e => { console.error(e); errors.push(e); });
  p.on('console', msg => { if (msg.type() === 'error') { errors.push(msg.text()); console.error(msg.text().slice(0,900)); } });
  await p.goto((process.env.WW_ORIGIN || 'http://localhost:5173') + '/estudio.html');
  const ids = await p.locator('#model option').evaluateAll(options => options.map(o => o.value));
  assert.equal(ids.length, 17);
  for (const id of ids) {
    await p.selectOption('#model', id);
    await p.waitForFunction(id => location.hash.startsWith('#'+id+'/') && document.querySelector('#info').textContent.startsWith('Arraste'), id);
    if (id === 'f' || id === 'm') {
      for (const action of ['walk', 'run', 'swim', 'kneel']) {
        await p.selectOption('#action', action);
        await p.waitForTimeout(200);
      }
    }
    await p.click('#step');
    await p.click('#focus');
    if (id === 'keeper' || id === 'rig') await p.screenshot({path:'/tmp/ww-'+id+'.png'});
    await p.click('#play');
    console.log(id, await p.title());
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
