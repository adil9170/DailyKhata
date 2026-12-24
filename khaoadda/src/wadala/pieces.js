// Work for the worker (stage/unpack.worker.js). What reaches from one end of Wadala to the other is cut up here: so only what is in
// view gets drawn, and the graphics chip can be handed one piece after the other.

/** One wide surface as a chessboard of small ones, each complete in itself. size: the side of a field, in metres. */
export function pieces({ attrs, index }, size) {
  const P = attrs.position.array; const n = index.length / 3; const board = new Map();
  for (let t = 0; t < n; t++) { // a triangle belongs where its first corner lies
    const a = index[t * 3] * 3; const k = (Math.floor(P[a] / size) + 128) * 256 + Math.floor(P[a + 1] / size) + 128;
    let f = board.get(k); if (!f) board.set(k, (f = [])); f.push(t);
  }
  const at = new Int32Array(P.length / 3).fill(-1); // where a corner has gone in the piece at hand
  return [...board.values()].map((tris) => {
    const own = []; const idx = new Uint32Array(tris.length * 3); let o = 0;
    for (const t of tris) for (let j = 0; j < 3; j++) { const i = index[t * 3 + j]; if (at[i] < 0) { at[i] = own.length; own.push(i); } idx[o++] = at[i]; }
    const cut = {}; const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9];
    for (const key in attrs) { const { array, size: k, norm } = attrs[key]; const part = new array.constructor(own.length * k); own.forEach((i, v) => { for (let q = 0; q < k; q++) part[v * k + q] = array[i * k + q]; }); cut[key] = { array: part, size: k, norm }; }
    for (const i of own) { at[i] = -1; for (let q = 0; q < 3; q++) { const x = P[i * 3 + q]; if (x < lo[q]) lo[q] = x; if (x > hi[q]) hi[q] = x; } }
    return { count: own.length, attrs: cut, index: own.length < 65536 ? new Uint16Array(idx) : idx, middle: lo.map((x, q) => (x + hi[q]) / 2), reach: Math.hypot(...lo.map((x, q) => hi[q] - x)) / 2 };
  });
}
