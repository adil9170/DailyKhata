// Gunzips a .bin pack and undoes the delta / byte-plane coding.
// Runs off the main thread so scrolling never waits for geometry.

const SIGNED = { i16: 0x8000, i8: 0x80 };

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

async function open(data) {
  const raw = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(raw);
  const headLength = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, headLength)));
  const src = new Uint8Array(raw, 8 + headLength);
  const move = [];
  for (const m of head.m) {
    m.attrs = {};
    for (const key in m.a) {
      m.attrs[key] = readAttr(m.a[key], m.count, src);
      move.push(m.attrs[key].array.buffer);
    }
    delete m.a;
    if (m.i) {
      const wide = m.i.w === 32;
      const out = wide ? new Uint32Array(m.i.n) : new Uint16Array(m.i.n);
      planes(src, m.i.o, m.i.n, 1, wide ? 4 : 2, out, 1, (v) => v);
      m.index = out;
      delete m.i;
      move.push(out.buffer);
    }
  }
  return [head, move];
}

self.onmessage = async ({ data: { id, data } }) => {
  try {
    const [head, move] = await open(data);
    self.postMessage({ id, head }, move);
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
