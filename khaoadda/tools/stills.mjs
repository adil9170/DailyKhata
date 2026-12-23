// Photographs the live stage: one picture per chapter for the still version of the site
// (no WebGL, reduced motion, no JavaScript), plus og.jpg for link previews.
//
//   npm run dev -- --port 5199      in one terminal
//   node tools/stills.mjs [names]   in another (SHAPES=short,tall for some shapes only). Needs Playwright (npm i -D playwright) and ImageMagick.
//
// Run it again after changing the scenes, the hero headline or the opening hours.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BEATS } from '../src/stage/timeline.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL ?? 'http://localhost:5199/index.html?now=2026-12-23T08:10';
const only = process.argv.slice(2);
const out = new URL('../public/', import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), 'stills-'));
const webp = (from, to, q) => execFileSync('convert', [from, '-quality', String(q), '-define', 'webp:method=6', '-define', 'webp:use-sharp-yuv=1', to]);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(width, height, sharp = 1) {
  // a large `screen` keeps the full-size textures even when the page is as narrow as a phone
  const context = await browser.newContext({ viewport: { width, height }, screen: { width: 1920, height: 1800 }, deviceScaleFactor: sharp });
  const page = await context.newPage();
  page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  // nothing needs drawing while the scenes load
  await page.addInitScript(() => { const wait = setInterval(() => { if (window.stage) { window.stage.frozen = true; if (window.stage.done) clearInterval(wait); } }, 20); });
  await page.goto(url);
  await page.waitForFunction(() => window.stage?.done, null, { timeout: 240000 });
  return page;
}
const settle = (page, s, plain) => page.evaluate(async ([at, bare]) => {
  window.go(at);
  const { stage } = window;
  if (bare) stage.sky.uniforms.uDisc.value.x = 0; // the still page draws the sun as the dot of the logo
  await new Promise((ok) => requestAnimationFrame(() => { stage.draw(); requestAnimationFrame(ok); }));
}, [s, plain]);

const shapes = process.env.SHAPES?.split(',');
for (const [shape, w, h, sharp] of [['wide', 1920, 1080, 4 / 3], ['laptop', 1536, 730, 1.5], ['mid', 1360, 1020, 1.5], ['tall', 900, 1800, 1.2], ['short', 390, 664, 2.5], ['tablet', 768, 954, 1.8], ['low', 844, 390, 2.5]]) {
  if (shapes && !shapes.includes(shape)) continue;
  const names = Object.keys(BEATS).filter((n) => !only.length || only.includes(n));
  if (!names.length) break;
  const page = await open(w, h, sharp);
  await page.addStyleTag({ content: '.top, main, .dock, .pin, .hint { display: none !important }' });
  for (const name of names) {
    await settle(page, BEATS[name], name === 'end');
    const png = join(tmp, `${name}.png`);
    await page.screenshot({ path: png });
    const file = join(out, 's', `${name}-${shape}.webp`);
    webp(png, file, name === 'hero' || name === 'end' ? 93 : 86); // skies show every step of a coarse compression
    console.log(`${name}-${shape}.webp`, Math.round(statSync(file).size / 1024), 'KB');
  }
  await page.close();
}

if (!only.length || only.includes('og')) {
  // photographed a little taller and cut at the bottom: the bread sits lower and the words get air
  const page = await open(1200, 700);
  await page.addStyleTag({ content: '.dock, .facts, .now, .hint, .pin { display: none !important } .top { justify-content: center !important; padding-top: 30px !important } .logo { width: 250px !important } .hero { padding-top: 118px !important } .hero h1 { font-size: 104px !important } .hero .lead { font-size: 33px !important; margin-top: 12px !important }' });
  await settle(page, 0);
  await page.screenshot({ path: join(out, 'og.jpg'), quality: 90, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log('og.jpg', Math.round(statSync(join(out, 'og.jpg')).size / 1024), 'KB');
}
await browser.close();
rmSync(tmp, { recursive: true });
