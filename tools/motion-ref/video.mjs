// Videos of the fishers in the studio, at normal speed and at 0.2x: node tools/motion-ref/video.mjs <outDir> [label]
// Each clip is stepped at a fixed 1/60 s of motion per captured frame, so a slow renderer only makes it longer,
// never different. WW_GPU=1 uses the GPU; the default is SwiftShader. Needs ffmpeg for the .mp4.
import { chromium } from 'playwright';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [, , outDir = 'production/qa/evidence/motion-ref', label = 'antes'] = process.argv;
const origin = process.env.WW_ORIGIN ?? 'http://127.0.0.1:5187';
const tmp = `${outDir}/.frames`;
mkdirSync(outDir, { recursive: true });
// [motion, seconds of motion, rate, view]
const CLIPS = [['walk', 3, 1, 'three'], ['walk', 1.2, .2, 'side'], ['run', 2, 1, 'three'], ['run', .8, .2, 'side'], ['cast', 8, 1, 'three'], ['idle', 3, 1, 'front']];
const backend = process.env.WW_GPU ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: backend });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 720 } });
  for (const body of ['m', 'f']) {
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    let n = 0;
    for (const [motion, seconds, rate, view] of CLIPS) {
      await page.goto(`${origin}/estudio.html#${body}/${motion}`);
      await page.reload();
      await page.waitForFunction(() => window.__studio?.ready(), null, { timeout: 120000 });
      await page.evaluate(([v, caption]) => {
        __studio.pause(); __studio.view(v);
        document.querySelector('header').style.display = document.querySelector('footer').style.display = 'none';
        const info = document.querySelector('#info');
        info.style.cssText += ';top:8px;bottom:auto;font:16px sans-serif';
        info.textContent = caption;
      }, [view, `${body === 'm' ? 'Pescador' : 'Pescadora'} · ${motion} · ${rate === 1 ? 'velocidade normal' : rate + '×'} · ${label}`]);
      if (motion !== 'cast') await page.evaluate(() => __studio.step(90));
      for (let f = 0; f < Math.round(seconds * 60 / rate); f++) {
        await page.evaluate(r => __studio.step(1, r / 60), rate);
        await page.screenshot({ path: `${tmp}/${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 85 });
      }
    }
    const out = `${outDir}/${label}-${body}.mp4`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', `${tmp}/%05d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', out + '.tmp.mp4']);
    renameSync(out + '.tmp.mp4', out);
    console.log('saved', out, n, 'frames');
  }
} finally { await browser.close(); rmSync(tmp, { recursive: true, force: true }); }
