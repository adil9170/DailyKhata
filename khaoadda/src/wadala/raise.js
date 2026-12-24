// Raises the neighbourhood from its plan. What travels to the visitor is a map: outlines, storeys, trees and
// tracks (blender/wadala.py). Walls, roofs, parapets, water tanks and tin sheds are put up here, in the worker,
// so 18,000 real houses cost a few hundred kilobytes and never hold up the page.

export const FLOOR = 3.1; // metres per storey
/** What a surface is made of; the shaders tell them apart by this number. */
export const KIND = { block: 0, colony: 1, works: 2, hut: 3, plain: 4, roof: 5, tin: 6, tile: 7, market: 8 };

const dice = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Points and triangles that grow as they are needed. */
class Shell {
  constructor(n = 60000) { this.p = new Float32Array(n * 3); this.n = new Int8Array(n * 4); this.u = new Float32Array(n * 2); this.k = new Uint8Array(n * 4); this.i = new Uint32Array(n * 2); this.v = 0; this.t = 0; }

  room(v, t) {
    const grow = (key, need) => { const a = this[key]; if (need > a.length) { const b = new a.constructor(Math.max(need, a.length * 2)); b.set(a); this[key] = b; } };
    grow('p', (this.v + v) * 3); grow('n', (this.v + v) * 4); grow('u', (this.v + v) * 2); grow('k', (this.v + v) * 4); grow('i', this.t + t);
  }

  point(x, y, z, nx, ny, nz, ao, u, v, id) {
    const { v: i } = this;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.n[i * 4] = nx * 127; this.n[i * 4 + 1] = ny * 127; this.n[i * 4 + 2] = nz * 127; this.n[i * 4 + 3] = ao * 127;
    this.u[i * 2] = u; this.u[i * 2 + 1] = v;
    this.k[i * 4] = id[0]; this.k[i * 4 + 1] = id[1]; this.k[i * 4 + 2] = id[2]; this.k[i * 4 + 3] = id[3];
    return this.v++;
  }

  tri(a, b, c) { this.i[this.t++] = a; this.i[this.t++] = b; this.i[this.t++] = c; }

  /** A standing panel from a to b. h: heights at a and b, bottom and top. ao: openness at a and b, bottom and top. */
  wall(ax, ay, bx, by, z0a, z0b, z1a, z1b, nx, ny, ao, uv, id) {
    this.room(4, 6);
    const a = this.point(ax, ay, z0a, nx, ny, 0, ao[0], uv[0], uv[1], id); this.point(bx, by, z0b, nx, ny, 0, ao[1], uv[2], uv[1], id);
    this.point(bx, by, z1b, nx, ny, 0, ao[3], uv[2], uv[3], id); this.point(ax, ay, z1a, nx, ny, 0, ao[2], uv[0], uv[3], id);
    this.tri(a, a + 1, a + 2); this.tri(a, a + 2, a + 3);
  }

  /** Four points, counter-clockwise from the side you see. */
  sheet(q, n, ao, id) {
    this.room(4, 6);
    const a = this.v; q.forEach(([x, y, z], i) => this.point(x, y, z, n[0], n[1], n[2], ao, i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0, id));
    this.tri(a, a + 1, a + 2); this.tri(a, a + 2, a + 3);
  }

  box(x, y, l, w, turn, z0, z1, id, top = id, ao = 0.8) {
    const c = Math.cos(turn); const s = Math.sin(turn);
    const q = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([a, b]) => [x + (c * a - s * b) / 2, y + (s * a + c * b) / 2]);
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = q[i]; const [bx, by] = q[(i + 1) % 4]; const L = Math.hypot(bx - ax, by - ay);
      this.wall(ax, ay, bx, by, z0, z0, z1, z1, (by - ay) / L, (ax - bx) / L, [ao * 0.7, ao * 0.7, ao, ao], [0, 0, L / 3, (z1 - z0) / FLOOR], id);
    }
    this.sheet(q.map(([a, b]) => [a, b, z1]), [0, 0, 1], 1, top);
  }

  done(name) {
    return { name, kind: 'mesh', count: this.v, attrs: {
      position: { array: this.p.slice(0, this.v * 3), size: 3 }, normal: { array: this.n.slice(0, this.v * 4), size: 4, norm: true },
      uv: { array: this.u.slice(0, this.v * 2), size: 2 }, id: { array: this.k.slice(0, this.v * 4), size: 4 },
    }, index: this.i.slice(0, this.t) };
  }
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Cuts a simple outline (counter-clockwise) into triangles, one ear at a time. */
function ears(q) {
  const left = q.map((_, i) => i); const out = [];
  for (let guard = 0; left.length > 3 && guard < 4000; guard++) {
    let best = -1;
    for (let i = 0; i < left.length; i++) {
      const a = q[left[(i + left.length - 1) % left.length]]; const b = q[left[i]]; const c = q[left[(i + 1) % left.length]];
      if (cross(a, b, c) <= 1e-6) continue;
      if (left.some((k) => { const p = q[k]; return p !== a && p !== b && p !== c && cross(a, b, p) > 1e-6 && cross(b, c, p) > 1e-6 && cross(c, a, p) > 1e-6; })) continue;
      best = i; break;
    }
    if (best < 0) best = 0;
    out.push(left[(best + left.length - 1) % left.length], left[best], left[(best + 1) % left.length]);
    left.splice(best, 1);
  }
  if (left.length === 3) out.push(...left);
  return out;
}

/** The same outline, a little further in. */
function inset(q, d) {
  const n = q.length;
  const e = q.map((a, i) => { const b = q[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  return q.map((p, i) => { const a = e[(i + n - 1) % n]; const b = e[i]; const k = d / Math.max(1 + a[0] * b[0] + a[1] * b[1], 0.45); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
}

const inside = (q, x, y) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };

export function raise(head, small) {
  // on a phone the slabs, parapets and stair heads of houses further away are thinner than a pixel: they stay in the box
  const seen = (x, y, far) => !small || Math.hypot(x - 30, y - 20) < far;
  const list = Object.fromEntries(head.m.map((m) => [m.name, m]));
  const near = new Shell(180000); const far = new Shell(small ? 160000 : 420000);
  const tanks = []; // black plastic water tanks: x, y, z, size
  const BASE = 0.17;
  /** Where two outlines of the map overlap, two roofs of the same number of storeys would lie in one plane and flicker. So no house is exactly as high as the next, except round the shop, where the evening picture knows them all. */
  const own = (i, span) => ((i * 0.569840291) % 1) * span; const taller = (i, [x, y]) => (Math.hypot(x, y) > 150 ? own(i, 0.24) : 0);

  // ---------------------------------------------------------------- one house
  function walls(S, q, sky, h, lv, seed, kind, z0, close) {
    for (let i = 0; i < q.length; i++) {
      const a = q[i]; const j = (i + 1) % q.length; const b = q[j]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) continue;
      const bays = L < 2.4 ? 0 : Math.min(250, Math.max(1, Math.round((L - 0.7) / 3.3)));
      const w = bays ? (L - 0.7) / bays : 1; const e = 0.35 / w; const u0 = bays ? -e : 0; const u1 = bays ? bays + e : 0;
      const nx = (b[1] - a[1]) / L; const ny = (a[0] - b[0]) / L; const id = [bays, lv, seed, kind];
      const s0 = sky[i]; const s1 = sky[j]; const low = Math.min(h, 13);
      const up = (s) => s + (1 - s) * Math.min(1, low / 15);
      S.wall(a[0], a[1], b[0], b[1], z0, z0, z0 + low, z0 + low, nx, ny, [s0, s1, up(s0), up(s1)], [u0, 0, u1, low / FLOOR], id);
      if (h > low) S.wall(a[0], a[1], b[0], b[1], z0 + low, z0 + low, z0 + h, z0 + h, nx, ny, [up(s0), up(s1), 1, 1], [u0, low / FLOOR, u1, h / FLOOR], id);
      if (close && lv > 1 && L > 3) { // a thin slab over every storey: it breaks the outline and throws a line of shade
        const id2 = [0, 0, seed, KIND.plain]; const o = 0.34;
        for (let f = 1; f <= lv; f++) {
          const z = z0 + f * FLOOR - 0.12 + (seed % 7) * 0.006; const x0 = a[0] + nx * o; const y0 = a[1] + ny * o; const x1 = b[0] + nx * o; const y1 = b[1] + ny * o; const s = Math.min(1, s0 + (f / lv) * (1 - s0));
          S.wall(x0, y0, x1, y1, z, z, z + 0.14, z + 0.14, nx, ny, [s, s, s, s], [0, 0, 0, 0], id2);
          S.sheet([[a[0], a[1], z + 0.14], [x0, y0, z + 0.14], [x1, y1, z + 0.14], [b[0], b[1], z + 0.14]], [0, 0, 1], s, id2);
        }
      }
    }
  }
  function flat(S, q, z, id, ao = 1) {
    S.room(q.length, q.length * 3); const a = S.v;
    for (const [x, y] of q) S.point(x, y, z, 0, 0, 1, ao, 0, 0, id);
    const t = ears(q); for (let i = 0; i < t.length; i += 3) S.tri(a + t[i], a + t[i + 1], a + t[i + 2]);
  }
  /** Parapet, stair head, tanks: what every roof here really carries. */
  function top(S, q, h, seed, close, area, r, turn) {
    const id = [0, 0, seed, KIND.plain]; const roof = [0, 0, seed, KIND.roof];
    if (!close) { flat(S, q, h, roof); return h; }
    const p = 0.95; const t = inset(q, 0.2);
    for (let i = 0; i < q.length; i++) {
      const j = (i + 1) % q.length; const a = t[i]; const b = t[j]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
      S.wall(b[0], b[1], a[0], a[1], h - p, h - p, h, h, -(b[1] - a[1]) / L, -(a[0] - b[0]) / L, [0.55, 0.55, 0.9, 0.9], [0, 0, 0, 0], id);
      S.sheet([[q[i][0], q[i][1], h], [q[j][0], q[j][1], h], [b[0], b[1], h], [a[0], a[1], h]], [0, 0, 1], 1, id);
    }
    flat(S, t, h - p, roof, 0.86);
    return h - p;
  }
  function clutter(S, q, z, seed, area, lv, r, turn, close) {
    let x = 0; let y = 0; for (const p of q) { x += p[0] / q.length; y += p[1] / q.length; }
    if (!inside(q, x, y) || area < 62) return;
    const room = inset(q, 1.6); const c = Math.cos(turn); const s = Math.sin(turn); const id = [0, 0, seed, KIND.plain]; const roof = [0, 0, (seed * 7) & 255, KIND.roof];
    const at = (a, b) => [x + c * a - s * b, y + s * a + c * b];
    if (lv > 2) {
      S.box(x, y, 4.6, 3, turn, z, z + 2.7, id, roof);
      if (close) S.box(x, y, 5.2, 3.6, turn, z + 2.7, z + 2.86, id, roof);
      const [tx, ty] = r() < 0.5 ? at(5, 0) : at(-5, 0);
      if (area > 120 && inside(room, tx, ty)) S.box(tx, ty, 2.8, 2.3, turn, z + 0.5, z + 2.1, id, roof);
    }
    const n = Math.floor(r() * (lv > 2 ? 4 : 2.4));
    for (let i = 0; i < n; i++) {
      const [tx, ty] = at((r() - 0.5) * Math.sqrt(area) * 0.8, (r() - 0.5) * Math.sqrt(area) * 0.7);
      if (inside(room, tx, ty) && (Math.hypot(tx - x, ty - y) > 3.6 || lv < 3)) tanks.push(tx, ty, z, 0.62 + r() * 0.3);
    }
    if (close && area > 90 && r() < 0.34) { // a sheet roof over part of the terrace
      const l = Math.sqrt(area) * (0.35 + r() * 0.2); const w = l * (0.6 + r() * 0.3); const [tx, ty] = at((r() < 0.5 ? 1 : -1) * Math.sqrt(area) * 0.24, (r() - 0.5) * 2);
      const k = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([a, b], i) => [tx + (c * a - s * b) / 2, ty + (s * a + c * b) / 2, z + (i < 2 ? 2.2 : 2.75)]);
      if (k.every(([a, b]) => inside(q, a, b))) {
        S.sheet(k, [s * 0.12, -c * 0.12, 0.99], 1, [0, 0, (seed * 13) & 255, KIND.tin]);
        for (const [a, b, h] of k) S.box(a, b, 0.12, 0.12, turn, z, h, id);
      }
    }
  }

  // ---------------------------------------------------------------- outlines from OpenStreetMap
  const P = list.outline.attrs.xy.array; const A = list.outline.attrs.sky.array; const H = list.house.attrs.id.array;
  for (let i = 0, o = 0; i < list.house.count; i++) {
    const [n, lv, flag, seed] = H.subarray(i * 4, i * 4 + 4); const q = []; const sky = [];
    for (let k = 0; k < n; k++) { q.push([P[(o + k) * 2], P[(o + k) * 2 + 1]]); sky.push(A[(o + k) * 4] / 255); }
    o += n;
    const close = !!(flag & 4) && seen(...q[0], 420); const mid = !!(flag & 8) && seen(...q[0], 750); const works = flag & 1; const r = dice(i * 131 + seed + 1); const S = flag & 4 ? near : far;
    let area = 0; let long = 0; let turn = 0;
    for (let k = 0; k < n; k++) { const a = q[k]; const b = q[(k + 1) % n]; area += (a[0] * b[1] - b[0] * a[1]) / 2; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > long) { long = L; turn = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
    const kind = works ? KIND.works : flag & 2 ? KIND.colony : KIND.block; const h = lv * FLOOR + (close ? 1.05 : 0.5) + taller(i, q[0]);
    if (works && n === 4) { gable(S, q, sky, Math.max(6.5, lv * FLOOR), seed, close); continue; }
    if (lv > 19) { tower(S, q, sky, h, lv, seed, kind); continue; }
    walls(S, q, sky, h, lv, seed, kind, BASE, close);
    const z = top(S, q, BASE + h, seed, close, area, r, turn);
    if (mid) clutter(S, q, z, seed, area, lv, r, turn, close);
  }

  /** Towers: a core that rises out of lower shoulders, a crown of plant rooms, a mast. */
  function tower(S, q, sky, h, lv, seed, kind) {
    const id = [0, 0, seed, KIND.plain]; const roof = [0, 0, seed, KIND.roof]; const open = q.map(() => 1); const w = Math.sqrt(Math.abs(q.reduce((a, p, i) => a + cross([0, 0], p, q[(i + 1) % q.length]), 0) / 2));
    const base = Math.round(lv * 0.12) * FLOOR; const mid = Math.round(lv * (0.72 + (seed % 5) * 0.03)) * FLOOR; const x = q.reduce((a, p) => a + p[0], 0) / q.length; const y = q.reduce((a, p) => a + p[1], 0) / q.length; const turn = Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]);
    walls(S, q, sky, base, Math.round(base / FLOOR), seed, kind, BASE, false); flat(S, q, BASE + base, roof);
    const a = inset(q, w * 0.06); const n = a.length; const cut = []; // shoulders with a deep slot in the middle of every long side
    for (let i = 0; i < n; i++) {
      const p = a[i]; const e = a[(i + 1) % n]; const L = Math.hypot(e[0] - p[0], e[1] - p[1]); cut.push(p); if (L < w * 0.6) continue;
      const u = [(e[0] - p[0]) / L, (e[1] - p[1]) / L]; const d = w * 0.09; const m = (t, k) => [p[0] + u[0] * L * t - u[1] * k, p[1] + u[1] * L * t + u[0] * k]; cut.push(m(0.40, 0), m(0.40, d), m(0.60, d), m(0.60, 0));
    }
    walls(S, cut, cut.map(() => 1), mid - base, Math.round((mid - base) / FLOOR), seed, kind, BASE + base, false); flat(S, cut, BASE + mid, roof);
    const c = inset(q, w * 0.17); walls(S, c, open, h - mid, Math.max(1, Math.round((h - mid) / FLOOR)), seed, kind, BASE + mid, false); flat(S, c, BASE + h, roof);
    S.box(x, y, w * 0.34, w * 0.26, turn, BASE + h, BASE + h + 7, id, roof, 1); S.box(x, y, w * 0.4, w * 0.32, turn, BASE + h + 7, BASE + h + 7.6, id, roof, 1); S.box(x + w * 0.08, y, 0.5, 0.5, turn, BASE + h + 7.6, BASE + h + 19, id, roof, 1);
  }

  /** Workshops and goods sheds: two slopes of sheet metal over a long hall. */
  function gable(S, q, sky, h, seed, close) {
    walls(S, q, sky, h, 2, seed, KIND.works, BASE, false);
    const L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); const k = L(q[0], q[1]) > L(q[1], q[2]) ? q : [q[1], q[2], q[3], q[0]];
    const m = (a, b, z) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z]; const w = L(k[1], k[2]); const z = BASE + h; const up = z + w * 0.16;
    const r0 = m(k[0], k[3], up); const r1 = m(k[1], k[2], up); const d = [(k[2][0] - k[1][0]) / w, (k[2][1] - k[1][1]) / w]; const id = [0, 0, seed, KIND.tin];
    S.sheet([[...k[0], z], [...k[1], z], r1, r0], [-d[0] * 0.3, -d[1] * 0.3, 0.95], 1, id); S.sheet([[...k[2], z], [...k[3], z], r0, r1], [d[0] * 0.3, d[1] * 0.3, 0.95], 1, id);
    const e = [(k[1][0] - k[0][0]) / L(k[0], k[1]), (k[1][1] - k[0][1]) / L(k[0], k[1])]; const wall = [0, 0, seed, KIND.works];
    for (const [a, b, c, s] of [[k[1], k[2], r1, 1], [k[3], k[0], r0, -1]]) { S.room(3, 3); const v = S.v; for (const p of [[...a, z], [...b, z], c]) S.point(p[0], p[1], p[2], e[0] * s, e[1] * s, 0, 1, 0, 0, wall); S.tri(v, v + 1, v + 2); }
  }

  // ---------------------------------------------------------------- rectangles from the open footprints
  const B = list.box.attrs;
  for (let i = 0; i < list.box.count; i++) {
    const [lv, flag, seed, ao] = B.id.array.subarray(i * 4, i * 4 + 4); const l = (B.size.array[i * 2] / 65535) * 64; const w = (B.size.array[i * 2 + 1] / 65535) * 64;
    if (small && !(flag & 8) && l * w < 90) continue;
    const x = B.xy.array[i * 2]; const y = B.xy.array[i * 2 + 1]; const t = (B.turn.array[i * 4] / 255) * Math.PI; const c = Math.cos(t); const s = Math.sin(t); const r = dice(i * 77 + seed);
    const S = flag & 4 ? near : far; const q = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([a, b]) => [x + (c * a - s * b) / 2, y + (s * a + c * b) / 2]); const sky = [ao / 255, ao / 255, ao / 255, ao / 255];
    if (flag & 16) { // a shop in the market row: open to both streets, a sheet of metal over each
      const h = 3.1 + r() * 0.45; const id = [Math.max(1, Math.round(l / 3.3)), 1, seed, KIND.market];
      for (let k = 0; k < 4; k++) {
        const a = q[k]; const b = q[(k + 1) % 4]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const open = k % 2 === 0;
        S.wall(a[0], a[1], b[0], b[1], BASE, BASE, BASE + h, BASE + h, (b[1] - a[1]) / L, (a[0] - b[0]) / L, [0.6, 0.6, 0.8, 0.8], [0, 0, id[0], 1], open ? id : [0, 1, seed, KIND.hut]);
      }
      const e = 0.7; const u = (a, b, z) => [x + c * a - s * b, y + s * a + c * b, z]; const z = BASE + h; const m = z + 0.55; const tin = [0, 0, (seed * 3) & 255, KIND.tin];
      S.sheet([u(-l / 2, -w / 2 - e, z - 0.08), u(l / 2, -w / 2 - e, z - 0.08), u(l / 2, 0, m), u(-l / 2, 0, m)], [s * 0.18, -c * 0.18, 0.98], 1, tin);
      S.sheet([u(l / 2, w / 2 + e, z - 0.08), u(-l / 2, w / 2 + e, z - 0.08), u(-l / 2, 0, m), u(l / 2, 0, m)], [-s * 0.18, c * 0.18, 0.98], 1, tin);
      continue;
    }
    if (flag & 1) { // small houses under a sheet of metal, each at its own slope
      const h = lv * 2.75 + r() * 0.6; const tilt = 0.25 + r() * 0.5; const z = [h, h, h + tilt, h + tilt].map((v) => v + BASE);
      for (let k = 0; k < 4; k++) {
        const a = q[k]; const b = q[(k + 1) % 4]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const bays = L < 2.2 ? 0 : Math.max(1, Math.round(L / 3)); const top1 = 1;
        S.wall(a[0], a[1], b[0], b[1], BASE, BASE, z[k], z[(k + 1) % 4], (b[1] - a[1]) / L, (a[0] - b[0]) / L, [sky[0], sky[0], top1, top1], [0, 0, bays, h / 2.75], [bays, lv, seed, KIND.hut]);
      }
      const o = q.map(([a, b], k) => [x + (a - x) * (1 + 0.5 / l), y + (b - y) * (1 + 0.5 / w), z[k] + 0.06]); const k = tilt / w;
      S.sheet(o, [s * k, -c * k, 1], 1, [0, 0, seed, KIND.tin]);
    } else {
      const works = flag & 2; const h = lv * FLOOR + 0.5 + taller(i + 0.5, q[0]);
      if (works) { gable(S, q, sky, Math.max(6, lv * FLOOR * 0.7), seed, false); continue; }
      const close = !!(flag & 4) && seen(x, y, 420); walls(S, q, sky, h, lv, seed, KIND.block, BASE, false); const z = top(S, q, BASE + h, seed, close, l * w, r, t);
      if (flag & 8 && seen(x, y, 750)) clutter(S, q, z, seed, l * w, lv, r, t, close);
    }
  }

  // ---------------------------------------------------------------- trees
  const T = list.tree; const n = T.count; const xy = T.attrs.xy.array; const tid = T.attrs.id.array; const tree = new Float32Array(n * 4); const look = new Uint8Array(n * 4); const dist = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = dice(i + 9); const size = tid[i * 4] / 255; const kind = tid[i * 4 + 1];
    tree[i * 4] = xy[i * 2]; tree[i * 4 + 1] = xy[i * 2 + 1]; tree[i * 4 + 2] = r() * 6.283; tree[i * 4 + 3] = kind === 3 ? 8.5 + size * 5.5 : 4.2 + size * 7.2; // height in metres
    look[i * 4] = kind; look[i * 4 + 1] = r() * 255; look[i * 4 + 2] = tid[i * 4 + 3]; look[i * 4 + 3] = r() * 255; dist[i] = tid[i * 4 + 2];
    if (((look[i * 4 + 1] / 255) * 57.3) % 1 > 0.96 && Math.hypot(tree[i * 4], tree[i * 4 + 1]) < 80) look[i * 4 + 1] ^= 3; // near the orange counter nothing else is in flower
  }

  // The few round the shop are seen from close by; the rest stand together by their distance from the flight and by where they are, so what is behind the camera is never drawn.
  const groves = new Map(); const close = small ? 11 : 20; const mid = small ? 36 : 84; const CELL = [1e6, small ? 220 : 150, 700, 1500]; // the first two in steps of 12 m
  for (let i = 0; i < n; i++) {
    const kind = look[i * 4]; const d = dist[i]; const x = tree[i * 4]; const y = tree[i * 4 + 1]; const here = Math.hypot(x + 12, y + 10); const level = here < (small ? 45 : 75) ? 0 : d < close ? 1 : d < mid ? 2 : 3; if (small && d >= 48 && i % 3) continue;
    const key = [kind, level, Math.round(x / CELL[level]), Math.round(y / CELL[level])].join(); if (!groves.has(key)) groves.set(key, { kind, level, list: [] }); groves.get(key).list.push(i);
  }
  const wood = [...groves.values()].map(({ kind, level, list }) => {
    const at = new Float32Array(list.length * 4); const own = new Uint8Array(list.length * 4); const lo = [1e9, 1e9]; const hi = [-1e9, -1e9];
    list.forEach((i, k) => { at.set(tree.subarray(i * 4, i * 4 + 4), k * 4); own.set(look.subarray(i * 4, i * 4 + 4), k * 4); for (const q of [0, 1]) { lo[q] = Math.min(lo[q], tree[i * 4 + q]); hi[q] = Math.max(hi[q], tree[i * 4 + q]); } });
    return { kind, level, count: list.length, attrs: { at: { array: at, size: 4 }, look: { array: own, size: 4, norm: true } }, middle: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 8], reach: Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2 + 24 };
  });

  // ---------------------------------------------------------------- tracks as ribbons, with their length in metres
  const R = list.rail.attrs.xy.array; const tp = []; const tu = []; const ti = []; let at = 0;
  for (const [t, m] of head.rails.entries()) {
    let s = 0; const base = tp.length / 3; const z = 0.12 + own(t, 0.05); // at the switches one ribbon lies over the other
    for (let k = 0; k < m; k++) {
      const g = (j) => { const c = at + Math.min(m - 1, Math.max(0, j)); return [R[c * 2], R[c * 2 + 1]]; };
      const [x, y] = g(k); const a = g(k - 1); const b = g(k + 1); const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const nx = (-(b[1] - a[1]) / l) * 1.45; const ny = ((b[0] - a[0]) / l) * 1.45;
      if (k) s += Math.hypot(x - g(k - 1)[0], y - g(k - 1)[1]);
      tp.push(x - nx, y - ny, z, x + nx, y + ny, z); tu.push(-1, s, 1, s);
      if (k) { const v = base + k * 2; ti.push(v - 2, v, v + 1, v - 2, v + 1, v - 1); }
    }
    at += m;
  }

  // the platforms stand there already, with edge and yellow line (blender/landmark.py): a second floor in the same plane would flicker
  const { id } = list.ground.attrs; list.ground.index = list.ground.index.filter((_, i, all) => id.array[all[i - (i % 3)] * id.size] !== 10);
  const keep = { ground: list.ground, near: near.done('near'), far: far.done('far') };
  keep.rail = { name: 'rail', kind: 'mesh', attrs: { position: { array: new Float32Array(tp), size: 3 }, uv: { array: new Float32Array(tu), size: 2 } }, index: new Uint32Array(ti) };
  keep.tree = { name: 'tree', kind: 'list', count: n, pieces: wood };
  keep.tank = { name: 'tank', kind: 'list', count: tanks.length / 4, attrs: { at: { array: new Float32Array(tanks), size: 4 } } };
  keep.route = list.route;
  head.m = Object.values(keep);
}
