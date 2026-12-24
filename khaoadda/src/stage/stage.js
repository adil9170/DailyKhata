// Renderer, loading order, scroll-driven scene graph and frame pacing.
import {
  Color, DataTexture, LinearSRGBColorSpace, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Scene,
  Vector2, Vector3, WebGLRenderTarget, WebGLRenderer,
} from 'three';
import { PREMULTIPLIED, materials } from './materials.js';
import { counterLight, daylight, newWorld, untone } from './day.js';
import { Textures, patient } from './load.js';
import { breather, portions, shadowMap, twin } from './ready.js';
import { Lens, WIDEST } from './lens.js';
import { dish } from './dish.js';
import { dawn } from './dawn.js';
import { dough } from './dough.js';
import { kadhai, steam } from './hero.js';
import { BACK, ENDS, LETTERS, PAINT, TABLE, WALL, ground, stand } from './set.js';
import { sky } from './sky.js';
import { Pace } from './pace.js';
import { near } from './near.js';
import nearMeta from './near.json';
import { Track, clamp, damp, mix, smooth } from './track.js';
import { BEATS, CUT, EDGE, FILTER, FLIGHT, HAZE, HOURS, LENGTH, PLACE, ROOF, ROUND, frame, hidden, shots, slim } from './timeline.js';
import { WORD, call, early, late, crows, picture, steer, trim, word } from '../wadala/flight.js';

const UP = new Vector3(0, 0, 1);
const MELT = 0.05; // half-width of the dissolve at the match cut, in screens
const DROP = 5.44; // here the puri are let go: most of their plate is in the picture

/** What draws the picture, as far as the browser will say. */
function chip(gl) {
  const name = gl.getParameter(gl.RENDERER);
  const more = /webkit/i.test(name) && gl.getExtension('WEBGL_debug_renderer_info');
  return more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : name;
}

export class Stage {
  constructor(canvas, { onReady = () => {}, onFrame = () => {}, small = false, still = false, insist = false }) {
    this.canvas = canvas;
    this.small = small;
    this.still = still; // no idle movement, no easing: used for test shots and posters
    this.insist = insist; // 3D on any machine, however slow
    this.onSlow = () => {}; // this machine will not manage
    this.onLost = () => {}; // the browser has taken the picture away
    this.read = () => this.goal; // the page replaces this with its scroll position
    this.interest = null; // the page may set a promise here: later scenes load once it resolves
    this.limit = 0; // how far the story is loaded
    this.blocked = false;
    this.onFrame = onFrame;
    this.onReady = onReady;
    this.s = 0;
    this.pull = 0; // how fast the camera is under way, in screens a second
    this.goal = 0;
    this.time = 0;
    this.born = 0;
    this.spin = { az: 0, el: 0, vaz: 0, held: false };
    this.look = { x: 0, y: 0, tx: 0, ty: 0 };
    this.drop = 0;
    this.sets = {};

    const renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, alpha: false, powerPreference: 'high-performance', stencil: false, failIfMajorPerformanceCaveat: !insist });
    // drawn by the processor alone this is a picture or two a second: better to be told right away
    if (!insist && /swiftshader|llvmpipe|softpipe|basic render|software/i.test(chip(renderer.getContext()))) throw new Error('No graphics chip to draw with.');
    renderer.outputColorSpace = LinearSRGBColorSpace; // shaders write final colour themselves
    renderer.info.autoReset = false;
    renderer.debug.checkShaderErrors = import.meta.env.DEV; // asking after every shader makes the page wait for the chip
    this.renderer = renderer;
    this.lens = new Lens(renderer, small);
    this.shade = shadowMap(4, 4); // for the same purpose as lens.trial
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, 2));
    this.camera = new PerspectiveCamera(30, 1, 0.04, 220);
    this.camera.up.copy(UP);
    this.camera.matrixAutoUpdate = false;
    this.drone = new PerspectiveCamera(36, 1, 1.5, 16000); // the camera over the city, in metres
    this.drone.matrixAutoUpdate = false;
    this.eye = this.camera; // whichever of the two is filming
    this.scene = new Scene();
    this.over = new Scene(); // things right in front of the glass: they bring their own blur and are laid over the finished picture
    this.world = newWorld();
    this.mats = materials(this.world, small);
    this.tex = new Textures(renderer, small);
    this.white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.white.needsUpdate = true;
    this.hours = new Track(HOURS.map(([s, h]) => ({ s, v: [h] })));
    this.haze = new Track(HAZE.map(([s, a, b]) => ({ s, v: [a, b] })));
    this.flight = new Track(FLIGHT.map(([s, u], i) => ({ s, v: [u], free: i === 0 })));

    this.filter = Object.fromEntries(Object.entries(FILTER).map(([k, list]) => [k, new Track(list.map(([s, ...v]) => ({ s, v })))]));

    this.sky = sky({ mats: this.mats });
    this.steam = steam({ mats: this.mats, count: small ? 4 : 6 });
    this.scene.add(this.sky.mesh, this.steam.mesh);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost(true); });
    canvas.addEventListener('webglcontextrestored', () => this.onLost(false));
  }

  // ------------------------------------------------------------------ loading
  async load() {
    const { tex, mats, small } = this;
    const once = {};
    const maps = (name, normal) => (once[name] ??= Promise.all([
      tex.get(`${name}_alb`, { half: true, aniso: true }), tex.get(normal ?? `${name}_nrm`, { half: true, srgb: false }),
    ]).then(([alb, nrm]) => ({ alb, nrm })));
    const shared = {
      bread: (m) => maps(m), gravy: (m) => maps(m), chick: () => maps('chick'),
      hero: () => Promise.all([tex.get('hero_nrm', { half: true, srgb: false }), maps('bhatura9')]).then(([nrm, { alb }]) => ({ alb, nrm })),
      garnish: () => (once.garnish ??= tex.get('garnish_alb', { half: true, aniso: true })),
    };
    tex.plaster = tex.get('plaster', { srgb: false, repeat: true, aniso: true, half: true });
    const common = { tex, mats, shared, small };

    // the chip can build these on the side while the first files are still on their way
    const { renderer, lens } = this; renderer.compile(this.scene, this.camera); for (const { scene } of [lens.shrink, lens.gather, lens.finish]) renderer.compile(scene, lens.eye);

    this.warming = []; // things to be drawn once, unseen, one with every picture: several may arrive at the same time
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);

    // the morning behind the bread may arrive a moment later than the bread
    const morning = dawn({ ...common, level: 1.3 }).catch((e) => { console.warn('No morning.', e); });
    // first: only what the opening needs
    const [k, plaster] = await Promise.all([
      kadhai({ x: PLACE.k, ...common }), tex.plaster,
    ]);
    this.counter = new Mesh(ground(), mats.counter({ plaster, white: this.white, back: BACK }));
    this.counter.matrixAutoUpdate = false;
    this.counter.frustumCulled = false;
    this.counter.renderOrder = -1;
    this.add('k', k);
    this.counter.material.uniforms.uBoard.value.set(...TABLE);
    this.scene.add(this.counter);
    this.kitchen = new Mesh(ground(true), this.counter.material); // the same stone, round the corner
    Object.assign(this.kitchen, { matrixAutoUpdate: false, frustumCulled: false, renderOrder: -9.9 }); // like the pan: at first light there is only sky and sea
    this.scene.add(this.kitchen);
    this.path();
    await this.warm({ ...k, more: [...k.more, [this.counter.geometry, this.counter.material]] });
    this.born = this.time;
    this.limit = CUT - MELT - 0.01;
    this.ready = true;
    patient();
    this.onReady();
    morning.then(async (d) => { if (!d) return; await this.warm(d); this.dawn = d; this.scene.add(d.group); this.lines(); });
    dough(common).then(async (d) => { await this.warm(d); this.dough = d; this.scene.add(d.group); this.shout(); }).catch((e) => { console.warn('No dough.', e); });

    // then the counter, one dish at a time, while the first scene plays
    const b = dish({ id: 'b', x: PLACE.b, ...common });
    await stand({ renderer: this.renderer, upright: innerWidth < innerHeight, counter: this.counter, ...common }).then(async (set) => { await this.warm(set); this.set = set; set.group.visible = false; this.scene.add(set.group); });
    await this.warm({ group: this.fader().mesh, loose: true });
    await this.bring('b', b);
    this.path();
    this.limit = 4.9;
    await this.interest; // the rest of the day is for people who stay
    // what is laid over the finished picture: the things close to the lens, and the awning
    await near({ meta: nearMeta, ...common }).then(async (n) => { await this.warm({ group: n.group, loose: true }, { onto: null }); this.close = n; this.over.add(n.group); });
    this.cover(0); await this.warm({ group: this.cloth, loose: true }, { onto: null });
    await this.bring('p', dish({ id: 'p', x: PLACE.p, ...common }));
    this.aloft();
    this.limit = 6.78;
    await this.bring('r', dish({ id: 'r', x: PLACE.r, ...common }));
    this.limit = ROOF - 0.04;
    const { wadala } = await import('../wadala/wadala.js');
    const town = await wadala({ renderer: this.renderer, tex, small });
    await this.settle(town);
    this.limit = Infinity;
    this.done = true;
  }

  /** The city. The sun draws its shadows once and for all, a map with every picture. */
  async settle(town) {
    steer(this.drone, 2.4, true); town.stand(...(this.width >= this.seen ? WORD.wide : WORD.tall));
    await this.warm({ ...town, loose: true }, { eye: this.drone });
    await Promise.all([...town.casts, () => { town.rise(1); town.rise(0); }].map((draw) => this.unseen(draw)));
    this.town = town;
    this.dusk();
  }

  /** The last picture of the flight: the one for upright windows or the wide one. The city can do without it while it is on its way. */
  dusk() { this.town?.evening.use(this.width >= this.seen ? 'wide' : 'tall').catch((e) => console.warn('No evening picture.', e)); }

  /** Draws something nobody is to see, together with the next real picture. here: on the page's own canvas, though only a single point of it. */
  unseen(draw, here = false) {
    const go = () => {
      const { renderer } = this; const size = renderer.getSize(new Vector2());
      renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.autoClear = false;
      draw();
      renderer.setRenderTarget(null); renderer.autoClear = true; renderer.setScissorTest(false); renderer.setScissor(0, 0, size.x, size.y);
    };
    return this.ready ? new Promise((ok) => { this.warming.push(() => { go(); ok(); return here; }); }) : go();
  }

  async bring(id, promise) {
    const set = await promise;
    await this.warm(set);
    this.add(id, set);
    return set;
  }

  add(id, set) {
    this.sets[id] = set;
    set.group.visible = false;
    this.scene.add(set.group);
  }

  /**
   * A rehearsal: whatever a set is made of goes to the graphics chip before it is ever seen, the hidden parts too. First the shaders, which the chip
   * builds on the side, then a portion of the shapes with every picture (see ready.js). more, dark: pairs of shape and material that are drawn
   * elsewhere, in light or as shadows. onto: null for things laid straight onto the page.
   */
  async warm({ group, more = [], dark = [], bounds, loose }, { onto = this.lens.trial, eye = this.camera } = {}) {
    const { renderer } = this; const bench = new Scene(); const rest = breather(); const own = [];
    group.traverse((o) => { if (o.isMesh) own.push(o); });
    const lit = [...own.map((o) => twin(o.geometry, o.material)), ...more.map((one) => twin(...one))]; const shade = dark.map((one) => twin(...one));
    const looks = [...new Map([...lit, ...shade].map((o) => [o.material, o])).values()];
    for (const o of looks) { renderer.compile(o, eye, bench); if (this.ready) await rest(); }
    bench.children = looks; await renderer.compileAsync(bench, eye).catch(() => {});
    const show = (list, target) => Promise.all(portions(list).map((few) => this.unseen(() => { bench.children = few; renderer.setRenderTarget(target); renderer.render(bench, eye); }, !target)));
    await show(lit, onto); await show(shade, this.shade);
    // it is all over there now: from here on, what lies outside the picture is not drawn at all
    if (!loose) for (const o of own) {
      if (bounds) o.geometry.boundingSphere = bounds; else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      o.frustumCulled = true;
    }
  }

  // ------------------------------------------------------------------ camera path
  path() {
    if (!this.aspect || !this.sets.k) return;
    const aspect = this.width / this.seen; const { k } = this.sets; const { eye } = this; this.eye = this.camera; // everything is laid out for the camera at the counter, even while the drone is up
    const band = this.band();
    const room = this.page && { ...this.page, letters: LETTERS, shout: band ? band.base + 2 : this.seen * 0.24, pan: [...k.centre, ...k.lip.reduce((a, b) => (b[0] > a[0] ? b : a)).toReversed()] };
    const keys = shots({ macro: this.macro() }).map((q) => ({ s: q.s, hold: q.hold, pass: q.pass, cut: q.cut, v: frame(q, aspect, this.seen, this.seen / this.height, room) }));
    const cut = keys.findIndex((k) => k.cut);
    this.before = new Track(keys.slice(0, cut));
    this.after = new Track(keys.slice(cut));
    k.turn(slim(aspect, this.seen, room) ? -0.16 : 0);
    if (this.set) this.lay();
    this.aloft(); this.lines(); this.shout(); this.trim = this.page && trim(this.width / this.seen, this.seen, this.page, this.flight.at(BEATS.find)[0]);
    this.town?.stand(...(this.width >= this.seen ? WORD.wide : WORD.tall)); this.dusk(); this.eye = eye;
  }

  /** The page's headline, line by line: the stage builds the same letters in the same place, so that the bread can rise in front of them. */
  lines(list = this.head) {
    this.head = list; if (!list || !this.dawn || !this.before) return;
    this.pose(0, false, 0); this.dawn.set(list, this.camera, { width: this.width, height: this.height, depth: this.near + 2.1 }); this.pose(this.cam ?? 0, (this.cam ?? 0) >= CUT);
  }

  /** The word behind the pan fills its line of this very screen when the camera comes to rest. */
  shout() {
    if (!this.dough || !this.before) return;
    this.pose(BEATS.reveal, false, 0); const line = this.band(true); this.dough.set(this.camera, { width: this.width, height: this.height, ...line });
    this.pose(this.cam ?? 0, (this.cam ?? 0) >= CUT);
  }
  /** Its line. Upright it runs from margin to margin; else it ends where the pan begins, and its lowest curl stays above the words. `posed`: the camera is where it will be read. */
  band(posed) {
    if (!this.dough) return null;
    const { width: W, seen: H, page: room } = this; const wide = W >= H; const left = room?.left ?? W * 0.055; const [x0, y0, x1, y1] = this.dough.ink; const head = room?.head ?? 62;
    const top = wide ? Math.max(H * 0.135, head) : Math.max(head + 2, H * 0.118 - 0.30 * Math.max(0, 800 - H)); let right = wide ? W * 0.615 : W - left;
    if (wide && posed) {
      const { lip, centre } = this.sets.k; const [r, z] = lip.reduce((a, b) => (b[0] > a[0] ? b : a)); const v = new Vector3(); const out = {};
      right = Math.min(right, left + ((x1 - x0) * ((room?.deck ?? H * 0.69) - 8 - top)) / (y1 - y0)); const foot = () => top + (y1 * (right - left)) / (x1 - x0);
      for (let n = 0; n < 3; n++) for (let i = 0; i < 90; i++) { const t = (i / 45) * Math.PI; this.project(v.set(centre[0] + r * Math.cos(t), centre[1] + r * Math.sin(t), z), out); if (out.y > top && out.y < foot() + 6) right = Math.min(right, out.x - 14); }
    }
    return { left, right, top, base: top + (y1 * (right - left)) / (x1 - x0) };
  }

  /** Where the page keeps its words (live.js): the camera, the lettering and the flight arrange themselves around them. */
  fit(room) {
    const was = this.page; this.page = room;
    if (!was || Object.keys(room).some((k) => Math.abs(was[k] - room[k]) > 0.8)) this.path();
  }

  /**
   * The names are set like type on a page: from margin to margin of this very screen, at the moment their dish comes to rest.
   * From then on they are things in the room, and only the camera moves.
   */
  lay() {
    const { width: W, seen: H } = this; const out = {}; const v = new Vector3(); const wide = W >= H;
    // name, chapter, height it may have, where its foot stands if it is painted flat, where it begins and ends. "Chole" stays above the first and
    // the third and in front of the second; the third runs under the plate, but no further than its last letter can still be read
    const kept = this.page ?? { right: W * 0.28, bottom: H * 0.29, head: 62, dish: H * 0.69 };
    const beside = kept.right / W + 0.012; const low = H <= 480; // a phone on its side: every name follows "Chole" on the same line, and the words lie right below it
    for (const [id, beat, tallest, base, from, to] of wide
      ? [['b', 'bhature', 0.42, 0, low ? beside : EDGE, 1 - EDGE], ['p', 'puri', 0.42, 0, beside, 1 - EDGE], ['r', 'rice', 0.44, low ? (kept.dish - 14) / H : 0.655, low ? beside : EDGE, 0]]
      : [['b', 'bhature', 0.42, 0, EDGE, 1 - EDGE], ['p', 'puri', 0.40, 0, EDGE, 1 - EDGE], ['r', 'rice', 0.36, 0, EDGE, 1 - EDGE]]) {
      const w = this.set.words[id]; const flat = id === 'r'; this.pose(BEATS[beat], true, 0);
      const px = (x, y, z) => { this.project(v.set(x, y, z), out); return { x: out.x, y: out.y }; };
      const y0 = flat ? 1 : LETTERS; let x = PLACE[id] - 3; let y = y0; let k = 1; let left = W * from; const right = to ? W * to : px(PLACE[id] - 1.18, 0, 0.1).x;
      if (!base && wide && from === EDGE) { const tall_ = ((right - left) * (w.z1 - w.z0)) / (w.x1 - w.x0); if (px(x, LETTERS, 0).y - Math.min(tall_, H * tallest) < kept.bottom - 4) left = W * beside; }
      const at = (dx, up) => (flat ? px(x + dx, y + up, 0) : px(x + dx, y, up));
      const foot = base || (flat ? (px(PLACE[id], ROUND[id].at[3] * 0.97, 0.13).y + (this.page ? hidden(this.page, W, true) : 0.18) * ROUND[id].name * (right - left)) / H : 0); // upright: the plate covers the last fifth of the name, or a little more
      const fit = (locked) => { for (let i = 0; i < 9; i++) {
        const mid = ((w.z0 + w.z1) / 2) * k; const len = (w.x1 - w.x0) * k; const a = at(0, mid).x; const b = at(len, mid).x;
        if (flat) { const d = at(0, 0).y; y += (d - H * foot) / Math.max(1, Math.abs(at(0, 1).y - d)); }
        if (!locked) k *= clamp((right - left) / Math.max(1, b - a), 0.5, 2);
        x += (left - at(0, ((w.z0 + w.z1) / 2) * k).x) / Math.max(1, at(1, mid).x - at(0, mid).x);
      } };
      fit(false);
      const high = Math.abs(at(0, w.z0 * k).y - at(0, w.z1 * k).y);
      const most = wide ? H * tallest : Math.min(H * tallest, at(0, w.z0 * k).y - kept.head - 2); // on a phone the name stops under the header
      if (high > most) { k *= most / high; fit(true); if (!wide) { const c = at((w.x1 - w.x0) * k, 0).x; x += ((W - c + left) / 2 - left) / Math.max(1, at(1, 0).x - at(0, 0).x); } }
      this.set.put(id, x, y, k); w.top = at(0, w.z1 * k).y; w.foot = at(0, 0).y; w.left = at(0, 0).x;
    }
    // while a dish rests, its wall ends outside the picture or well inside it, where the street begins: never as a sliver along the edge, and never behind "Chole"
    const edge = (x) => { this.project(v.set(x, WALL, 0), out); return out.x; };
    for (const [id, beat, end] of [['b', 'bhature', 1], ['p', 'puri', 0], ['p', 'puri', 1]]) {
      this.pose(BEATS[beat], true, 0); const x = ENDS[id][end]; const at = edge(x); const short = (end ? W * 1.012 - at : at + W * 0.012) / Math.max(1, edge(x + 1) - at);
      this.set.stretch(id, end, x + (end ? 1 : -1) * (end && short > 1.3 ? 0 : clamp(short, 0, 1.6)));
    }
    this.pose(Math.max(this.cam ?? 0, CUT), true);
  }

  /**
   * The two sides of the match cut: the same camera, relative to the same patch of the same loaf.
   * In the kadhai the loaf lies flat, on the plate it leans, so the second camera leans with it.
   */
  macro() {
    const D = Math.PI / 180;
    const { k, b } = this.sets;
    const yaw = -0.65; // how far the loaf in the oil is turned against the same loaf on the plate
    const dir = new Vector3(Math.sin(-7 * D) * Math.cos(47 * D), -Math.cos(-7 * D) * Math.cos(47 * D), Math.sin(47 * D));
    const geo = k.loaf.mesh.geometry;
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    let best = -1; let pick = 0; const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const d = v.dot(dir);
      if (d > best) { best = d; pick = i; }
    }
    const at = v.fromBufferAttribute(pos, pick).clone().multiply(new Vector3(...k.loaf.scale)).add(new Vector3(...k.loaf.pos)).add(k.group.position);
    const size = [1.7, 1.0];
    const dist = 1.6;
    const a = { at: at.toArray(), az: -7 * D, el: 47 * D, dist, size, roll: 0 };
    if (!b) return { a, b: a };
    const mesh = b.breads[1];
    const uvb = mesh.geometry.attributes.uv; const posb = mesh.geometry.attributes.position;
    const u0 = uv.getX(pick); const v0 = uv.getY(pick);
    let near = Infinity; let j = 0;
    for (let i = 0; i < uvb.count; i++) { const d = (uvb.getX(i) - u0) ** 2 + (uvb.getY(i) - v0) ** 2; if (d < near) { near = d; j = i; } }
    const at2 = v.fromBufferAttribute(posb, j).clone().multiply(mesh.scale).applyQuaternion(mesh.quaternion).add(mesh.position).add(b.group.position);
    const turn = mesh.quaternion.clone().multiply(new Quaternion().setFromAxisAngle(UP, -yaw));
    const o = dir.clone().applyQuaternion(turn);
    const right = new Vector3().crossVectors(UP, dir).normalize().applyQuaternion(turn);
    const az = Math.atan2(o.x, -o.y);
    const el = Math.asin(o.z);
    const level = new Vector3().crossVectors(UP, o).normalize();
    const roll = Math.atan2(new Vector3().crossVectors(level, right).dot(o), level.dot(right));
    const f = mesh.scale.x / k.loaf.scale[0];
    return { a, b: { at: at2.toArray(), az, el, dist: dist * f, size: size.map((q) => q * f), roll } };
  }

  /** seen: the height that is never covered by a phone browser's own bars. */
  resize(width, height, seen = height) {
    this.width = width; this.height = height; this.seen = seen; this.aspect = width / height;
    this.path();
    this.pace.fit(width, height);
    this.sharpen(this.pace.ratio);
  }

  /** Pixels per point: the only thing that ever gives way on a slow phone. */
  sharpen(ratio) {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    const b = this.renderer.getDrawingBufferSize(this.bs ??= new Vector2());
    this.lens.resize(b.x, b.y); if (this.fade) this.fader();
    this.dirty = true;
  }

  /** Be there now, without passing everything in between. */
  jump(s) { this.goal = s; this.s = s; this.pull = 0; this.cam = Math.min(s, this.limit); }

  // ------------------------------------------------------------------ frame
  tick(now) {
    requestAnimationFrame(this.tick);
    if (this.lost || document.hidden) { this.last = now; return; }
    const ms = this.last ? now - this.last : 16;
    this.last = now;
    const dt = Math.min(ms / 1000, 0.05);
    this.time += dt;
    this.goal = clamp(this.read(), 0, LENGTH);
    const calm = Math.abs(this.goal - this.s) < 0.02;
    // new pictures go to the GPU one at a time, and only while nothing is moving
    if (calm || !this.ready || this.blocked || this.tex.queue.length > 6) this.tex.step();
    let wiped = false; // drawing on the page's own canvas, even unseen, takes away what stood there
    for (let n = this.blocked ? 4 : 1; n && this.warming.length; n--) wiped = this.warming.shift()() || wiped; // while people wait there is no movement to spoil
    if (!wiped && (this.frozen || (this.covered && (this.skip = !this.skip)))) return; // half rate behind the menu
    this.keepPace(ms);
    this.step(dt);
    if (this.ready && this.before && (!this.blocked || wiped)) this.draw();
    this.onFrame(dt);
  }

  /** Hold the display's own refresh rate by trading resolution, never motion (see pace.js). */
  keepPace(ms) {
    if (ms > 1500 || !this.done || this.tex.queue.length) return; // back from another tab, or still unpacking
    const was = this.pace.ratio;
    const ratio = this.pace.tick(ms, Math.abs(this.goal - this.s) < 0.002);
    if (ratio === 0) { if (!this.insist) this.onSlow(); } else if (ratio && ratio !== was) this.sharpen(ratio);
  }

  /** The camera has weight: it gathers speed and lets it go, however abruptly the page is scrolled. (Exact, so the same at any frame rate.) */
  follow(dt) {
    const w = (this.grip = damp(this.grip ?? 15.5, this.soft ? 9.5 : 15.5, 8, dt)); const off = this.s - this.goal; const c = (this.pull + w * off) * dt; const e = Math.exp(-w * dt);
    this.s = this.goal + (off + c) * e;
    this.pull = (this.pull - w * c) * e;
    if (this.still || (Math.abs(this.s - this.goal) < 0.00004 && Math.abs(this.pull) < 0.001)) { this.s = this.goal; this.pull = 0; }
  }

  step(dt) {
    const { world, sets } = this;
    this.follow(dt);
    // never show a scene that has not arrived yet: the page puts plain colour behind the words
    const was = this.blocked;
    this.blocked = this.s > this.limit + 0.001;
    if (was && !this.blocked) this.near = 9;
    const s = this.blocked ? this.limit : this.s;
    this.cam = s;
    this.hour = this.hours.at(this.s)[0];
    if (!this.ready || !this.before) return;
    const h = this.hours.at(s)[0];
    this.up = s >= ROOF && !!this.town;
    this.eye = this.up ? this.drone : this.camera;
    if (this.up) { this.melt = 1; this.fly(s, dt); return; }
    this.lens.finish.u.uGrad.value.set(0, 0, 0);

    // flash of sun through the match cut
    const flare = Math.exp(-(((s - CUT) / 0.16) ** 2));
    world.gain = 1 + flare * 0.22;
    daylight(h, world);
    world.uTime.value = this.time;
    const hz = this.haze.at(s);
    world.uHaze.value.x = hz[0]; world.uHaze.value.y = hz[1];

    this.room(s);

    // who is on stage: everything comes and goes while it is out of the picture, whatever the shape of the screen
    this.melt = sets.b ? smooth(CUT - MELT, CUT + MELT, s) : 0;
    const show = { k: s < CUT + MELT, b: s > CUT - MELT && s < 5.44, p: s > 4.92 && s < 7.3, r: s > 6.8 };
    this.kitchen.visible = show.k; this.counter.visible = show.b || s >= CUT;
    if (this.set) this.set.group.visible = s > CUT - MELT;
    for (const id in sets) {
      const set = sets[id];
      set.group.visible = show[id];
      if (!show[id]) continue;
      const t = clamp((h - set.times[0]) / (set.times[1] - set.times[0]));
      set.uT.value = t;
      // baked light is absolute: carry it to the exact minute the counter shows
      const b0 = set.base[0]; const b1 = set.base[1]; const L = world.uTableL.value;
      set.uLift.value.set(L.x / mix(b0.x, b1.x, t), L.y / mix(b0.y, b1.y, t), L.z / mix(b0.z, b1.z, t));
      set.follow?.(L, h);
    }
    sets.r?.detail?.(s > 7.28 && s < 8.3);
    this.shadows(s, h, s >= CUT);
    this.opening(s);
    // on a tall screen the word is still in the picture when the bread fills it: it falls back into the dark, out of focus, and dissolves with the kitchen
    if (this.dough) { if (show.k) this.dough.update(smooth(1.54, 1.98, s), smooth(1.46, 1.60, s), smooth(2.36, 2.74, s), world.uSun.value); else this.dough.group.visible = false; }
    this.puri(s, dt);
    this.air(s);
    this.aim(s, dt);
    const halo = world.uHalo.value;
    halo.w = s < 1.4 && sets.k ? 0.92 * (1 - smooth(0.35, 1.2, s)) : 0;
    if (halo.w > 0) { const v = (this.hv ??= new Vector3()).set(PLACE.k, 0, 1.3 + 0.55).sub(this.camera.position).normalize(); halo.x = v.x; halo.y = v.y; halo.z = v.z; }
    this.garnish(s, dt);
    this.cover(s);
  }

  /** Paint keeps its colour whatever the hour, and the kitchen is dark as soon as we stop looking at the sky. */
  room(s) {
    const { world, set } = this; const E = world.uExp.value;
    const paint = (out, hex) => { const c = ((this.tins ??= {})[hex] ??= untone(((q) => [q.r, q.g, q.b])(new Color(hex)))); out.set(c[0] / E.x, c[1] / E.y, c[2] / E.z); };
    if (s < CUT) {
      // smoke takes the blue out of the light first, then the green: the sunrise burns down to an ember instead of merely getting dim
      const k = smooth(0.58, 0.96, s); const deep = (this.deep ??= new Vector3()); paint(deep, '#1b0c06');
      const burn = (v, q) => v.set(v.x * Math.exp(-0.7 * q), v.y * Math.exp(-1.9 * q), v.z * Math.exp(-3.4 * q));
      if (k > 0) for (const n of ['uHazeA', 'uHazeB', 'uMid', 'uTop']) burn(world[n].value, k).lerp(deep, k * k);
      burn(world.uDawn.value.set(1.22, 1.03, 0.62), smooth(0.50, 0.96, s));
    }
    if (!set) return;
    for (const id in PAINT) { paint(set.walls[id].material.uniforms.uCol.value, PAINT[id].wall); if (id !== 'r') paint(set.words[id].m.material.uniforms.uCol.value, PAINT[id].ink); }
  }

  /** A pinch of coriander for the rice. It falls in its own time and never hangs in the air. */
  garnish(s, dt) {
    const { r } = this.sets;
    if (!r) { this.close?.update(s, 0, this.camera, this.width < this.seen); return; }
    const play = s > 7.26;
    this.fall = this.still ? +play : clamp((this.fall ?? 0) + (play ? dt / 2.1 : -dt / 0.7));
    if (s > 8.28) this.fall = 1;
    r.uFall.value = Math.max(0.001, clamp((this.fall - 0.16) / 0.84));
    r.land?.(this.fall < 1 ? r.uFall.value : 1, this.world.uSun.value);
    this.close?.update(s, this.fall, this.camera, this.width < this.seen);
  }

  /** Which shadows lie on the counter. after: on which side of the cut we are. */
  shadows(s, h, after) {
    const c = this.counter?.material.uniforms;
    if (!c) return;
    const { k, b, p, r } = this.sets;
    const pair = after ? [s < 6.2 ? b : r, p] : [k, null];
    const place = (set, map, corner, rows) => {
      const f = set?.floor;
      c[map].value = f ? f.map : this.white; c[`${map}c`].value = f ? f.map.tint : this.white;
      if (!f) { c[rows].value.w = 0; return; }
      let i = f.steps.findIndex((q) => q > h);
      i = clamp(i < 0 ? f.steps.length - 1 : i, 1, f.steps.length - 1);
      c[corner].value.set(...f.corner);
      c[rows].value.set(i - 1, i, clamp((h - f.steps[i - 1]) / (f.steps[i] - f.steps[i - 1])), f.tiles);
    };
    place(pair[0], 'tA', 'uAr', 'uAs');
    place(pair[1], 'tB', 'uBr', 'uBs');
    c.uAn.value.set(0, 0, pair[0]?.floor?.scale ?? 1, pair[1]?.floor?.scale ?? 1);
    c.uBn.value.set(p ? p.floor.tiles - 1 : 0, pair[1] ? p.uNp.value : 0);
    if (this.set) this.set.cast(after ? (s < 5.22 ? 'b' : s < 7.04 ? 'p' : '') : '', this.world.uSun.value);
  }

  /** The first minute: dough rises like a sun, then turns out to be breakfast. */
  opening(s) {
    const { k, b } = this.sets;
    if (!k?.group.visible) return;
    const u = k.loaf.uniforms;
    const age = this.time - this.born;
    const rise = this.still ? 1 : 1 - Math.pow(1 - clamp((age - 0.15) / 3.4), 3);
    u.uPuff.value = this.still ? 1 : clamp((age - 0.5) / 3.6);
    u.uPos.value.z = k.loaf.pos[2] - (1 - rise) * 0.95;
    u.uGlow.value = 1 - smooth(0.5, 1.34, s);
    u.uTall.value = mix(1.45, 1, smooth(0.3, 1.42, s));
    k.oil.uSea.value = 1 - smooth(0.5, 1.35, s);
    if (b) {
      const m = b.breads[1].material.uniforms;
      u.tS0.value = m.tL0.value; u.tS1.value = m.tL1.value; u.tS0c.value = m.tL0c.value; u.tS1c.value = m.tL1c.value; u.uSS.value = m.uLS.value;
      u.uSwap.value = smooth(CUT - 0.42, CUT - 0.03, s);
    }
  }

  /** The simulation lets go of the puri in the middle of the picture. Here they come from further up and are already on their way: what is added is used up when they land. */
  above(fall, j, t) {
    const { pose: F, frames, objects: n } = fall; const z = (i) => F[(i * n + j) * 7 + 2];
    const land = ((fall.lands ??= [])[j] ??= (() => { let i = 1; while (i < frames - 2 && z(i + 1) <= z(i)) i++; return (i + clamp((z(i) - z(frames - 1)) / Math.max(1e-4, z(i - 1) - z(i)))) / 60; })());
    return 7 * Math.max(0, land - t);
  }

  /** The moment to begin with: the first of them is still just above the picture, however high that is in this window. */
  aloft() {
    const { p } = this.sets; if (!p?.fall) return;
    const { pose: F, objects: n } = p.fall; const at = p.group.position; const v = new Vector3(); const o = {}; this.pose(DROP, true, 0);
    let edge = 1; while (edge < 12 && this.project(v.set(at.x + F[0], at.y + F[1], at.z + edge), o).y > 0) edge += 0.1;
    let t = 0.24; while (t > -0.8 && F[Math.round(Math.max(t, 0) * 60) * n * 7 + 2] + this.above(p.fall, 0, t) < edge + 0.6) t -= 0.004;
    if (this.drop === (p.fall.from ?? 0)) this.drop = t; p.fall.from = t; this.dropped = null;
    this.pose(this.cam ?? 0, (this.cam ?? 0) >= CUT);
  }

  /** Five puri, dropped by a rigid-body simulation. Scroll back and they lift off again. */
  puri(s, dt) {
    const p = this.sets.p;
    if (!p?.fall) return;
    const { pose: F, frames, objects: n } = p.fall;
    const T = (frames - 1) / 60; const from = p.fall.from ?? 0;
    const play = s > DROP;
    // the fall itself is a quarter of a second: show it the way a food film would, slowed down
    const pace = play ? mix(0.28, 1.0, smooth(0.5, 0.95, this.drop)) : -mix(0.5, 2.2, smooth(0.3, 0.7, this.drop));
    this.drop = this.still ? (play ? T : from) : clamp(this.drop + dt * pace, from, T);
    if (s > 6.7) this.drop = T;
    if (this.drop === this.dropped) return;
    this.dropped = this.drop;
    const f = Math.max(this.drop, 0) * 60; const i = Math.min(Math.floor(f), frames - 2); const t = f - i;
    const q0 = (this.q0 ??= new Quaternion()); const q1 = (this.q1 ??= new Quaternion()); const m = (this.m4 ??= new Matrix4());
    let far = 0;
    p.breads.forEach((mesh, j) => {
      const a = (i * n + j) * 7; const b = a + n * 7;
      mesh.position.set(mix(F[a], F[b], t), mix(F[a + 1], F[b + 1], t), mix(F[a + 2], F[b + 2], t) + this.above(p.fall, j, this.drop));
      q0.set(F[a + 4], F[a + 5], F[a + 6], F[a + 3]); q1.set(F[b + 4], F[b + 5], F[b + 6], F[b + 3]);
      mesh.quaternion.slerpQuaternions(q0, q1, t);
      mesh.visible = this.drop > from + 0.001;
      mesh.material.uniforms.uRot.value.setFromMatrix4(m.makeRotationFromQuaternion(mesh.quaternion));
      p.uBall.value[j].copy(mesh.position).add(p.group.position);
      far = Math.max(far, mesh.position.distanceTo(mesh.userData.rest.at));
    });
    // the light of the finished plate comes in as the last one settles
    p.uNp.value = smooth(0.0, 0.42, far);
    for (const mesh of p.breads) mesh.material.uniforms.uAir.value = p.uNp.value;
  }

  air(s) {
    const u = this.steam.uniforms;
    let amount = 0;
    if (s < CUT) { u.uAt.value.set(PLACE.k, 0.25, 1.3 + 0.62); u.uSize.value.set(1.9, 2.6, 0.46); amount = mix(0.20, 0.34, smooth(0.6, 1.5, s)) * (1 - smooth(2.2, 2.7, s)) * clamp((this.time - this.born - 1.4) / 2); }
    else if (s < 5.12) { u.uAt.value.set(PLACE.b + 0.5, -0.45, 0.36); u.uSize.value.set(1.15, 1.75, 0.22); amount = 0.34 * smooth(3.2, 3.7, s) * (1 - smooth(4.8, 5.1, s)); }
    else { u.uAt.value.set(PLACE.p + 0.08, -0.42, 0.36); u.uSize.value.set(1.15, 1.65, 0.22); amount = 0.30 * smooth(5.36, 5.8, s) * (1 - smooth(6.6, 6.94, s)); }
    u.uAmount.value = amount;
    this.steam.mesh.visible = amount > 0.005;
  }

  aim(s, dt) {
    const { camera, look, spin } = this;
    look.x = damp(look.x, look.tx, 3.2, dt); look.y = damp(look.y, look.ty, 3.2, dt);
    // until the letters in the scene have taken over from the page's, the camera holds perfectly still
    const t = this.told ? this.time - this.told : 0; const free = s > 0.7 ? 1 : smooth(0, 1.8, t); this.hand = damp(this.hand ?? 0, free, 5, dt);
    if (!spin.held) { spin.az += spin.vaz * dt; spin.vaz *= Math.exp(-4 * dt); spin.az = damp(spin.az, 0, 1.1, dt); spin.el = damp(spin.el, 0, 1.6, dt); }
    this.pose(s, s >= CUT, s < CUT ? this.hand : 1);
    if (this.dawn && s < 1.2) {
      const h = (this.hv2 ??= {}); this.project((this.hw ??= new Vector3()).set(PLACE.k, 0, 1.3 + 0.5), h); const r = this.ratio; h.x *= r; h.y = (this.height - h.y) * r;
      this.dawn.update(s, h, this.width * r, this.height * r, this.told ? smooth(0.2, 2.6, t) : 0);
    } else if (this.dawn) this.dawn.group.visible = false;
  }

  /** Put the camera where the script says, on either side of the cut. */
  pose(s, after, hand = 1) {
    const { camera, look, spin } = this; const sway = this.still ? 0 : 1;
    const c = (after ? this.after : this.before).at(s);
    const macro = 1 - smooth(0.05, 0.55, Math.abs(s - CUT));
    const free = (1 - macro) * hand;
    const az = c[3] + (spin.az + look.x * 0.045) * free + Math.sin(this.time * 0.31) * 0.006 * sway * hand;
    const el = Math.min(1.53, c[4] + (spin.el - look.y * 0.022) * free + Math.sin(this.time * 0.23 + 1) * 0.004 * sway * hand);
    const dist = Math.exp(c[5]);
    const ce = Math.cos(el);
    const o = (this.o ??= new Vector3()).set(Math.sin(az) * ce, -Math.cos(az) * ce, Math.sin(el));
    camera.position.set(c[0] + o.x * dist, c[1] + o.y * dist, Math.max(c[2] + o.z * dist, 0.12));
    const x = (this.vx ??= new Vector3()).crossVectors(UP, o).normalize();
    const y = (this.vy ??= new Vector3()).crossVectors(o, x);
    if (c[9]) { const cr = Math.cos(c[9]); const sr = Math.sin(c[9]); const X = x.clone(); x.multiplyScalar(cr).addScaledVector(y, sr); y.multiplyScalar(cr).addScaledVector(X, -sr); }
    camera.matrix.makeBasis(x, y, o).setPosition(camera.position);
    camera.matrixWorldNeedsUpdate = true;
    camera.updateMatrixWorld(true);
    const tan = Math.exp(c[6]);
    this.near = dist;
    camera.near = Math.max(0.03, Math.min(0.4, dist * 0.06));
    const n = camera.near; const f = camera.far;
    camera.projectionMatrix.set(1 / (tan * this.aspect), 0, -c[7], 0, 0, 1 / tan, -c[8], 0, 0, 0, -(f + n) / (f - n), (-2 * f * n) / (f - n), 0, 0, -1, 0);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    // the lens: sharp where the shot is about, and pulled out of focus from both sides of the cut
    const pull = smooth(0.24, 0.03, Math.abs(s - CUT));
    this.world.uLens.value.set(dist * mix(Math.exp(c[10]), 0.40, pull), mix(c[11] / WIDEST, 0.95, pull));
  }

  /** Over the city. The path is written down (see flight.js); wind, a hand on the stick and the visitor's pointer add a little of their own. */
  fly(s, dt) {
    const { drone, town, look } = this; const u = (this.u = this.flight.at(s)[0]); const t = this.time; const live = this.still ? 0 : 1;
    look.x = damp(look.x, look.tx, 2.2, dt); look.y = damp(look.y, look.ty, 2.2, dt);
    drone.aspect = this.width / this.seen; drone.setViewOffset(this.width, this.seen, 0, 0, this.width, this.height);
    steer(drone, u, this.width >= this.seen);
    if (this.trim) {
      const { g, c } = this.trim(u); const e = drone.projectionMatrix.elements; const d = 1 - g - (2 * c) / this.height;
      if (g !== 1 || c) { for (let i = 0; i < 16; i += 4) { e[i] *= g; e[i + 1] = g * e[i + 1] + d * e[i + 3]; } drone.projectionMatrixInverse.copy(drone.projectionMatrix).invert(); }
    }
    drone.rotateY((-look.x * 0.030 + Math.sin(t * 0.21) * 0.0028) * live); drone.rotateX((-look.y * 0.016 + Math.sin(t * 0.17 + 2) * 0.0022) * live); drone.rotateZ(Math.sin(t * 0.13 + 1) * 0.0022 * live);
    drone.updateMatrix(); drone.updateMatrixWorld(true);
    this.lens.finish.u.uGrad.value.set(...this.filter[this.width >= this.seen ? 'wide' : 'tall'].at(s));
    town.rise(word(u)); town.call(call(u)); town.mood(late(u), early(u)); town.sky.set(this.width >= this.seen ? 0 : 13, crows(u)); town.air.uEve.value.x = picture(u); town.air.uTime.value = t; town.air.uView.value.set(this.width, this.height); town.traffic.drive(t, drone);
    this.cover(s);
  }

  /** The awning's cloth, right in front of the lens: it rolls over the picture from the near side, and we come out above it. */
  cover(s) {
    const { world } = this;
    if (!this.cloth) {
      const uniforms = { uEdge: { value: -2 }, uShow: { value: 0 }, uFine: { value: 1 } };
      this.cloth = new Mesh(new PlaneGeometry(2, 2), this.mats.make('out vec2 q; void main() { vWP = position; vN = normal; q = position.xy; gl_Position = vec4(position.xy, 0., 1.); }', /* glsl */ `
        in vec2 q; uniform float uEdge, uShow, uFine;
        void main() {
          float x = q.x * uFine * 2.2 + .3, sc = abs(sin(x * 3.14159)) * .11 * uFine, d = uEdge - q.y - sc * step(-9., uEdge), soft = .16;
          float a = smoothstep(-soft, soft, d) * uShow, fold = .5 + .5 * sin(q.x * 3.1 + q.y * .7 + 1.2);
          vec3 c = mix(vec3(.80, .185, .006), vec3(.96, .295, .016), fold) * mix(.80, 1.04, smoothstep(0., .5, d));
          c = mix(c, vec3(.46, .085, .004), smoothstep(.30, .0, d) * .55);
          O = vec4(pow(c, vec3(.4545)), 1.) * a;
        }`, uniforms, { ...PREMULTIPLIED, depthTest: false }));
      this.cloth.frustumCulled = false; this.cloth.renderOrder = 20; this.over.add(this.cloth);
    }
    const u = this.cloth.material.uniforms; const k = smooth(ROOF - 0.34, ROOF - 0.03, s);
    u.uEdge.value = mix(-1.5, 1.5, k); u.uShow.value = 1 - smooth(ROOF + 0.02, ROOF + 0.16, s); this.cloth.visible = k > 0 && u.uShow.value > 0.002;
  }

  /** Where a point of the scene lands on the page, in CSS pixels. */
  project(v, out) {
    const p = (this.pv ??= new Vector3()).copy(v).project(this.eye);
    out.x = (p.x * 0.5 + 0.5) * this.width; out.y = (0.5 - p.y * 0.5) * this.height; out.front = p.z < 1;
    return out;
  }

  /** The outline of the bhatura in the oil as the lens sees it: how far it reaches from its middle in 90 directions. */
  loaf() {
    const { mesh, scale, pos } = this.sets.k.loaf;
    const { position: g } = this.sets.k.group;
    const reach = (this.reach ??= new Float32Array(91)); reach.fill(0);
    const at = (this.lv ??= new Vector3()); const out = (this.lo ??= {});
    const { x: X, y: Y } = this.project(at.set(pos[0] + g.x, pos[1] + g.y, pos[2] + g.z), out);
    const xyz = mesh.geometry.attributes.position; const turn = 90 / (2 * Math.PI);
    for (let i = 0; i < xyz.count; i += 11) {
      this.project(at.set(xyz.getX(i) * scale[0] + pos[0] + g.x, xyz.getY(i) * scale[1] + pos[1] + g.y, xyz.getZ(i) * scale[2] + pos[2] + g.z), out);
      const x = out.x - X; const y = out.y - Y; const a = Math.floor((Math.atan2(y, x) + Math.PI) * turn); const r = Math.hypot(x, y);
      if (r > reach[a]) reach[a] = r;
    }
    reach[90] = reach[0];
    return (px, py) => {
      const a = (Math.atan2(py - Y, px - X) + Math.PI) * turn - 0.5; const i = Math.floor(a); const f = a - i;
      return Math.hypot(px - X, py - Y) < reach[(i + 90) % 90] * (1 - f) + reach[(i + 1) % 90] * f;
    };
  }

  /** A fingertip on the oil. */
  touch(px, py) {
    const { k } = this.sets;
    if (!k?.group.visible || this.time - k.oil.uTouch.value.z < 0.42) return;
    const p = (this.tv ??= new Vector3()).set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    if (p.z > -0.02) return;
    const t = (k.group.position.z - this.camera.position.z) / p.z;
    p.multiplyScalar(t).add(this.camera.position);
    if (Math.hypot(p.x - k.centre[0], p.y - k.centre[1]) > k.oilr) return;
    k.oil.uTouch.value.set(p.x - PLACE.k, p.y, this.time);
  }

  draw() {
    const { renderer, scene, over, camera, sets, melt, lens } = this;
    renderer.info.reset();
    if (this.up) {
      this.town.draw(this.drone, lens.sharp);
      lens.show(0);
      if (this.cloth?.visible) { renderer.autoClear = false; renderer.render(over, camera); renderer.autoClear = true; }
      return;
    }
    const melting = melt > 0.001 && melt < 0.999;
    if (melting) {
      // both sides of the cut, same framing, both out of focus, one laid over the other
      const f = this.fader(); const s = this.cam; const h = this.hours.at(s)[0]; const word = this.dough?.group ?? {};
      sets.k.group.visible = this.kitchen.visible = word.visible = false; sets.b.group.visible = this.set.group.visible = this.counter.visible = true; this.shadows(s, h, true); this.pose(Math.max(s, CUT), true); this.sky.update(camera);
      renderer.setRenderTarget(f.target); renderer.render(scene, camera);
      sets.k.group.visible = this.kitchen.visible = word.visible = true; sets.b.group.visible = this.set.group.visible = this.counter.visible = false; this.shadows(s, h, false); this.pose(Math.min(s, CUT), false);
      f.k.value = melt;
      f.mesh.visible = true;
    } else if (this.fade) this.fade.mesh.visible = false;
    if (sets.k?.group.visible && this.near > 1.7) sets.k.reflect(renderer, camera);
    this.sky.update(camera);
    renderer.setRenderTarget(lens.sharp);
    renderer.render(scene, camera);
    lens.show(this.world.uLens.value.y * 1.2);
    if (this.close?.active || this.cloth?.visible) { renderer.autoClear = false; renderer.render(over, camera); renderer.autoClear = true; }
  }

  fader() {
    const size = this.renderer.getDrawingBufferSize(this.bs ??= new Vector2());
    if (!this.fade) {
      const target = new WebGLRenderTarget(1, 1, { depthBuffer: true, generateMipmaps: false, samples: 4 });
      const k = { value: 0 };
      const mesh = new Mesh(new PlaneGeometry(2, 2), this.mats.make('out vec2 q; void main() { vWP = position; vN = normal; q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', 'in vec2 q; uniform sampler2D tB; uniform float uK; void main() { O = vec4(texture(tB, q).rgb * uK, uK); }', { tB: { value: target.texture }, uK: k }, { ...PREMULTIPLIED, depthTest: false }));
      mesh.frustumCulled = false; mesh.renderOrder = 100; mesh.visible = false;
      this.scene.add(mesh);
      this.fade = { target, mesh, k };
    }
    const { target, mesh } = this.fade; if (target.width !== size.x || target.height !== size.y) { target.setSize(size.x, size.y); this.renderer.initRenderTarget(target); }
    mesh.visible = false;
    return this.fade;
  }

  stats() { return { ...this.renderer.info.render, textures: this.renderer.info.memory.textures, geometries: this.renderer.info.memory.geometries, textureMB: +(this.tex.bytes / 1e6).toFixed(1), ratio: this.pace.ratio, s: this.s, hour: this.hour }; }
}

