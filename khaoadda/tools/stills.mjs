// Photographs the live stage: one picture per moment of the story (SHOTS in src/stage/timeline.js) and shape of
// screen, for everybody who does not get the live one: no WebGL, reduced motion, a slow phone, no JavaScript.
// Plus og.jpg for link previews.
//
//   npm run dev -- --port 5199      in one terminal
//   node tools/stills.mjs [names]   in another (SHAPES=short,tall for some shapes only). Needs Playwright (npm i -D playwright) and ImageMagick.
//
// Run it again after changing the scenes, the headlines or the opening hours.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SHOTS } from '../src/stage/timeline.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL ?? 'http://localhost:5199/index.html?now=2026-12-23T08:10';
const only = process.argv.slice(2);
const out = process.env.OUT ?? new URL('../public/', import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), 'stills-'));
const webp = (from, to, q) => execFileSync('convert', [from, '-quality', String(q), '-define', 'webp:method=6', '-define', 'webp:use-sharp-yuv=1', to]);
/** Skies show every step of a coarse compression; a city of a thousand windows hides them. */
const QUALITY = { hero: 92, dark: 88, reveal: 86, market: 76, yard: 77, road: 74, corner: 80, find: 80, end: 84 };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(width, height, sharp = 1) {
  // a large `screen` keeps the full-size textures even when the page is as narrow as a phone
  const context = await browser.newContext({ viewport: { width, height }, screen: { width: 1920, height: 1800 }, deviceScaleFactor: sharp });
  const page = await context.newPage();
  page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await page.goto(url);
  // nothing needs drawing while the scenes load
  await page.waitForFunction(() => window.stage?.lens, null, { timeout: 60000 });
  await page.evaluate(() => { window.stage.frozen = true; });
  await page.waitForFunction(() => window.stage.done, null, { timeout: 240000 });
  await page.evaluate(() => window.go(15.94)); // the last pictures of the evening come after everything else
  await page.waitForTimeout(1500);
  return page;
}
const settle = (page, s, letters) => page.evaluate(async ([at, title]) => {
  window.go(at);
  const { stage } = window;
  if (!title) for (const w of stage.dawn.words) w.visible = false; // the page prints the headline itself
  await new Promise((ok) => requestAnimationFrame(() => { stage.draw(); requestAnimationFrame(ok); }));
}, [s, letters]);

// name, width, height, sharpness. Each at the narrow end of what it serves, see SHAPES in src/page.js
const SHAPES = [['wide', 1680, 1000, 1.5], ['laptop', 1536, 768, 1.6], ['mid', 1440, 960, 1.5], ['square', 1060, 816, 1.6], ['box', 1010, 1000, 1.5], ['pad', 820, 1110, 1.5], ['tablet', 740, 1090, 1.6], ['stub', 366, 560, 2.6], ['short', 374, 664, 2.6], ['tall', 390, 812, 2.6], ['low', 760, 380, 2.4]];
const shapes = process.env.SHAPES?.split(',');
const names = Object.keys(SHOTS).filter((n) => !only.length || only.includes(n));
for (const [shape, w, h, sharp] of SHAPES) {
  if ((shapes && !shapes.includes(shape)) || !names.length) continue;
  const page = await open(w, h, sharp);
  await page.addStyleTag({ content: '.top, main, .chole, .credit, .dock, .hint { opacity: 0 !important }' }); // the camera still composes around the words
  for (const name of names) {
    await settle(page, SHOTS[name], false);
    const png = join(tmp, `${name}.png`);
    await page.screenshot({ path: png });
    const file = join(out, 's', `${name}-${shape}.webp`);
    webp(png, file, QUALITY[name] ?? 85);
    console.log(`${name}-${shape}.webp`, Math.round(statSync(file).size / 1024), 'KB');
  }
  await page.close();
}

if (!only.length ? !shapes : only.includes('og')) {
  // photographed a little taller and cut at the bottom: the bread sits lower and the words get air
  const page = await open(1200, 700);
  await page.addStyleTag({ content: '.dock, .facts, .now, .hint { display: none !important } .top { justify-content: center !important; padding-top: 30px !important } .logo { width: 250px !important }' });
  await settle(page, 0, true);
  await page.screenshot({ path: join(out, 'og.jpg'), quality: 90, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log('og.jpg', Math.round(statSync(join(out, 'og.jpg')).size / 1024), 'KB');
}
await browser.close();
rmSync(tmp, { recursive: true });
