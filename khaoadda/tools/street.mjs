// What you see from the counter: the real street, taken from the city model, turned to morning light -> public/a/street.webp
// Needs the dev server.   node tools/street.mjs [http://localhost:5199]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:5199';
const dir = mkdtempSync(join(tmpdir(), 'street-'));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${base}/tools/lab/city.html?noword`);
await page.waitForFunction(() => window.city && window.shot, null, { timeout: 90000 });
await page.evaluate(([p, t]) => { window.city.rise(0); window.shot(p, t, 30); }, [[-10.4, -5.6, 1.3], [-34, -27, 2.5]]);
await page.waitForTimeout(400);
await page.screenshot({ path: join(dir, 'a.png') });
await browser.close();
// morning: more light, paler air in the distance, a little blur because the lens will do the rest
execFileSync('convert', [join(dir, 'a.png'), '-colorspace', 'RGB', '-evaluate', 'multiply', '2.3', '-fill', '#ffdcb0', '-colorize', '16', '-colorspace', 'sRGB', '-modulate', '104,92', '-blur', '0x2', '-resize', '768x432', '-quality', '74', 'public/a/street.webp']);
