// From the repo root: node tools/fish/truta.mjs, then run the Blender
// command in truta.py. Reuse the game's canvas painter and actual geometry.
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const src = await readFile('src/render/fishMesh.js', 'utf8');
const { truta } = JSON.parse(await readFile('src/data/fishModels.json', 'utf8'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // Serve the local module graph entirely in memory. No Vite or network needed.
  await page.route('**/*', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (path === '/fish.js') return route.fulfill({ contentType: 'application/javascript', body: src.replace("'three'", "'./three.module.js'") });
    if (/^\/three\.[a-z]+\.js$/.test(path)) return route.fulfill({ path: 'node_modules/three/build' + path });
    return route.abort();
  });
  await page.goto('http://fish.localhost/');
  const { atlas, meshes } = await page.evaluate(async spec => {
    const { buildFish } = await import('/fish.js');
    const { texture, parts, extras } = buildFish(spec);
    const names = ['body', ...Object.entries(spec.fins).flatMap(([name, fin]) =>
      fin.pair ? [name + '.R', name + '.L'] : [name])];
    const pack = (g, name, color) => ({
      name, color, vertices: [...g.attributes.position.array], uv: [...g.attributes.uv.array], faces: [...g.index.array],
    });
    return {
      atlas: texture.image.toDataURL('image/png').split(',')[1],
      meshes: [
        ...parts.map((g, i) => pack(g, names[i])),
        ...extras.map(({ geometry, color }, i) => pack(geometry, ['iris', 'pupil', 'glint'][i % 3] + (i < 3 ? '.R' : '.L'), color)),
      ],
    };
  }, truta);
  await mkdir('work', { recursive: true });
  await writeFile('work/truta.png', Buffer.from(atlas, 'base64'));
  await writeFile('work/truta.json', JSON.stringify(meshes));
} finally {
  await browser.close();
}
