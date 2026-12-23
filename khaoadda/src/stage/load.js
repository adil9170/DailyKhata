import {
  BufferAttribute, BufferGeometry, LinearFilter, LinearMipmapLinearFilter,
  ClampToEdgeWrapping, RepeatWrapping, SRGBColorSpace, NoColorSpace, Texture,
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

/** Geometry packs, decoded in a worker. */
let worker;
let next = 0;
const waiting = new Map();

export function pack(name) {
  if (!worker) {
    worker = new Unpack();
    worker.onmessage = ({ data }) => {
      const { done, fail } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) fail(new Error(data.error));
      else done(data.head);
    };
  }
  return new Promise((done, fail) => {
    const id = next++;
    waiting.set(id, { done, fail });
    file(`${name}.bin`, 'arrayBuffer').then((data) => worker.postMessage({ id, data }, [data]), fail);
  });
}

export function geometry(m) {
  const g = new BufferGeometry();
  for (const key in m.attrs) {
    const { array, size, norm } = m.attrs[key];
    g.setAttribute(key, new BufferAttribute(array, size, norm));
  }
  if (m.index) g.setIndex(new BufferAttribute(m.index, 1));
  return g;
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

  /** half: a half-size version exists for phones. */
  async get(name, { srgb = true, half = false, repeat = false, aniso = false, mips = true } = {}) {
    const image = await createImageBitmap(await file(`${name}${half && this.small ? '.m' : ''}.webp`, 'blob'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new Texture(image);
    t.flipY = false;
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.generateMipmaps = mips;
    t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter;
    t.magFilter = LinearFilter;
    t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
    if (aniso) t.anisotropy = this.aniso;
    t.needsUpdate = true;
    this.bytes += image.width * image.height * 4 * (mips ? 4 / 3 : 1);
    await new Promise((ok) => this.queue.push({ t, ok }));
    return t;
  }

  /** Upload at most one image per call. Returns true if it did work. */
  step() {
    const job = this.queue.shift();
    if (!job) return false;
    this.renderer.initTexture(job.t);
    job.t.image.close?.();
    job.ok();
    return true;
  }
}
