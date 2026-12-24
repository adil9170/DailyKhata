// Gunzips a .bin pack and turns it back into geometry. Runs off the main thread, so scrolling
// never waits for it. Most surfaces travel as grids: every value is predicted from its three
// neighbours and only the difference is stored. Corners, normals and texture coordinates follow
// from the grid and are worked out here instead of being sent.

import { raise } from '../wadala/raise.js';
import { block } from '../wadala/block.js';
import { pieces } from '../wadala/pieces.js';

const SIGNED = { i16: 0x8000, i8: 0x80 };

// ------------------------------------------------------------------ lists of numbers
function planes(src, at, count, comps, bytes, out, stride, toValue) {
  const mask = bytes === 4 ? 0xffffffff : (1 << (bytes * 8)) - 1;
  for (let c = 0; c < comps; c++) {
    const base = at + c * bytes * count;
    let acc = 0;
    for (let i = 0; i < count; i++) {
      let d = src[base + i];
      if (bytes > 1) d |= src[base + count + i] << 8;
      if (bytes > 2) d |= (src[base + 2 * count + i] << 16) | (src[base + 3 * count + i] << 24);
      acc = (acc + d) & mask;
      out[i * stride + c] = toValue(acc, c);
    }
  }
}

function readAttr(a, count, src) {
  const signed = (v, half) => (v >= half ? v - half * 2 : v);
  switch (a.t) {
    case 'i16': {
      const out = new Float32Array(count * a.n);
      planes(src, a.o, count, a.n, 2, out, a.n, (v, c) => (signed(v, SIGNED.i16) / 32767) * a.h[c] + a.c[c]);
      return { array: out, size: a.n, norm: false };
    }
    case 'i8': {
      const out = new Int8Array(count * 4);
      planes(src, a.o, count, a.n, 1, out, 4, (v) => signed(v, SIGNED.i8));
      return { array: out, size: 4, norm: true };
    }
    case 'u16': {
      const out = new Uint16Array(count * a.n);
      planes(src, a.o, count, a.n, 2, out, a.n, (v) => v);
      return { array: out, size: a.n, norm: true };
    }
    case 'u8':
    case 'u8i': {
      const out = new Uint8Array(count * 4);
      planes(src, a.o, count, a.n, 1, out, 4, (v) => v);
      return { array: out, size: 4, norm: a.t === 'u8' };
    }
    default: {
      const out = new Float32Array(src.slice(a.o, a.o + count * a.n * 4).buffer);
      return { array: out, size: a.n, norm: false };
    }
  }
}

// ------------------------------------------------------------------ grids
/** tiles x h x w values of each component, predicted from left + up - upleft. */
function smoothPlanes(src, offsets, tiles, h, w, out = new Int32Array(tiles * h * w * offsets.length)) {
  const n = tiles * h * w;
  const comps = offsets.length;
  offsets.forEach(([at, wide], c) => {
    let i = 0;
    for (let t = 0; t < tiles; t++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      let z = src[at + i];
      if (wide) z |= src[at + n + i] << 8;
      const k = i * comps + c;
      const left = x ? out[k - comps] : 0;
      const up = y ? out[k - w * comps] : 0;
      const guess = x && y ? left + up - out[k - (w + 1) * comps] : left + up;
      out[k] = ((z >>> 1) ^ -(z & 1)) + guess;
    }
  });
  return out;
}

const bit = (src, at, i) => (src[at + (i >> 3)] >> (i & 7)) & 1;

/** Values of a grid, thinned out by `step` for phones. */
function values(src, g, tiles, h, w, step = 1) {
  const q = smoothPlanes(src, g.o, tiles, h, w);
  const pick = (n) => { const p = []; for (let i = 0; i < n - 1; i += step) p.push(i); p.push(n - 1); return p; };
  const rows = pick(h); const cols = pick(w);
  const out = new Float32Array(tiles * rows.length * cols.length * g.n);
  let o = 0;
  for (let t = 0; t < tiles; t++) for (const y of rows) for (const x of cols) {
    const k = ((t * h + y) * w + x) * g.n;
    for (let c = 0; c < g.n; c++) out[o++] = q[k + c] * g.k[c] + g.lo[c];
  }
  return { array: out, rows, cols };
}

/** Smooth normals of a grid of points, as bytes. */
function normals(P, h, w, flip, out = new Int8Array(h * w * 4), at = 0) {
  const s = flip ? -127 : 127;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const l = (x ? i - 1 : i) * 3; const r = (x < w - 1 ? i + 1 : i) * 3;
    const u = (y ? i - w : i) * 3; const d = (y < h - 1 ? i + w : i) * 3;
    const ax = P[r] - P[l]; const ay = P[r + 1] - P[l + 1]; const az = P[r + 2] - P[l + 2];
    const bx = P[d] - P[u]; const by = P[d + 1] - P[u + 1]; const bz = P[d + 2] - P[u + 2];
    const nx = ay * bz - az * by; const ny = az * bx - ax * bz; const nz = ax * by - ay * bx;
    const k = s / (Math.hypot(nx, ny, nz) || 1);
    const o = (at + i) * 4;
    out[o] = nx * k; out[o + 1] = ny * k; out[o + 2] = nz * k;
  }
  return out;
}

/** Two triangles a cell. On a closed loaf the diagonals run along the rim, so its edge never shows teeth. */
function triangles(h, w, { octa, flip, hidden, base = 0, into = [] }) {
  const c = (h - 1) / 2;
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = y * w + x; const b = a + 1; const e = b + w; const f = a + w;
    if (hidden?.(a, b, e, f)) continue;
    const t = octa && (y + 0.5 - c) * (x + 0.5 - c) > 0 ? [a, b, f, b, e, f] : [a, b, e, a, e, f];
    for (let i = 0; i < 6; i += 3) into.push(base + t[i], base + t[i + (flip ? 2 : 1)], base + t[i + (flip ? 1 : 2)]);
  }
  return into;
}

const indexed = (list, count) => (count > 65535 ? new Uint32Array(list) : new Uint16Array(list));

function grid(m, src, small) {
  const [h0, w0] = m.grid;
  const { array: P, rows, cols } = values(src, m.p, 1, h0, w0, small && h0 > 100 ? 2 : 1);
  const h = rows.length; const w = cols.length;
  const uv = new Float32Array(h * w * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    uv[(y * w + x) * 2] = m.u ? m.u[cols[x]] : cols[x] / (w0 - 1);
    uv[(y * w + x) * 2 + 1] = m.v ? m.v[rows[y]] : rows[y] / (h0 - 1);
  }
  const out = (i) => !bit(src, m.mask, rows[(i / w) | 0] * w0 + cols[i % w]);
  const hidden = m.mask === undefined ? null : (a, b, c, d) => out(a) || out(b) || out(c) || out(d);
  m.attrs = {
    position: { array: P, size: 3 }, uv: { array: uv, size: 2 },
    normal: { array: normals(P, h, w, m.flip), size: 4, norm: true },
  };
  m.index = indexed(triangles(h, w, { octa: m.tri === 'octa', flip: m.flip, hidden }), h * w);
}

/** Chickpeas: seven sculpted ones, placed by a list, each with its own light. */
function peas(m, src, small) {
  const n = 17; const step = small ? 2 : 1;
  const shape = values(src, m.shape, 7, n, n, step).array;
  const k = (n - 1) / step + 1; const kk = k * k; const count = m.count * kk;
  const look = smoothPlanes(src, m.v, m.count, n, n);
  const position = new Float32Array(count * 3); const uv = new Float32Array(count * 2);
  const normal = new Int8Array(count * 4); const rot = new Int8Array(count * 4);
  const tone = new Uint8Array(count * 4); const l0 = new Uint8Array(count * 4); const l1 = new Uint8Array(count * 4);
  const own = shape.slice(0, kk * 3 * 7); const flat = new Int8Array(kk * 4 * 7);
  for (let s = 0; s < 7; s++) normals(own.subarray(s * kk * 3, (s + 1) * kk * 3), k, k, m.flip, flat, s * kk);
  const index = [];
  m.list.forEach(([s, x, y, z, qx, qy, qz, qw, r, tr, tg, tb], i) => {
    const turn = (v, o, scale, dx, dy, dz) => {
      const ax = v[0]; const ay = v[1]; const az = v[2];
      const tx = 2 * (qy * az - qz * ay); const ty = 2 * (qz * ax - qx * az); const tz = 2 * (qx * ay - qy * ax);
      o[0] = (ax + qw * tx + qy * tz - qz * ty) * scale + dx;
      o[1] = (ay + qw * ty + qz * tx - qx * tz) * scale + dy;
      o[2] = (az + qw * tz + qx * ty - qy * tx) * scale + dz;
    };
    for (let j = 0; j < kk; j++) {
      const a = i * kk + j; const g = (i * n * n + ((j / k) | 0) * step * n + (j % k) * step) * 7;
      turn(own.subarray((s * kk + j) * 3), position.subarray(a * 3), r, x, y, z);
      turn(flat.subarray((s * kk + j) * 4), normal.subarray(a * 4), 1, 0, 0, 0);
      uv[a * 2] = ((s % 4) + 0.03 + (0.94 * (j % k)) / (k - 1)) / 4;
      uv[a * 2 + 1] = ((s >> 2) + 0.03 + (0.94 * ((j / k) | 0)) / (k - 1)) / 2;
      rot.set([qx * 127, qy * 127, qz * 127, qw * 127], a * 4);
      for (let c = 0; c < 3; c++) { l0[a * 4 + c] = look[g + c]; l1[a * 4 + c] = look[g + 3 + c]; }
      tone.set([(tr / 1.1) * 255, (tg / 1.1) * 255, (tb / 1.1) * 255, look[g + 6]], a * 4);
    }
    const under = (p) => bit(src, m.hid, i * n * n + ((p / k) | 0) * step * n + (p % k) * step);
    triangles(k, k, { octa: true, flip: m.flip, base: i * kk, into: index, hidden: (a, b, c, d) => under(a) && under(b) && under(c) && under(d) });
  });
  const u8 = (array) => ({ array, size: 4, norm: true });
  m.attrs = { position: { array: position, size: 3 }, uv: { array: uv, size: 2 }, normal: u8(normal), rot: u8(rot), tone: u8(tone), l0: u8(l0), l1: u8(l1) };
  m.index = indexed(index, count);
  delete m.list;
}

/** Onion rings and the lemon: several small grids that share one drawing. */
function patches(list, src, small) {
  const position = []; const uv = []; const normal = []; const index = [];
  for (const m of list) {
    const [h, w] = m.grid; const step = small ? 2 : 1;
    const p = values(src, m.p, 1, h, w, step); const base = position.length / 3;
    for (const v of p.array) position.push(v);
    for (const v of values(src, m.t, 1, h, w, step).array) uv.push(v);
    const n = values(src, m.n, 1, h, w, step).array;
    for (let i = 0; i < n.length; i += 3) normal.push(n[i] * 127, n[i + 1] * 127, n[i + 2] * 127, 0);
    triangles(p.rows.length, p.cols.length, { flip: m.flip, base, into: index });
  }
  return {
    name: 'garnish', kind: 'garnish', index: indexed(index, position.length / 3),
    attrs: { position: { array: new Float32Array(position), size: 3 }, uv: { array: new Float32Array(uv), size: 2 }, normal: { array: new Int8Array(normal), size: 4, norm: true } },
  };
}

/** The same thing for a look from far away: corners closer together than `cell` become one, and what is smaller disappears. */
function coarser(m, cell) {
  const P = m.attrs.position.array; const N = m.attrs.normal.array; const kind = m.attrs.id.array; const spots = new Map(); const corners = new Map(); const spot = new Int32Array(m.count); const corner = new Int32Array(m.count); const mid = []; const first = [];
  const at = (x) => Math.floor(x / cell) + 4096; const side = (i) => Math.round(N[i * 4] / 127) * 9 + Math.round(N[i * 4 + 1] / 127) * 3 + Math.round(N[i * 4 + 2] / 127) + 13;
  for (let i = 0; i < m.count; i++) {
    const k = (at(P[i * 3]) * 8192 + at(P[i * 3 + 1])) * 8192 + at(P[i * 3 + 2]); let s = spots.get(k); if (s === undefined) { s = mid.length; spots.set(k, s); mid.push([0, 0, 0, 0]); } spot[i] = s; const c = mid[s]; for (let q = 0; q < 3; q++) c[q] += P[i * 3 + q]; c[3]++;
    const own = (s * 32 + side(i)) * 32 + kind[i * 4]; let o = corners.get(own); if (o === undefined) { o = first.length; corners.set(own, o); first.push(i); } corner[i] = o;
  }
  const n = first.length; const attrs = {}; for (const key in m.attrs) { const a = m.attrs[key]; const array = new a.array.constructor(n * a.size); first.forEach((i, o) => { for (let q = 0; q < a.size; q++) array[o * a.size + q] = key === 'position' ? mid[spot[i]][q] / mid[spot[i]][3] : a.array[i * a.size + q]; }); attrs[key] = { ...a, array }; }
  const index = []; const seen = new Set();
  for (let i = 0; i < m.index.length; i += 3) {
    const [a, b, c] = [m.index[i], m.index[i + 1], m.index[i + 2]]; const [x, y, z] = [spot[a], spot[b], spot[c]]; if (x === y || y === z || z === x) continue;
    const [p, q, r] = [corner[a], corner[b], corner[c]]; const turn = p < q && p < r ? [p, q, r] : q < r ? [q, r, p] : [r, p, q]; const k = (turn[0] * 65536 + turn[1]) * 65536 + turn[2]; if (seen.has(k)) continue; seen.add(k); index.push(p, q, r);
  }
  return { cell, attrs, count: n, index: indexed(index, n) };
}

/** The ball a shape fits into: its middle, and how far it reaches from there. */
function ball(m) {
  const { array: P } = m.attrs.position; const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; let r = 0;
  for (let i = 0; i < P.length; i++) { const q = i % 3; if (P[i] < lo[q]) lo[q] = P[i]; if (P[i] > hi[q]) hi[q] = P[i]; }
  const [x, y, z] = lo.map((v, q) => (v + hi[q]) / 2);
  for (let i = 0; i < P.length; i += 3) r = Math.max(r, (P[i] - x) ** 2 + (P[i + 1] - y) ** 2 + (P[i + 2] - z) ** 2);
  m.middle = [x, y, z]; m.reach = Math.sqrt(r);
}

// ------------------------------------------------------------------ one file
/** cut: which parts to hand over in pieces, and how large. far: every part also as a few boxes, for a look from three streets away. */
async function open(data, small, { cut = {}, far = false } = {}) {
  const raw = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(raw);
  if (view.getUint32(0, false) !== 0x4b414231) throw new Error('bad pack');
  const headLength = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, headLength)));
  const src = new Uint8Array(raw, 8 + headLength);
  for (const m of head.m) {
    if (m.a) {
      m.attrs = {};
      for (const key in m.a) m.attrs[key] = readAttr(m.a[key], m.count, src);
      delete m.a;
    }
    if (m.i) {
      const wide = m.i.w === 32;
      const out = wide ? new Uint32Array(m.i.n) : new Uint16Array(m.i.n);
      planes(src, m.i.o, m.i.n, 1, wide ? 4 : 2, out, 1, (v) => v);
      m.index = out;
      delete m.i;
    }
    if (m.kind === 'chick') peas(m, src, small);
    else if (m.kind === 'anim') m.pose = values(src, m.v, 1, m.frames, m.objects * 7).array;
    else if (m.grid && m.kind !== 'patch') grid(m, src, small);
    if (m.name === 'shop') m.far = [0.07, 0.2, 0.6].map((cell) => coarser(m, cell)); else if (far) m.far = [block(m)];
  }
  const loose = head.m.filter((m) => m.kind === 'patch');
  if (loose.length) head.m = [...head.m.filter((m) => m.kind !== 'patch'), patches(loose, src, small)];
  if (head.rails) raise(head, small); // the map of the neighbourhood: put its houses up
  for (const m of head.m) if (cut[m.name]) { m.pieces = pieces(m, cut[m.name]); delete m.attrs; delete m.index; }
  const move = [];
  for (const m of head.m.flatMap((one) => [one, ...(one.far ?? []), ...(one.pieces ?? [])])) {
    if (m.attrs?.position?.size === 3 && !m.middle) ball(m);
    for (const key in m.attrs) move.push(m.attrs[key].array.buffer);
    if (m.index) move.push(m.index.buffer);
    if (m.pose?.buffer) move.push(m.pose.buffer);
  }
  return [head, move];
}

/** A picture, and the same one at a quarter of its size: on the page itself the browser would make everybody wait for it. */
async function pair(blob, raw) {
  const image = await createImageBitmap(blob, raw); const [w, h] = [image.width >> 2, image.height >> 2];
  const less = await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium', ...raw });
  if (less.width !== w) throw new Error('This browser does not resize on the way.');
  return [image, less];
}

self.onmessage = async ({ data: { id, data, small, how, blob } }) => {
  try {
    if (blob) { const two = await pair(blob, how); self.postMessage({ id, pair: two }, two); return; }
    const [head, move] = await open(data, small, how);
    self.postMessage({ id, head }, move);
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
