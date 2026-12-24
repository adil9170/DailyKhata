// Close by, a car has mirrors and a driver's window; from three streets away it is a bonnet, a roof and a glint. A few boxes will do, in the colours
// of the real thing as they run together at that distance: from above, from the front, from the side, every storey of it for itself.
export function block({ name: kind, attrs, index }) {
  const src = attrs.position.array; const ink = attrs.color.array; const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < src.length; i++) { lo[i % 3] = Math.min(lo[i % 3], src[i]); hi[i % 3] = Math.max(hi[i % 3], src[i]); }
  const H = hi[2] - lo[2]; const L = hi[0] - lo[0]; const w = (hi[1] - lo[1]) / 2; const long = !['taxi', 'white', 'silver', 'red', 'van', 'bike'].includes(kind); const faces = [];
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]; const [ax, ay, az, bx, by, bz] = [src[j] - src[i], src[j + 1] - src[i + 1], src[j + 2] - src[i + 2], src[k] - src[i], src[k + 1] - src[i + 1], src[k + 2] - src[i + 2]];
    const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; const l = Math.hypot(...n); if (l) faces.push({ n, l, z: (src[i + 2] + src[j + 2] + src[k + 2]) / 3, c: (i / 3) * 4 });
  }
  // What one side of one storey looks like: the colour that covers most of it, so that a taxi keeps its black bonnet and every car its dark glass,
  // and the way it leans, so that a windscreen goes on showing the sky and not the bright horizon.
  // Only along trains and buses the many small windows run together with the paint; from the front they are one big windscreen.
  const tone = (N, z0, z1) => {
    const coats = {}; const mix = { seen: 0, sum: [0, 0, 0], way: [0, 0, 0] };
    for (const { n, l, z, c } of faces) {
      const seen = n[0] * N[0] + n[1] * N[1] + n[2] * N[2]; if (seen < l * 0.45 || z < z0 || z > z1) continue;
      const coat = (coats[ink.subarray(c, c + 4).join()] ??= { seen: 0, way: [0, 0, 0] }); coat.seen += seen; mix.seen += seen;
      for (let q = 0; q < 3; q++) { mix.sum[q] += (ink[c + q] / 255) ** 2.2 * seen; mix.way[q] += n[q]; coat.way[q] += n[q]; }
    }
    if (!mix.seen) return null;
    const most = Object.keys(coats).reduce((p, q) => (coats[q].seen > coats[p].seen ? q : p)); const run = long && !N[0]; const { way } = run ? mix : coats[most]; const l = Math.hypot(...way); const col = most.split(',').map(Number);
    return { col: run ? [...mix.sum.map((q) => Math.round((q / mix.seen) ** (1 / 2.2) * 255)), col[3]] : col, way: way.map((q) => (q / l) * 127) };
  };
  const p = []; const n = []; const c = []; const idx = []; const SIDES = [[[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[3, 0, 4, 7], [-1, 0, 0]]];
  const box = (x0, x1, w, z0, z1, inset = 0) => {
    const q = [[x0, -w, z0], [x1, -w, z0], [x1, w, z0], [x0, w, z0], [x0 + inset, -w + inset * 0.3, z1], [x1 - inset, -w + inset * 0.3, z1], [x1 - inset, w - inset * 0.3, z1], [x0 + inset, w - inset * 0.3, z1]];
    for (const [f, N] of SIDES) { const o = p.length / 3; const own = N[2] ? tone(N, z1 - H * (long ? 0.4 : 0.2), z1 + 0.05) : tone(N, z0 - 0.05, z1 + 0.05); const { col } = own ?? tone([0, 1, 0], z0, z1) ?? { col: [90, 90, 90, 0] }; const way = own?.way ?? N.map((q) => q * 127); for (const k of f) { p.push(...q[k]); n.push(...way, 110); c.push(...col); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  };
  const z = (k) => lo[2] + H * k;
  if (long) { box(lo[0], hi[0], w, z(0.08), z(0.47)); box(lo[0] + 0.05, hi[0] - 0.05, w - 0.03, z(0.47), z(0.74)); box(lo[0], hi[0], w, z(0.74), hi[2], 0.18); }
  else if (kind === 'bike') { box(lo[0], hi[0], 0.13, 0.05, 0.82); box(-0.45, 0.15, 0.22, 0.8, 1.55, 0.1); }
  else { const full = kind === 'van'; box(lo[0], hi[0], w, z(0.13), z(0.6)); box(lo[0] + L * (full ? 0.02 : 0.1), hi[0] - L * (full ? 0.08 : 0.24), w - 0.06, z(0.6), hi[2], full ? 0.16 : 0.34); }
  return {
    half: [L / 2 - 0.14, kind === 'bike' ? 0.16 : w - 0.1], index: new Uint16Array(idx),
    attrs: { position: { array: new Float32Array(p), size: 3 }, normal: { array: new Int8Array(n), size: 4, norm: true }, color: { array: new Uint8Array(c), size: 4, norm: true } },
  };
}
