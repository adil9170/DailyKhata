// Finds room for the cars and motorbikes people leave in the yards of Wadala: along the walls and along the footpath, clear of trunks, lamps and houses.
//   npm run dev -- --port 5199   and then   node tools/park.mjs [port]   writes src/wadala/parked.js
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(); const page = await browser.newPage(); page.on('pageerror', (e) => console.log(e.message));
await page.goto(`http://localhost:${process.argv[2] ?? 5199}/tools/lab/city.html?off`, { waitUntil: 'commit' });
const list = await page.evaluate(async () => {
  const { pack } = await import('/src/stage/load.js'); const { flight, LAST } = await import('/src/wadala/flight.js');
  const [head, land] = await Promise.all([pack('w', false), pack('l', false)]); const part = Object.fromEntries([...head.m, ...land.m].map((m) => [m.name, m]));
  const way = []; for (let u = 0; u <= LAST; u += 0.05) way.push(flight(u, true).pos.slice(0, 2)); const near = (x, y) => Math.min(Math.hypot(x, y) - 60, ...way.map(([a, b]) => Math.hypot(a - x, b - y)));
  // a plan of what is free, four squares to the metre: 1 = yard, 0 = anything else
  const A = 420; const C = 0.25; const N = (2 * A) / C; const plan = new Uint8Array(N * N); const cell = (v) => Math.floor((v + A) / C); const put = (i, j, v) => { if (i >= 0 && j >= 0 && i < N && j < N) plan[j * N + i] = v; };
  const fill = (ax, ay, bx, by, cx, cy, v) => {
    const x0 = cell(Math.min(ax, bx, cx)); const x1 = cell(Math.max(ax, bx, cx)); const y0 = Math.max(0, cell(Math.min(ay, by, cy))); const y1 = Math.min(N - 1, cell(Math.max(ay, by, cy))); const D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (x1 < 0 || x0 >= N || Math.abs(D) < 1e-6) return; for (let j = y0; j <= y1; j++) for (let i = Math.max(0, x0); i <= Math.min(N - 1, x1); i++) { const x = (i + 0.5) * C - A; const y = (j + 0.5) * C - A; const s = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D; const t = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D; if (s >= -0.01 && t >= -0.01 && s + t <= 1.01) put(i, j, v); }
  };
  const line = (ax, ay, bx, by, v, r = 1) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / C) + 1; for (let k = 0; k <= n; k++) { const i = cell(ax + ((bx - ax) * k) / n); const j = cell(ay + ((by - ay) * k) / n); for (let p = -r; p <= r; p++) for (let q = -r; q <= r; q++) put(i + p, j + q, v); } };
  const disc = (x, y, r) => { for (let i = -r / C; i <= r / C; i++) for (let j = -r / C; j <= r / C; j++) if (Math.hypot(i, j) * C <= r) put(cell(x) + Math.round(i), cell(y) + Math.round(j), 0); };
  const g = part.ground; const P = g.attrs.position.array; const K = g.attrs.id.array; const edges = new Map();
  for (const want of [0, 'rest']) for (let t = 0; t < g.index.length; t += 3) { const [a, b, c] = [g.index[t], g.index[t + 1], g.index[t + 2]]; const yard = K[a * 4] === 0; if ((want === 0) !== yard) continue; if (!yard && P[a * 3 + 2] > 0.17 && K[a * 4] !== 2) { fill(P[a * 3], P[a * 3 + 1], P[b * 3], P[b * 3 + 1], P[c * 3], P[c * 3 + 1], 0); } if (yard) { fill(P[a * 3], P[a * 3 + 1], P[b * 3], P[b * 3 + 1], P[c * 3], P[c * 3 + 1], 1); for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? `${p},${q}` : `${q},${p}`; edges.set(k, edges.has(k) ? null : [p, q]); } } }
  const walls = []; const solid = (m, high) => { const V = m.attrs.position.array; for (let t = 0; t < m.index.length; t += 3) { const q = [0, 1, 2].map((k) => m.index[t + k] * 3); const z = q.map((k) => V[k + 2]); if (Math.min(...z) > high) continue; const [a, b, c] = q; if (Math.abs(V[a]) > A || Math.abs(V[a + 1]) > A) continue; fill(V[a], V[a + 1], V[b], V[b + 1], V[c], V[c + 1], 0); line(V[a], V[a + 1], V[b], V[b + 1], 0); line(V[b], V[b + 1], V[c], V[c + 1], 0); line(V[c], V[c + 1], V[a], V[a + 1], 0);
    if (m === part.near && z[0] < 0.3 && z[1] < 0.3 && Math.hypot(V[b] - V[a], V[b + 1] - V[a + 1]) > 4.8) walls.push([V[a], V[a + 1], V[b], V[b + 1]]); } };
  solid(part.near, 2.6); solid(part.far, 2.6); solid(part.landmark, 2.6);
  for (const { attrs: { at: { array: T } } } of part.tree.pieces) for (let i = 0; i < T.length; i += 4) disc(T[i], T[i + 1], 0.8); const L = part.lamp.attrs.at.array; for (let i = 0; i < L.length; i += 3) disc(L[i], L[i + 1], 0.6); disc(-11, -4, 24); // the square in front of the shop stays free
  let a = 36; const dice = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const room = (x, y, w, l, b) => { const c = Math.cos(w); const s = Math.sin(w); for (let p = -l / 2; p <= l / 2 + 0.01; p += 0.24) for (let q = -b / 2; q <= b / 2 + 0.01; q += 0.24) { const i = cell(x + c * p - s * q); const j = cell(y + s * p + c * q); if (i < 0 || j < 0 || i >= N || j >= N || !plan[j * N + i]) return false; } return true; };
  const taken = (x, y, w, l, b) => { const c = Math.cos(w); const s = Math.sin(w); for (let p = -l / 2; p <= l / 2; p += 0.2) for (let q = -b / 2; q <= b / 2; q += 0.2) put(cell(x + c * p - s * q), cell(y + s * p + c * q), 0); };
  const out = []; const CARS = ['white', 'silver', 'white', 'taxi', 'silver', 'red', 'van', 'white', 'silver', 'taxi']; let n = 0;
  const row = (ax, ay, bx, by, gap, much, bikes) => { // along a line, on its right side
    const l = Math.hypot(bx - ax, by - ay); const dx = (bx - ax) / l; const dy = (by - ay) / l; const w = Math.atan2(dy, dx); let s = 0.4 + dice() * 1.6;
    while (s < l - 1.2) {
      const r = dice(); const far = near(ax + dx * s, ay + dy * s); if (far > 95) { s += 6; continue; }
      if (r < much && s + 4.4 < l + 0.6) { const x = ax + dx * (s + 2.2) + dy * (gap + 0.82); const y = ay + dy * (s + 2.2) - dx * (gap + 0.82); if (room(x, y, w, 4.5, 2.0)) { const turn = w + (dice() < 0.35 ? Math.PI : 0) + (dice() - 0.5) * 0.07; out.push([CARS[Math.floor(dice() * CARS.length)], x, y, turn, far]); taken(x, y, w, 4.9, 2.2); s += 5 + dice() * 0.7; n++; continue; } }
      else if (r < much + bikes) { const k = 3 + Math.floor(dice() * 5); let any = 0; const lean = w + Math.PI / 2 + (dice() - 0.5) * 0.5; for (let i = 0; i < k && s < l - 0.4; i++, s += 0.78 + dice() * 0.12) { const x = ax + dx * s + dy * (gap + 1.05); const y = ay + dy * s - dx * (gap + 1.05); if (!room(x, y, lean, 1.95, 0.6)) continue; out.push(['bike', x, y, lean + (dice() - 0.5) * 0.12, far]); taken(x, y, lean, 1.9, 0.5); any++; } s += any ? 0.8 : 1.5; continue; }
      s += 2.2 + dice() * 3;
    }
  };
  for (const [ax, ay, bx, by] of walls) row(ax, ay, bx, by, 0.75, 0.52, 0.10); // a house stands on the left of its wall
  for (const e of edges.values()) { if (!e) continue; const [p, q] = e; const ax = P[p * 3]; const ay = P[p * 3 + 1]; const bx = P[q * 3]; const by = P[q * 3 + 1]; if (Math.hypot(bx - ax, by - ay) < 5) continue; row(bx, by, ax, ay, 0.45, 0.30, 0.03); }
  return { out: out.sort((p, q) => p[4] - q[4]), walls: walls.length, edges: [...edges.values()].filter(Boolean).length };
});
console.log(list.out.length, 'places', list.walls, 'walls', list.edges, 'edges', Object.entries(list.out.reduce((o, [k]) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {})).join(' '));
const NAMES = ['white', 'silver', 'taxi', 'red', 'van', 'bike']; const rows = list.out.slice(0, 420).map(([k, x, y, w]) => [NAMES.indexOf(k), x.toFixed(1), y.toFixed(1), Math.round((((w * 180) / Math.PI) % 360 + 360) % 360)].join(' '));
writeFileSync(new URL('../src/wadala/parked.js', import.meta.url), `// Cars and motorbikes standing in the yards, the nearest to the flight first: kind, x, y, heading. Found on the map by tools/park.mjs.\nexport const KINDS = ${JSON.stringify(NAMES).replace(/"/g, "'").replace(/,/g, ', ')};\nexport const PARKED = '${rows.join(',')}'.split(',').map((r) => r.split(' ').map(Number));\n`);
await browser.close();
