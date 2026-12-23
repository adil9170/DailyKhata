// Cuts the skyline behind the rising bhatura out of the 3D model of Wadala: three layers, one in each colour of public/a/o_line.webp.
// red = rail yard, trees and masts; green = the houses round the monorail station; blue = the towers beyond.
//   npm run dev -- --port 5199   and then   node tools/skyline.mjs [port]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const W = 4096; const H = 512; const port = process.argv[2] ?? 5199;
// where the camera stands (metres), compass direction, how far up it looks over 100 m, lens, from and to which distance, what is shown
const LAYERS = [
  { at: [-150, -260, 3], az: 40, up: 7, fov: 16, near: 20, far: 420, show: 'it' },
  { at: [-150, -260, 7], az: 40, up: 6, fov: 14, near: 250, far: 620, show: 'hit' },
  { at: [900, 1072, 14], az: 220, up: 3.3, fov: 6.6, near: 1900, far: 9000, show: 'h' },
];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(`http://localhost:${port}/tools/lab/city.html?w=${W}&h=${H}&noword`);
await page.waitForFunction('window.ready', null, { timeout: 120000 });
const files = await page.evaluate(async ({ LAYERS, W, H }) => {
  const { city } = window; const canvas = document.getElementById('c'); city.rise(0);
  const V = await import('/node_modules/.vite/deps/three.js'); const out = new Uint8ClampedArray(W * H * 4).fill(255);
  /** Without the houses their roof tanks would float in the air: small things that hang on nothing go. */
  function clean(d, layer) {
    const seen = new Uint8Array(W * H); const stack = new Int32Array(W * H);
    for (let s = 0; s < W * H; s++) {
      if (seen[s] || d[s * 4 + layer] < 100) continue; let n = 0; let low = 0; stack[n++] = s; seen[s] = 1; const all = [];
      while (n) { const c = stack[--n]; all.push(c); const x = c % W; const y = (c / W) | 0; if (y > low) low = y; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i; const Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const e = Y * W + X; if (!seen[e] && d[e * 4 + layer] >= 100) { seen[e] = 1; stack[n++] = e; } } }
      if (all.length < 2600 && low < H - 60) for (const c of all) d[c * 4 + layer] = 0;
    }
    for (let s = 0; s < W * H; s++) if (d[s * 4 + layer] < 100) d[s * 4 + layer] = 0; // and the soft edges they leave
  }
  LAYERS.forEach(({ at: [x, y, z], az, up, fov, near, far, show }, layer) => {
    const camera = new V.PerspectiveCamera(fov, W / H, near, far); const r = (az * Math.PI) / 180; const keep = [];
    for (const m of city.scene.children) {
      keep.push([m, m.material, m.visible, m.frustumCulled]); const g = m.geometry; const a = g.attributes; const n = (g.index ?? a.position).count / 3;
      const kind = a.look ? (n === 56 || n === 10 ? 'h' : 't') : a.id && !a.day ? 'h' : 'i'; // trees and roof tanks are both scattered; tanks belong to the houses
      m.visible = !!m.userData.shade && show.includes(kind); if (m.userData.shade) m.material = m.userData.shade; m.frustumCulled = false;
    }
    camera.up.set(0, 0, 1); camera.position.set(x, y, z); camera.lookAt(x + Math.sin(r) * 100, y + Math.cos(r) * 100, z + up); camera.updateMatrixWorld(); city.draw(camera);
    for (const [m, material, visible, culled] of keep) Object.assign(m, { material, visible, frustumCulled: culled });
    const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(canvas, 0, 0); const px = q.getImageData(0, 0, W, H).data;
    // everything ends at the horizon; what lies below it is mist
    const t = Math.tan((fov * Math.PI) / 360); const horizon = Math.round(H * (0.5 + (up / 100 / t) / 2));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j - (H - horizon); out[(j * W + i) * 4 + layer] = k < 0 ? 0 : px[(k * W + i) * 4]; }
    if (layer === 0) clean(out, 0);
  });
  const save = async (w, h) => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(new ImageData(out, W, H), 0, 0); const s = document.createElement('canvas'); s.width = w; s.height = h; const q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, w, h); return s.toDataURL('image/webp', 0.62).split(',')[1]; };
  return { 'o_line.webp': await save(W, H), 'o_line.m.webp': await save(W / 2, H / 2) };
}, { LAYERS, W, H });
for (const [name, data] of Object.entries(files)) { writeFileSync(new URL(`../public/a/${name}`, import.meta.url), Buffer.from(data, 'base64')); console.log(name, Math.round((data.length * 0.75) / 1024), 'KB'); }
await browser.close();
