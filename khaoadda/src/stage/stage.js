// Renderer, loading order, scroll-driven scene graph and frame pacing.
import {
  DataTexture, LinearSRGBColorSpace, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Scene,
  Vector2, Vector3, WebGLRenderTarget, WebGLRenderer,
} from 'three';
import { PREMULTIPLIED, materials } from './materials.js';
import { daylight, newWorld, wallTable } from './day.js';
import { Textures, patient } from './load.js';
import { Lens, WIDEST } from './lens.js';
import { wall } from './shapes.js';
import { dish } from './dish.js';
import { kadhai, steam } from './hero.js';
import { city, skyline } from './city.js';
import { sky } from './sky.js';
import { Pace } from './pace.js';
import { near } from './near.js';
import nearMeta from './near.json';
import { Track, clamp, damp, mix, smooth } from './track.js';
import { CUT, HAZE, HOURS, LENGTH, PLACE, frame, shots, slim } from './timeline.js';

const UP = new Vector3(0, 0, 1);
const MELT = 0.05; // half-width of the dissolve at the match cut, in screens
const WALL = { from: -30, to: PLACE.r + 2.8 }; // the low wall behind the dishes: where it starts, where its round end begins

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
    this.renderer = renderer;
    this.lens = new Lens(renderer, small);
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, 2));
    this.camera = new PerspectiveCamera(30, 1, 0.04, 220);
    this.camera.up.copy(UP);
    this.camera.matrixAutoUpdate = false;
    this.scene = new Scene();
    this.over = new Scene(); // things right in front of the glass: they bring their own blur and are laid over the finished picture
    this.world = newWorld();
    this.mats = materials(this.world);
    this.tex = new Textures(renderer, small);
    this.white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.white.needsUpdate = true;
    this.hours = new Track(HOURS.map(([s, h]) => ({ s, v: [h] })));
    this.haze = new Track(HAZE.map(([s, a, b]) => ({ s, v: [a, b] })));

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
    const common = { tex, mats, shared, small, narrow: small || innerWidth < innerHeight };   // upright screens get the smaller lettering

    this.pump = true;
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);

    // first: only what the opening needs
    const [k, plaster] = await Promise.all([
      kadhai({ x: PLACE.k, ...common }), tex.plaster,
    ]);
    this.counter = new Mesh(new PlaneGeometry(240, 240), mats.counter({ plaster, white: this.white }));
    this.counter.matrixAutoUpdate = false;
    this.counter.frustumCulled = false;
    this.counter.renderOrder = -1;
    this.add('k', k);
    this.scene.add(this.counter);
    this.path();
    await this.warm(k);
    this.born = this.time;
    this.limit = CUT - MELT - 0.01;
    this.ready = true;
    patient();
    this.onReady();

    // then the counter, one dish at a time, while the first scene plays
    await this.bring('b', dish({ id: 'b', x: PLACE.b, ...common }).then((b) => { this.build(b, plaster); return b; }));
    this.path();
    this.limit = 4.6;
    await this.interest; // the rest of the day is for people who stay
    await near({ meta: nearMeta, ...common }).then((n) => { this.close = n; this.over.add(n.group); });
    await this.bring('p', dish({ id: 'p', x: PLACE.p, ...common }));
    this.limit = 6.7;
    await this.bring('r', dish({ id: 'r', x: PLACE.r, ...common }));
    this.limit = 8.6;
    await this.bring('c', city({ x: PLACE.c[0], y: PLACE.c[1], ...common }));
    this.far = skyline({ mats, x: PLACE.c[0], y: PLACE.c[1], small });
    this.scene.add(this.far);
    this.limit = Infinity;
    this.done = true;
  }

  async bring(id, promise) {
    const set = await promise;
    await this.warm(set);
    this.add(id, set);
    return set;
  }

  /** The low wall the names stand on. It runs behind all three dishes and ends in a half round. */
  build(b, plaster) {
    this.light = wallTable();
    const { prof, s } = b.profile;
    this.wall = new Mesh(wall(prof, s, WALL.from, WALL.to), this.mats.ledge({ table: this.light.texture, plaster, white: this.white }));
    this.wall.frustumCulled = false; this.wall.matrixAutoUpdate = false; this.wall.visible = false;
    this.scene.add(this.wall);
    const n = prof.length - 1;
    this.counter.material.uniforms.uWall.value.set(prof[n][0], prof[n][0] - prof[8][0], WALL.to, 0); // no height yet: `shadows` raises it with the wall itself
  }

  add(id, set) {
    this.sets[id] = set;
    set.group.visible = false;
    this.scene.add(set.group);
  }

  /** Compile shaders and push geometry to the GPU before a set is ever seen. */
  async warm(set) {
    const { renderer } = this;
    const scene = new Scene();
    const parent = set.group.parent;
    const was = set.group.visible;
    set.group.visible = true;
    scene.add(set.group);
    await renderer.compileAsync(scene, this.camera).catch(() => {});
    const touch = () => {
      const size = renderer.getSize(new Vector2());
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, 1, 1);
      renderer.autoClear = false;
      renderer.setRenderTarget(this.lens.sharp);
      renderer.render(scene, this.camera);
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      renderer.setScissorTest(false);
      renderer.setScissor(0, 0, size.x, size.y);
    };
    // one pixel is enough, but drawing it wipes the canvas: so it happens right before a real frame
    if (this.ready) await new Promise((ok) => { this.warming = () => { touch(); ok(); }; });
    else touch();
    set.group.visible = was;
    scene.remove(set.group);
    if (parent) parent.add(set.group);
    // it is all on the card now: from here on, what lies outside the picture is not drawn at all
    if (!set.loose) set.group.traverse((o) => {
      if (!o.isMesh) return;
      if (set.bounds) o.geometry.boundingSphere = set.bounds;
      else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      o.frustumCulled = true;
    });
  }

  // ------------------------------------------------------------------ camera path
  path() {
    if (!this.aspect || !this.sets.k) return;
    const aspect = this.width / this.seen;
    const keys = shots({ macro: this.macro() }).map((k) => ({ s: k.s, hold: k.hold, pass: k.pass, cut: k.cut, v: frame(k, aspect, this.seen, this.seen / this.height) }));
    const cut = keys.findIndex((k) => k.cut);
    this.before = new Track(keys.slice(0, cut));
    this.after = new Track(keys.slice(cut));
    this.sets.k.turn(slim(aspect) ? -0.16 : 0);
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
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    const b = this.renderer.getDrawingBufferSize(this.bs ??= new Vector2());
    this.lens.resize(b.x, b.y);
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
    const fresh = this.warming;
    if (fresh) { this.warming = null; fresh(); }
    else if (this.frozen || (this.covered && (this.skip = !this.skip))) return; // half rate behind the menu
    this.keepPace(ms);
    this.step(dt);
    if (this.ready && this.before && (!this.blocked || fresh)) this.draw();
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
    const w = 15.5; const off = this.s - this.goal; const c = (this.pull + w * off) * dt; const e = Math.exp(-w * dt);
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

    // flash of sun through the match cut
    const flare = Math.exp(-(((s - CUT) / 0.16) ** 2));
    world.gain = 1 + flare * 0.22;
    daylight(h, world);
    world.uTime.value = this.time;
    const hz = this.haze.at(s);
    world.uHaze.value.x = hz[0]; world.uHaze.value.y = hz[1];

    // who is on stage
    this.melt = sets.b ? smooth(CUT - MELT, CUT + MELT, s) : 0;
    // everything comes and goes while it is out of the picture, whatever the shape of the screen
    const gone = this.gone = this.aspect < 1 ? 9.37 : 9.9;
    const show = { k: s < CUT + MELT, b: s > CUT - MELT && s < 6.7, p: s > 4.35 && s < 8.6, r: s > 6.7 && s < gone, c: s > 8.6 };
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
    sets.r?.detail?.(s > 7.45 && s < 8.7);
    this.shadows(s, h, s >= CUT);
    this.opening(s);
    this.puri(s, dt);
    if (sets.c && show.c) {
      sets.c.update(this.time);
      sets.c.uNight.value = smooth(16.9, 18, h);
      sets.c.uLamp.value = 0.10 + 0.5 * smooth(16.4, 17.9, h);
      if (this.far) { const k = smooth(11.1, 11.9, s); this.far.visible = k > 0; this.far.material.uniforms.uShow.value = k; }
    } else if (this.far) this.far.visible = false;
    this.sky.uniforms.uDisc.value.x = smooth(10.0, 11.0, s);
    this.air(s);
    this.aim(s, dt);
    const halo = world.uHalo.value;
    halo.w = s < 1.4 && sets.k ? 0.92 * (1 - smooth(0.35, 1.2, s)) : 0;
    if (halo.w > 0) { const v = (this.hv ??= new Vector3()).set(PLACE.k, 0, 1.3 + 0.55).sub(this.camera.position).normalize(); halo.x = v.x; halo.y = v.y; halo.z = v.z; }
    this.garnish(s, dt);
  }

  /** A pinch of coriander for the rice. It falls in its own time and never hangs in the air. */
  garnish(s, dt) {
    const { r } = this.sets;
    if (!r) { this.close?.update(s, 0, this.camera); return; }
    const play = s > 7.12;
    this.fall = this.still ? +play : clamp((this.fall ?? 0) + (play ? dt / 2.1 : -dt / 0.7));
    if (s > 9.2) this.fall = 1;
    r.uFall.value = Math.max(0.001, clamp((this.fall - 0.16) / 0.84));
    r.land?.(this.fall < 1 ? r.uFall.value : 1, this.world.uSun.value);
    this.close?.update(s, this.fall, this.camera);
  }

  /** Which baked shadows lie on the counter and on the wall. after: on which side of the cut we are. */
  shadows(s, h, after) {
    const c = this.counter?.material.uniforms;
    if (!c) return;
    const { k, b, p, r, c: town } = this.sets;
    const w = this.wall?.material.uniforms;
    const pair = after ? [s < 6.7 ? b : s < this.gone ? r : null, s < 8.6 ? p : town] : [k, null];
    const place = (set, map, corner, rows, side) => {
      const f = set?.floor;
      c[map].value = f ? f.map : this.white; c[`${map}c`].value = f ? f.map.tint : this.white;
      if (f) {
        let i = f.steps.findIndex((q) => q > h);
        i = clamp(i < 0 ? f.steps.length - 1 : i, 1, f.steps.length - 1);
        c[corner].value.set(...f.corner);
        c[rows].value.set(i - 1, i, clamp((h - f.steps[i - 1]) / (f.steps[i] - f.steps[i - 1])), f.tiles);
      } else c[rows].value.w = 0;
      const e = set?.ledge;
      if (w) {
        w[map].value = e ? e.map : this.white; w[`${map}c`].value = e ? e.map.tint : this.white;
        w[side].value.set(e ? e.corner[0] : 0, e ? e.corner[1] : 1, e ? set.uT.value : 0, e ? 1 : 0);
      }
    };
    place(pair[0], 'tA', 'uAr', 'uAs', 'uA');
    place(pair[1], 'tB', 'uBr', 'uBs', 'uB');
    c.uAn.value.set(0, 0, pair[0]?.floor?.scale ?? 1, pair[1]?.floor?.scale ?? 1);
    c.uBn.value.set(p ? p.floor.tiles - 1 : 0, pair[1] && pair[1] === p ? p.uNp.value : 0);
    if (this.wall) {
      this.wall.visible = after && s < this.gone;
      c.uWall.value.w = this.wall.visible ? this.sets.b.profile.prof.at(-1)[1] : 0;
      w.uRow.value = this.light.row(h);
    }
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

  /** Five puri, dropped by a rigid-body simulation. Scroll back and they lift off again. */
  puri(s, dt) {
    const p = this.sets.p;
    if (!p?.fall) return;
    const { pose: F, frames, objects: n } = p.fall;
    const T = (frames - 1) / 60;
    const play = s > (this.aspect < 1 ? 5.46 : 5.36); // once most of the plate is in the picture
    // the fall itself is a quarter of a second: show it the way a food film would, slowed down
    const pace = play ? mix(0.34, 1.0, smooth(0.5, 0.95, this.drop)) : -mix(0.5, 2.2, smooth(0.3, 0.7, this.drop));
    this.drop = this.still ? (play ? T : 0) : clamp(this.drop + dt * pace, 0, T);
    if (s > 6.9) this.drop = T;
    if (this.drop === this.dropped) return;
    this.dropped = this.drop;
    const f = this.drop * 60; const i = Math.min(Math.floor(f), frames - 2); const t = f - i;
    const q0 = (this.q0 ??= new Quaternion()); const q1 = (this.q1 ??= new Quaternion()); const m = (this.m4 ??= new Matrix4());
    let far = 0;
    p.breads.forEach((mesh, j) => {
      const a = (i * n + j) * 7; const b = a + n * 7;
      mesh.position.set(mix(F[a], F[b], t), mix(F[a + 1], F[b + 1], t), mix(F[a + 2], F[b + 2], t));
      q0.set(F[a + 4], F[a + 5], F[a + 6], F[a + 3]); q1.set(F[b + 4], F[b + 5], F[b + 6], F[b + 3]);
      mesh.quaternion.slerpQuaternions(q0, q1, t);
      mesh.visible = this.drop > 0.001;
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
    else if (s < 5.1) { u.uAt.value.set(PLACE.b + 0.5, -0.45, 0.36); u.uSize.value.set(1.15, 1.75, 0.22); amount = 0.40 * smooth(3.3, 3.8, s) * (1 - smooth(4.7, 5.1, s)); }
    else if (s < 8) { u.uAt.value.set(PLACE.p + 0.08, -0.42, 0.36); u.uSize.value.set(1.15, 1.65, 0.22); amount = 0.36 * smooth(5.4, 5.8, s) * (1 - smooth(6.6, 7.0, s)); }
    else if (this.sets.c) { u.uAt.value.copy(this.sets.c.steam); u.uSize.value.set(0.062, 0.17, 0.007); amount = 0.9 * smooth(10.0, 10.35, s) * (1 - smooth(11.5, 12.0, s)); }   // and one more kadhai, the size of a grain of rice
    u.uAmount.value = amount;
    this.steam.mesh.visible = amount > 0.005;
  }

  aim(s, dt) {
    const { camera, look, spin } = this;
    look.x = damp(look.x, look.tx, 3.2, dt); look.y = damp(look.y, look.ty, 3.2, dt);
    this.sway = this.still ? 0 : 1;
    if (!spin.held) { spin.az += spin.vaz * dt; spin.vaz *= Math.exp(-4 * dt); spin.az = damp(spin.az, 0, 1.1, dt); spin.el = damp(spin.el, 0, 1.6, dt); }
    this.pose(s, s >= CUT);
  }

  /** Put the camera where the script says, on either side of the cut. */
  pose(s, after) {
    const { camera, look, spin, sway } = this;
    const c = (after ? this.after : this.before).at(s);
    const macro = 1 - smooth(0.05, 0.55, Math.abs(s - CUT));
    const free = 1 - macro;
    const az = c[3] + (spin.az + look.x * 0.045) * free + Math.sin(this.time * 0.31) * 0.006 * sway;
    const el = Math.min(1.45, c[4] + (spin.el - look.y * 0.022) * free + Math.sin(this.time * 0.23 + 1) * 0.004 * sway);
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

  /** Where a point of the scene lands on the page, in CSS pixels. */
  project(v, out) {
    const p = (this.pv ??= new Vector3()).copy(v).project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * this.width; out.y = (0.5 - p.y * 0.5) * this.height; out.front = p.z < 1;
    return out;
  }

  /** The point of the first plate's rim that is nearest to the visitor, wherever the camera has turned to. */
  front(out) {
    const f = (this.fv ??= new Vector3()).copy(this.camera.position).setX(this.camera.position.x - PLACE.b).setZ(0).setLength(1.504);
    return this.project(f.set(f.x + PLACE.b, f.y, 0.13), out);
  }

  /** The sun's place on the page. */
  sun(out) { return this.project((this.sv ??= new Vector3()).copy(this.world.uSun.value).multiplyScalar(90).add(this.camera.position), out); }

  /**
   * Where the kadhai (black iron, deep oil) lies behind a strip of the page. For every column in `xs` it notes at which
   * height the iron begins and at which the bhatura covers it again. The header asks, and its ink follows that line.
   */
  iron({ xs, top, end, from, to }) {
    const { k } = this.sets;
    if (!k?.group.visible) return false;
    const { elements: P } = this.camera.projectionMatrix; const { elements: M } = this.camera.matrixWorld;
    const c = this.camera.position;
    const pan = (px, py) => {
      const x = ((px / this.width) * 2 - 1 + P[8]) / P[0]; const y = (1 - (py / this.height) * 2 + P[9]) / P[5];
      const dz = M[2] * x + M[6] * y - M[10];
      if (dz > -0.01) return false;
      const dx = M[0] * x + M[4] * y - M[8]; const dy = M[1] * x + M[5] * y - M[9];
      return k.lip.some(([r, z]) => { const t = (z - c.z) / dz; return Math.hypot(c.x + dx * t - k.centre[0], c.y + dy * t - k.centre[1]) < r; });
    };
    const edge = (inside, px, a, b) => { // from outside to inside, somewhere between two heights
      if (inside(px, a)) return a;
      if (!inside(px, b)) return b;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (inside(px, m)) b = m; else a = m; }
      return b;
    };
    let any = false;
    for (let i = 0; i < xs.length; i++) { from[i] = edge(pan, xs[i], top, end); to[i] = end; any ||= from[i] < end; }
    if (!any) return false;
    if (this.s > 2.4) { const loaf = this.loaf(); for (let i = 0; i < xs.length; i++) to[i] = Math.max(from[i], edge(loaf, xs[i], top, end)); }
    return true;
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
    const melting = melt > 0.001 && melt < 0.999;
    if (melting) {
      // both sides of the cut, same framing, both out of focus, one laid over the other
      const f = this.fader(); const s = this.cam; const h = this.hours.at(s)[0];
      sets.k.group.visible = false; sets.b.group.visible = true; this.shadows(s, h, true); this.pose(Math.max(s, CUT), true); this.sky.update(camera);
      renderer.setRenderTarget(f.target); renderer.render(scene, camera);
      sets.k.group.visible = true; sets.b.group.visible = false; this.shadows(s, h, false); this.pose(Math.min(s, CUT), false);
      f.k.value = melt;
      f.mesh.visible = true;
    } else if (this.fade) this.fade.mesh.visible = false;
    if (sets.k?.group.visible && this.near > 1.7) sets.k.reflect(renderer, camera);
    this.sky.update(camera);
    renderer.setRenderTarget(lens.sharp);
    renderer.render(scene, camera);
    lens.show(this.world.uLens.value.y * 1.2);
    if (this.close?.active) { renderer.autoClear = false; renderer.render(over, camera); renderer.autoClear = true; }
  }

  fader() {
    const size = this.renderer.getDrawingBufferSize(this.bs ??= new Vector2());
    if (!this.fade) {
      const target = new WebGLRenderTarget(size.x, size.y, { depthBuffer: true, generateMipmaps: false, samples: 4 });
      const k = { value: 0 };
      const mesh = new Mesh(new PlaneGeometry(2, 2), this.mats.make('out vec2 q; void main() { vWP = position; vN = normal; q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', 'in vec2 q; uniform sampler2D tB; uniform float uK; void main() { O = vec4(texture(tB, q).rgb * uK, uK); }', { tB: { value: target.texture }, uK: k }, { ...PREMULTIPLIED, depthTest: false }));
      mesh.frustumCulled = false; mesh.renderOrder = 100; mesh.visible = false;
      this.scene.add(mesh);
      this.fade = { target, mesh, k };
    }
    if (this.fade.target.width !== size.x || this.fade.target.height !== size.y) this.fade.target.setSize(size.x, size.y);
    this.fade.mesh.visible = false;
    return this.fade;
  }

  stats() { return { ...this.renderer.info.render, textures: this.renderer.info.memory.textures, geometries: this.renderer.info.memory.geometries, textureMB: +(this.tex.bytes / 1e6).toFixed(1), ratio: this.ratio, s: this.s, hour: this.hour }; }
}

