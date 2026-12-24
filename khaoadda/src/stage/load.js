import {
  BufferAttribute, BufferGeometry, LinearFilter, LinearMipmapLinearFilter,
  ClampToEdgeWrapping, RedFormat, RepeatWrapping, Sphere, SRGBColorSpace, NoColorSpace, Texture, Vector3,
} from 'three';
import Unpack from './unpack.worker.js?worker&inline';

const url = (file) => new URL(`${import.meta.env.BASE_URL}a/${file}${__ART__}`, document.baseURI).href;

// How long to wait before asking again when the line drops, in seconds. Before the first picture there is
// little patience (photographs take over); after it there is a lot: this shop is next to a railway line.
let waits = [0.6, 2];
export const patient = () => { waits = [1, 3, 8, 20, 40]; };
const pause = (s) => new Promise((ok) => { setTimeout(ok, s * 1000); addEventListener('online', ok, { once: true }); });

/** A file of the 3D set: already on its way if index.html asked for it, otherwise from now. */
async function file(name, read) {
  const files = window.opening?.files;
  let early = files?.[name];
  if (early) delete files[name];
  for (let i = 0; ; i++) {
    try {
      const asked = early ?? fetch(url(name));
      early = null;
      const res = await asked;
      if (!res.ok) throw new Error(res.status);
      return await res[read]();
    } catch (e) {
      if (i === waits.length) throw new Error(`${name}: ${e.message}`);
      await pause(waits[i]);
    }
  }
}

/** Pictures as they are in the file: nothing about their colours may be changed on the way. */
const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

/** Whatever is heavy work and needs no page is done by a worker. */
let worker;
let next = 0;
const waiting = new Map();

function ask(what, move) {
  if (!worker) {
    worker = new Unpack();
    worker.onmessage = ({ data }) => {
      const { done, fail } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) fail(new Error(data.error));
      else done(data.head ?? data.pair);
    };
  }
  return new Promise((done, fail) => {
    const id = next++;
    waiting.set(id, { done, fail });
    worker.postMessage({ id, ...what }, move);
  });
}

/** A geometry pack. how: what else to do with it while unpacking (see `open` in unpack.worker.js). */
export async function pack(name, small, how) {
  const data = await file(`${name}.bin`, 'arrayBuffer');
  return ask({ data, small, how }, [data]);
}

/** Once it is on the graphics chip nobody needs its numbers here any more. (If the browser takes the picture away, the page begins again: see live.js.) */
function forget() { this.array = null; }

/** From what the worker sends. once: it is only drawn, never read again. (That is why it comes with its middle and its reach.) */
export function geometry(m, once = false) {
  const g = new BufferGeometry();
  for (const key in m.attrs) {
    const { array, size, norm } = m.attrs[key];
    g.setAttribute(key, new BufferAttribute(array, size, norm));
  }
  if (m.index) g.setIndex(new BufferAttribute(m.index, 1));
  if (m.middle) g.boundingSphere = new Sphere(new Vector3(...m.middle), m.reach);
  if (once) for (const a of [...Object.values(g.attributes), g.index]) a?.onUpload(forget);
  return g;
}

/** A picture, and the same one at a quarter of its size. */
async function pair(blob) {
  try { return await ask({ blob, how: RAW }); } catch { /* a browser whose worker can't do that */ }
  const image = await createImageBitmap(blob, RAW); const c = Object.assign(document.createElement('canvas'), { width: image.width >> 2, height: image.height >> 2 });
  c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
  return [image, c];
}

/** Images are decoded off-thread, then uploaded one per frame by the stage. */
export class Textures {
  constructor(renderer, small) {
    this.renderer = renderer;
    this.small = small;
    this.queue = [];
    this.bytes = 0;
    this.aniso = Math.min(small ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  }

  /**
   * half: a half-size version exists for phones.
   * light: baked light. Shadows need every pixel of its strength, but nobody can see fine detail in its colour. So the
   * card keeps one byte per pixel (the red part) and a quarter-size picture of the colour, `tint`: less than a third of
   * the memory, and that much less to send while the page is scrolling. `lit()` in glsl.js puts the two together again.
   * (Not for metal: a thin polished lip is all colour.)
   */
  async get(name, { half = false, light = false, ...how } = {}) {
    const blob = await file(`${name}${half && this.small ? '.m' : ''}.webp`, 'blob'); const [image, less] = light ? await pair(blob) : [await createImageBitmap(blob, RAW)];
    const all = [];
    const t = this.texture(image, how);
    if (light) {
      t.format = RedFormat;
      t.colorSpace = NoColorSpace;
      all.push(t.tint = this.texture(less, how));
    }
    all.push(t);
    for (const { image: { width, height }, format, generateMipmaps } of all) this.bytes += width * height * (format === RedFormat ? 1 : 4) * (generateMipmaps ? 4 / 3 : 1);
    await new Promise((ok) => this.queue.push({ all, ok }));
    return t;
  }

  /** Something made here: it waits for its turn like everything else. */
  send(t) {
    const { width, height, depth = 1 } = t.image; this.bytes += width * height * depth * 4 * (t.generateMipmaps ? 4 / 3 : 1);
    return new Promise((ok) => this.queue.push({ all: [t], ok }));
  }

  /** Only the picture, for whoever wants to cut it up. */
  async picture(name) { return createImageBitmap(await file(`${name}${this.small ? '.m' : ''}.webp`, 'blob'), RAW); }

  texture(image, { srgb = true, repeat = false, aniso = false, mips = true }) {
    const t = new Texture(image);
    t.flipY = false;
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.generateMipmaps = mips;
    t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter;
    t.magFilter = LinearFilter;
    t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
    if (aniso) t.anisotropy = this.aniso;
    t.needsUpdate = true;
    return t;
  }

  /** Upload at most one image per call. Returns true if it did work. */
  step() {
    const job = this.queue.shift();
    if (!job) return false;
    for (const t of job.all) { this.renderer.initTexture(t); t.image.close?.(); if (t.image.data) t.image.data = null; } // it is over there now
    job.ok();
    return true;
  }
}
