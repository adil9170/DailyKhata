// Renderer, loading order, scroll-driven scene graph and frame pacing.
import {
  DataTexture, LinearSRGBColorSpace, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Scene,
  Vector2, Vector3, WebGLRenderTarget, WebGLRenderer,
} from 'three';
import { materials } from './materials.js';
import { daylight, newWorld } from './day.js';
import { Textures, patient } from './load.js';
import { dish } from './dish.js';
import { kadhai, steam } from './hero.js';
import { city, skyline } from './city.js';
import { sky } from './sky.js';
import { near } from './near.js';
import nearMeta from './near.json';
import { Track, clamp, damp, mix, smooth } from './track.js';
import { CUT, HAZE, HOURS, LENGTH, PLACE, frame, shots } from './timeline.js';

const EYES = { b: [0, -7.4, 3.3], p: [0.6, -7.2, 3.9], r: [-0.15, -3.6, 7.4] };
const WORDS = { b: { h: 1.75, y: 2.35 }, p: { h: 1.75, y: 2.35 }, r: { h: 1.6, y: 2.55 } };
const UP = new Vector3(0, 0, 1);
const MELT = 0.05; // half-width of the dissolve at the match cut, in screens

export class Stage {
  constructor(canvas, { onReady = () => {}, onFrame = () => {}, small = false, still = false }) {
    this.canvas = canvas;
    this.small = small;
    this.still = still; // no idle movement, no easing: used for test shots and posters
    this.read = () => this.goal; // the page replaces this with its scroll position
    this.interest = null; // the page may set a promise here: later scenes load once it resolves
    this.limit = 0; // how far the story is loaded
    this.blocked = false;
    this.front = new Vector3(PLACE.b, -1.62, 0);
    this.onFrame = onFrame;
    this.onReady = onReady;
    this.s = 0;
    this.goal = 0;
    this.time = 0;
    this.born = 0;
    this.spin = { az: 0, el: 0, vaz: 0, held: false };
    this.look = { x: 0, y: 0, tx: 0, ty: 0 };
    this.drop = 0;
    this.sets = {};

    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    renderer.outputColorSpace = LinearSRGBColorSpace; // shaders write final colour themselves
    renderer.info.autoReset = false;
    this.renderer = renderer;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.ratio = this.maxRatio;
    this.camera = new PerspectiveCamera(30, 1, 0.04, 220);
    this.camera.up.copy(UP);
    this.camera.matrixAutoUpdate = false;
    this.scene = new Scene();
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
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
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
      hero: () => tex.get('hero_nrm', { half: true, srgb: false }).then(async (nrm) => ({ ...(await maps('bhatura5')), nrm })),
      lemon: () => (once.lemon ??= tex.get('lemon_alb')),
    };
    tex.plaster = tex.get('plaster', { srgb: false, repeat: true, aniso: true, half: true });
    const common = { tex, mats, shared, small, narrow: small || innerWidth < innerHeight };   // upright screens get the smaller lettering

    this.pump = true;
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);

    // first: only what the opening needs
    const [k, plaster] = await Promise.all([
      kadhai({ x: PLACE.k, eye: [1.6, -9.6, 8.4], ...common }), tex.plaster,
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
    await this.bring('b', dish({ id: 'b', x: PLACE.b, eye: EYES.b, letters: WORDS.b, ...common }));
    this.path();
    this.limit = 4.6;
    await this.interest; // the rest of the day is for people who stay
    await near({ meta: nearMeta, ...common }).then((n) => { this.close = n; this.scene.add(n.group); });
    await this.bring('p', dish({ id: 'p', x: PLACE.p, eye: EYES.p, letters: WORDS.p, extra: { empty: true }, ...common }));
    this.limit = 6.7;
    await this.bring('r', dish({ id: 'r', x: PLACE.r, eye: EYES.r, letters: WORDS.r, ...common }));
    this.limit = 8.6;
    await this.bring('c', city({ x: PLACE.c[0], y: PLACE.c[1], ...common }));
    const far = skyline({
      mats,
      count: small ? 90 : 150,
      // towers of the island city, west of the model, fading into the sunset
      at: (rnd) => {
        const a = (rnd() - 0.5) * 2.5 + 0.31;
        const d = 8.6 + Math.pow(rnd(), 0.7) * 22;
        return { x: PLACE.c[0] + Math.cos(a) * d, y: PLACE.c[1] + Math.sin(a) * d, w: 0.35 + rnd() * 0.6, d: 0.35 + rnd() * 0.5, h: 0.5 + Math.pow(rnd(), 2.2) * (1.2 + d * 0.11), yaw: rnd() * 3, f: 0.5 * Math.exp(-(d - 8) / 13) };
      },
    });
    this.sets.c.group.add(far);
    this.limit = Infinity;
    this.done = true;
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
      renderer.render(scene, this.camera);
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
  }

  // ------------------------------------------------------------------ camera path
  path() {
    if (!this.aspect || !this.sets.k) return;
    const keys = shots({ macro: this.macro(), shop: this.sets.c?.shop }).map((k) => ({ s: k.s, hold: k.hold, cut: k.cut, v: frame(k, this.width / this.seen, this.seen, this.seen / this.height) }));
    const cut = keys.findIndex((k) => k.cut);
    this.before = new Track(keys.slice(0, cut));
    this.after = new Track(keys.slice(cut));
  }

  /**
   * The two sides of the match cut: the same camera, relative to the same patch of the same loaf.
   * In the kadhai the loaf lies flat, on the plate it leans, so the second camera leans with it.
   */
  macro() {
    const D = Math.PI / 180;
    const { k, b } = this.sets;
    const yaw = 95 * D;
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
    const size = [1.02, 0.6];
    const dist = 1.0;
    const a = { at: at.toArray(), az: -7 * D, el: 47 * D, dist, size, roll: 0 };
    if (!b) return { a, b: a };
    const mesh = b.breads[0];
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
    this.sharpen(this.ratio);
  }

  /** Pixels per point: the only thing that ever gives way on a slow phone. */
  sharpen(ratio) {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.dirty = true;
  }

  /** Be there now, without passing everything in between. */
  jump(s) { this.goal = s; this.s = s; this.cam = Math.min(s, this.limit); }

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
    this.pace(ms);
    this.step(dt);
    if (this.ready && this.before && (!this.blocked || fresh)) this.draw();
    this.onFrame(this);
  }

  /** Hold the display's own refresh rate by trading resolution, never motion. */
  pace(ms) {
    if (ms > 200 || !this.done) return;
    const p = (this.pacing ??= { n: 0, sum: 0, best: 100, rest: 0, up: 0 });
    p.best = Math.min(p.best, Math.max(ms, 4));
    p.n++; p.sum += ms;
    if (p.n < 45) return;
    const average = p.sum / p.n;
    p.n = 0; p.sum = 0;
    const target = Math.max(p.best, 6.9);
    const floor = Math.min(1, this.maxRatio);
    if (average > Math.max(target * 1.28, 9.5) && this.ratio > floor) { p.rest = 0; p.up++; this.sharpen(Math.max(floor, this.ratio * 0.86)); }
    else if (average < target * 1.06 && ++p.rest > 12 && p.up < 3 && this.ratio < this.maxRatio) { p.rest = 0; this.sharpen(Math.min(this.maxRatio, this.ratio * 1.1)); }
  }

  step(dt) {
    const { world, sets } = this;
    this.s = this.still ? this.goal : damp(this.s, this.goal, 7.5, dt);
    if (Math.abs(this.s - this.goal) < 0.00004) this.s = this.goal;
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
    const show = { k: s < CUT + MELT, b: s > CUT - MELT && s < 5.75, p: s > 4.35 && s < 7.75, r: s > 6.3 && s < 9.75, c: s > 8.35 };
    for (const id in sets) {
      const set = sets[id];
      set.group.visible = show[id];
      if (!show[id]) continue;
      const t = clamp((h - set.times[0]) / (set.times[1] - set.times[0]));
      set.uT.value = t;
      // baked light is absolute: carry it to the exact minute the counter shows
      const b0 = set.base[0]; const b1 = set.base[1]; const L = world.uTableL.value;
      set.uLift.value.set(L.x / mix(b0.x, b1.x, t), L.y / mix(b0.y, b1.y, t), L.z / mix(b0.z, b1.z, t));
    }
    this.shadows(s);
    this.opening(s, dt, flare);
    this.puri(s, dt);
    if (sets.c && show.c) {
      sets.c.update(this.time);
      sets.c.uNight.value = smooth(16.9, 18, h);
      sets.c.uLamp.value = 0.10 + 0.5 * smooth(16.4, 17.9, h);
    }
    this.sky.uniforms.uDisc.value.x = smooth(9.6, 10.6, s);
    this.air(s);
    this.aim(s, dt);
    const halo = this.sky.uniforms.uHalo.value;
    halo.w = s < 1.4 && sets.k ? 0.92 * (1 - smooth(0.35, 1.2, s)) : 0;
    if (halo.w > 0) { const v = (this.hv ??= new Vector3()).set(PLACE.k, 0, 1.3 + 0.55).sub(this.camera.position).normalize(); halo.x = v.x; halo.y = v.y; halo.z = v.z; }
    this.garnish(s, dt);
  }

  /** A pinch of coriander for the rice. It falls in its own time and never hangs in the air. */
  garnish(s, dt) {
    const { r } = this.sets;
    if (!r) return;
    const play = s > 7.12;
    this.fall = this.still ? +play : clamp((this.fall ?? 0) + (play ? dt / 2.1 : -dt / 0.7));
    if (s > 9.2) this.fall = 1;
    r.uFall.value = Math.max(0.001, clamp((this.fall - 0.16) / 0.84));
    this.close?.update(s, this.fall, this.camera);
  }

  shadows(s) {
    const u = this.counter?.material.uniforms;
    if (!u) return;
    const { k, b, p, r } = this.sets;
    const slot = s < CUT ? 'k' : 'p';
    if (slot === 'k') {
      u.tA0.value = k.shadow.a; u.tA1.value = k.shadow.b; u.uA.value.set(...k.centre, 1, k.uT.value); u.uAs.value = k.region; u.uA2.value.copy(k.shadow.scale); u.uAn.value = 0;
    } else if (p && s < 7.75) {
      u.tA0.value = p.shadow.a; u.tA1.value = p.shadow.b; u.tAn.value = p.shadow.n; u.uAn.value = p.uNp.value; u.uA.value.set(p.x, 0, 1, p.uT.value); u.uAs.value = 10; u.uA2.value.set(p.shadow.scale, p.shadow.scale);
    } else {
      u.tA0.value = u.tA1.value = this.white; u.uAn.value = 0; u.uA2.value.set(1, 1); u.uAs.value = 10;
    }
    const other = s < CUT ? null : s < 5.75 ? b : r;
    if (other) { u.tB0.value = other.shadow.a; u.tB1.value = other.shadow.b; u.uB.value.set(other.x, 0, other.shadow.scale, other.uT.value); }
    else { u.tB0.value = u.tB1.value = this.white; u.uB.value.set(0, 0, 1, 0); }
  }

  /** The first minute: dough rises like a sun, then turns out to be breakfast. */
  opening(s, dt, flare) {
    const { k, b } = this.sets;
    if (b) b.breads[0].material.uniforms.uMacro.value = 1 - smooth(0.9, 2.8, this.near ?? 9);
    if (!k?.group.visible) return;
    const u = k.loaf.uniforms;
    const age = this.time - this.born;
    const rise = this.still ? 1 : 1 - Math.pow(1 - clamp((age - 0.15) / 3.4), 3);
    u.uPuff.value = this.still ? 1 : clamp((age - 0.5) / 3.6);
    u.uPos.value.z = k.loaf.pos[2] - (1 - rise) * 0.95;
    const glow = 1 - smooth(0.42, 1.28, s);
    u.uGlow.value = glow;
    k.oil.uSea.value = 1 - smooth(0.5, 1.35, s);
    u.uMacro.value = 1 - smooth(0.9, 2.8, this.near ?? 9);
    if (b) {
      const m = b.breads[0].material.uniforms;
      u.tS0.value = m.tL0.value; u.tS1.value = m.tL1.value; u.uSS.value = m.uLS.value;
      u.uSwap.value = smooth(CUT - 0.42, CUT - 0.03, s);
    }
  }

  /** Five puri, dropped by a rigid-body simulation. Scroll back and they lift off again. */
  puri(s, dt) {
    const p = this.sets.p;
    if (!p?.frames) return;
    const T = (p.frameCount - 1) / 60;
    const play = s > 5.34;
    // the fall itself is a fifth of a second: show it the way a food film would, slowed down
    const pace = play ? mix(0.30, 1.1, smooth(0.22, 0.7, this.drop)) : -mix(0.42, 3.2, smooth(0.2, 0.6, this.drop));
    this.drop = this.still ? (play ? T : 0) : clamp(this.drop + dt * pace, 0, T);
    if (s > 6.9) this.drop = T;
    const f = this.drop * 60; const i = Math.min(Math.floor(f), p.frameCount - 2); const t = f - i;
    p.uNp.value = 1 - smooth(0.035, 0.2, this.drop / T);
    if (this.drop === this.dropped) return;
    this.dropped = this.drop;
    const n = p.breads.length;
    const q0 = (this.q0 ??= new Quaternion()); const q1 = (this.q1 ??= new Quaternion()); const m = (this.m4 ??= new Matrix4());
    p.breads.forEach((mesh, j) => {
      const a = (i * n + j) * 7; const b = a + n * 7; const F = p.frames;
      mesh.position.set(mix(F[a], F[b], t), mix(F[a + 1], F[b + 1], t), mix(F[a + 2], F[b + 2], t));
      q0.set(F[a + 4], F[a + 5], F[a + 6], F[a + 3]); q1.set(F[b + 4], F[b + 5], F[b + 6], F[b + 3]);
      mesh.quaternion.slerpQuaternions(q0, q1, t);
      mesh.visible = this.drop > 0.001;
      mesh.material.uniforms.uRot.value.setFromMatrix4(m.makeRotationFromQuaternion(mesh.quaternion));
    });
  }

  air(s) {
    const u = this.steam.uniforms;
    let amount = 0;
    if (s < CUT) { u.uAt.value.set(PLACE.k, 0.25, 1.3 + 0.62); u.uSize.value.set(1.9, 2.6, 0.46); amount = mix(0.20, 0.34, smooth(0.6, 1.5, s)) * (1 - smooth(2.2, 2.7, s)) * clamp((this.time - this.born - 1.4) / 2); }
    else if (s < 5.1) { u.uAt.value.set(PLACE.b + 0.5, -0.45, 0.36); u.uSize.value.set(1.15, 1.75, 0.22); amount = 0.40 * smooth(3.3, 3.8, s) * (1 - smooth(4.7, 5.1, s)); }
    else { u.uAt.value.set(PLACE.p + 0.08, -0.42, 0.36); u.uSize.value.set(1.15, 1.65, 0.22); amount = 0.36 * smooth(5.4, 5.8, s) * (1 - smooth(6.6, 7.0, s)); }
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
  }

  /** Where a point of the scene lands on the page, in CSS pixels. */
  project(v, out) {
    const p = (this.pv ??= new Vector3()).copy(v).project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * this.width; out.y = (0.5 - p.y * 0.5) * this.height; out.front = p.z < 1;
    return out;
  }

  /** The sun's place on the page. */
  sun(out) { return this.project((this.sv ??= new Vector3()).copy(this.world.uSun.value).multiplyScalar(90).add(this.camera.position), out); }

  /** Is the kadhai's black iron behind this point of the page? The header asks, and turns cream for that moment. */
  iron(px, py) {
    const { k } = this.sets;
    if (!k?.group.visible) return false;
    const c = this.camera.position;
    const d = (this.iv ??= new Vector3()).set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2, 0.5).unproject(this.camera).sub(c).normalize();
    if (d.z > -0.02) return false;
    // the loaf itself, close enough to an ellipsoid, stands in front
    const base = k.group.position.z;
    const { pos, scale } = k.loaf;
    const e = [scale[0] * 1.19, scale[1] * 1.05, scale[2] * 0.433];
    const o = [(c.x - k.group.position.x - pos[0]) / e[0], (c.y - pos[1]) / e[1], (c.z - base - pos[2] - scale[2] * 0.28) / e[2]];
    const n = [d.x / e[0], d.y / e[1], d.z / e[2]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (dot(o, n) ** 2 > dot(n, n) * (dot(o, o) - 1)) return false;
    const reach = (z) => { const t = (base + z - c.z) / d.z; return Math.hypot(c.x + d.x * t - k.centre[0], c.y + d.y * t - k.centre[1]); };
    return reach(0.6) < 4 && reach(0) > k.oilr; // inside the rim, and not yet oil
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
    const { renderer, scene, camera, sets, melt } = this;
    renderer.info.reset();
    const melting = melt > 0.001 && melt < 0.999;
    if (melting) {
      // both sides of the cut, same framing, one laid over the other
      const f = this.fader(); const s = this.cam;
      sets.k.group.visible = false; this.pose(Math.max(s, CUT), true); this.sky.update(camera);
      renderer.setRenderTarget(f.target); renderer.render(scene, camera); renderer.setRenderTarget(null);
      sets.k.group.visible = true; sets.b.group.visible = false; this.pose(Math.min(s, CUT), false);
      f.k.value = melt;
      f.mesh.visible = true;
    } else if (this.fade) this.fade.mesh.visible = false;
    if (sets.k?.group.visible && this.near > 1.4) sets.k.reflect(renderer, camera);
    this.sky.update(camera);
    renderer.render(scene, camera);
  }

  fader() {
    const size = this.renderer.getDrawingBufferSize(this.bs ??= new Vector2());
    if (!this.fade) {
      const target = new WebGLRenderTarget(size.x, size.y, { depthBuffer: true, generateMipmaps: false });
      const k = { value: 0 };
      const mesh = new Mesh(new PlaneGeometry(2, 2), this.mats.make('out vec2 q; void main() { vWP = position; vN = normal; q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', 'in vec2 q; uniform sampler2D tB; uniform float uK; void main() { O = vec4(texture(tB, q).rgb, uK); }', { tB: { value: target.texture }, uK: k }, { transparent: true, depthTest: false, depthWrite: false }));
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

