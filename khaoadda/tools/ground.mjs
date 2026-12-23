// The ground near the shop as the browser builds it: triangles with their class, in metres, so that the evening picture
// (blender/evening.py) has its lane marks and kerbs in the same places.
//   npm run dev -- --port 5199   and then   node tools/ground.mjs [port]   -> blender/bake/evening/ground.json
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const port = process.argv[2] ?? 5199;
const dir = process.env.EV ?? fileURLToPath(new URL('../blender/bake/evening/', import.meta.url));
const NEAR = 130;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
await page.goto(`http://localhost:${port}/tools/lab/city.html?w=320&h=200&noword`);
await page.waitForFunction('window.ready', null, { timeout: 90000 });
const ground = await page.evaluate((near) => {
  const V = []; const K = [];
  // the browser keeps it in pieces, so that it can leave out what the camera does not see
  window.city.scene.traverse((m) => {
    if (!m.material?.uniforms?.uGround) return;
    const { position: { array: P }, id } = m.geometry.attributes; const I = m.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) {
      const corners = [0, 1, 2].map((j) => [0, 1, 2].map((k) => P[I[t + j] * 3 + k]));
      if (Math.min(...corners.map(([x, y]) => Math.hypot(x, y))) > near) continue;
      V.push(...corners.flat()); K.push(id.array[I[t] * (id.itemSize || 4)]);
    }
  });
  return { V, K };
}, NEAR);
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/ground.json`, JSON.stringify(ground));
console.log(ground.K.length, 'triangles, classes', [...new Set(ground.K)].join(', '));
await browser.close();
