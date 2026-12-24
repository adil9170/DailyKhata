// Nothing may hold up the picture. Whatever the graphics chip meets for the first time costs a moment: a shader it has to build, a shape
// that has to be sent over. So all of that happens beforehand, long before anything comes on stage, and in portions: a small one with every picture.
import { DepthTexture, LessEqualCompare, LinearFilter, Mesh, NearestFilter, UnsignedIntType, WebGLRenderTarget } from 'three';

/** For long work in small steps: `await rest()` lets the page have its turn whenever more than a few milliseconds have gone by. */
export function breather(ms = 4) {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < ms) return;
    await new Promise((ok) => { setTimeout(ok); });
    since = performance.now();
  };
}

/** What the sun sees: a picture of depths. */
export function shadowMap(w, h) {
  const t = new WebGLRenderTarget(w, h, { depthTexture: new DepthTexture(w, h, UnsignedIntType), minFilter: NearestFilter, magFilter: NearestFilter });
  Object.assign(t.depthTexture, { compareFunction: LessEqualCompare, minFilter: LinearFilter, magFilter: LinearFilter });
  return t;
}

/** The same shape in the same paint, for a rehearsal: what stands on stage is left alone. */
export const twin = (geometry, material) => Object.assign(new Mesh(geometry, material), { frustumCulled: false, matrixAutoUpdate: false, matrixWorldAutoUpdate: false });

/** Shares things out: so many bytes, two new materials and eighty things at a time. */
export function portions(things, bytes = 2.5e6) {
  const sent = new Set(); const known = new Set(); const all = []; let now; let room = 0; let fresh = 0;
  for (const thing of things) {
    const { geometry: { attributes, index }, material } = thing; let size = 0;
    for (const a of [...Object.values(attributes), index]) { const { array } = a?.data ?? a ?? {}; if (array && !sent.has(array)) { sent.add(array); size += array.byteLength; } }
    const other = +!known.has(material); known.add(material);
    if (!now || size > room || other > fresh || now.length === 80) { all.push(now = []); room = bytes; fresh = 2; }
    now.push(thing); room -= size; fresh -= other;
  }
  return all;
}
