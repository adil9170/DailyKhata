// Everything that moves through Wadala, on the ways it really takes: Harbour Line locals on their own tracks, the monorail on its beam,
// taxis, buses and cars on R.A.K. Road and the flyover. Shapes from blender/traffic.py.
import { BufferAttribute, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Sphere, Vector3 } from 'three';
import { geometry } from '../stage/load.js';
import { KINDS, PARKED } from './parked.js';

const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A polyline you can ask for "the spot after 137 metres". */
class Way {
  constructor(p) {
    const n = p.length / 3; let L = 0; const at = [0]; for (let i = 1; i < n; i++) at.push((L += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2])));
    this.length = L; this.step = 3; this.n = Math.ceil(L / 3) + 1; this.p = new Float32Array(this.n * 3);
    for (let k = 0, i = 1; k < this.n; k++) { const s = Math.min(L, k * 3); while (i < n - 1 && at[i] < s) i++; const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1); for (let c = 0; c < 3; c++) this.p[k * 3 + c] = p[i * 3 - 3 + c] * (1 - t) + p[i * 3 + c] * t; }
  }
  /** x, y, z into out. */
  spot(s, out) { const q = Math.min(this.n - 1.001, Math.max(0, s / 3)); const i = Math.floor(q); const t = q - i; const { p } = this; for (let c = 0; c < 3; c++) out[c] = p[i * 3 + c] * (1 - t) + p[i * 3 + 3 + c] * t; return out; }
}

const VERTEX = /* glsl */ `
  in vec4 color, at, tint; out vec3 vP, vN, vC; out float vA, vO; flat out int vM; flat out float vBase;
  void main() { float c = cos(at.w), s = sin(at.w); mat2 R = mat2(c, s, -s, c); vec3 p = vec3(R * position.xy, position.z) + at.xyz; vP = p; vN = vec3(R * normal.xy, normal.z); vO = normal.w; vM = int(color.a * 255. / 15.9375 + .5); vC = vM == 2 ? color.rgb * tint.rgb : color.rgb; vA = tint.a; vBase = at.z; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const FRAGMENT = /* glsl */ `
  in vec3 vP, vN, vC; in float vA, vO; flat in int vM; flat in float vBase; uniform float uHead;
  void main() {
    if (vA < .5 && hash(gl_FragCoord.xy) > vA * 2.) discard;
    vec3 n = normalize(vN), V = normalize(cameraPosition - vP), c = lin(vC); float s = sunlit(vP, n), nl = max(dot(n, uSunDir), 0.), open = clamp(vO, 0., 1.); vec3 L = ambient(n, open) + uSunCol * nl * s, o = c * (L + lamplight(vP, n)) * .3183;
    float f0 = vM == 1 ? .10 : vM == 2 ? .05 : vM == 5 ? .35 : 0.; if (f0 > 0.) { vec3 r = reflect(-V, n); float f = f0 + (1. - f0) * pow(1. - max(dot(n, V), 0.), 5.); vec3 m = r.z > 0. ? mix(hazeAt(r), uHigh, 1. - exp(-r.z * 3.1)) : uBounce * .4; o += (m * open + uSunCol * s * pow(max(dot(r, uSunDir), 0.), 160.) * 4.) * f; }
    float on = uHead * step(vA, 1.5);                                          // whoever has parked has switched off the lights
    if (vM == 3) o += vec3(1., .86, .62) * on; if (vM == 4) o += vec3(.9, .05, .02) * on * .6; if (vM == 1) o += vec3(1., .74, .42) * on * .06;
    O = done(o, vP);
  }`;
// the same thing laid flat on the road along the sun: the shadow of something the still shadow pictures know nothing about
const FLAT = /* glsl */ `
  in vec4 color, at, tint; uniform vec3 uSunDir; uniform float uFloor; out vec3 vP; out float vA;
  void main() { float c = cos(at.w), s = sin(at.w); vec3 p = vec3(mat2(c, s, -s, c) * position.xy, position.z) + at.xyz; float z = uFloor < 0. ? at.z + .03 : uFloor; p -= uSunDir * max(p.z - z, 0.) / uSunDir.z; p.z = z; vP = p; vA = tint.a; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.z -= .00004 * gl_Position.w; }`;
const SHADE = 'in vec3 vP; in float vA; uniform float uDeep; void main() { float s = sunlit(vP, vec3(0., 0., 1.)); vec3 v = vP - cameraPosition; O = vec4(film(distant(vec3(.012, .015, .028), vP)), .62 * s * uDeep * min(vA, 1.) * exp(-thick(vP))); if (O.a < .01) discard; }';

// and the dark that lives under every car, sun or no sun: without it a car in the shade floats
const UNDER = /* glsl */ `
  in vec4 at, tint; out vec3 vP; out vec4 vQ; out float vA;
  void main() { float c = cos(at.w), s = sin(at.w); vQ = vec4(position.xy * (tint.xy + .46), tint.xy); vP = vec3(mat2(c, s, -s, c) * vQ.xy, .02) + at.xyz; vA = min(tint.a, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); gl_Position.z -= .00003 * gl_Position.w; }`;
const DIM = 'in vec3 vP; in vec4 vQ; in float vA; void main() { float k = 1. - smoothstep(.05, .70, length(max(abs(vQ.xy) - vQ.zw + .25, 0.))); O = vec4(film(distant(vec3(.010, .011, .016), vP)), .80 * k * vA * exp(-thick(vP))); if (O.a < .01) discard; }';

export function traffic({ part, way, routes, make, add, small, sun }) {
  const ways = {}; let o = 0; for (const [n, kind, , lanes] of routes) { const w = new Way(way.array.subarray(o * 3, (o + n) * 3)); w.lanes = lanes; (ways[kind] ??= []).push(w); o += n; }
  const uHead = { value: 0 }; const uDeep = { value: 1 }; const r = dice(8); const fleet = new Map();
  /** White is never quite white: older, dustier, a little creamier or cooler, but never pink. */
  const coat = (d) => { const l = 0.80 + d() * 0.30; const w = (d() - 0.4) * 0.09; d(); return [l * (1 + w), l, l * (1 - w)]; };
  const put = (kind, item) => { if (!fleet.has(kind)) fleet.set(kind, []); fleet.get(kind).push(item); };

  // locals: twelve coaches, a cab at either end, one every few hundred metres on both lines
  const COACH = 20.9; const rail = ways.rail ?? []; const N = small ? 8 : 12;
  rail.forEach((w, i) => { const sense = i % 2 ? -1 : 1; const every = w.length / (small ? 2 : 3); for (let k = 0; k * every < w.length - 100; k++) for (let c = 0; c < N; c++) put(c === 0 || c === N - 1 ? 'cab' : 'coach', { w, s: k * every + i * 260 - sense * c * COACH, v: sense * (i % 2 ? 13 : 11), flip: c === N - 1, long: 7.2, tint: [1, 1, 1] }); });
  (ways.park ?? []).slice(0, small ? 2 : 4).forEach((w, i) => { const n = Math.min(12, Math.floor(w.length / COACH) - 2); const s0 = w.length * 0.5 - (n * COACH) / 2; for (let c = 0; c < n; c++) put(c === 0 || c === n - 1 ? 'cab' : 'coach', { w, s: s0 + c * COACH, v: 0, flip: c === 0, long: 7.2, tint: i % 3 ? [1, 1, 1] : [0.86, 0.80, 0.72] }); });
  (ways.mono ?? []).forEach((w, i) => { const sense = i ? -1 : 1; for (let k = 0; k < (small ? 2 : 3); k++) for (let c = 0; c < 4; c++) put(c === 0 || c === 3 ? 'nose' : 'pod', { w, s: k * (w.length / 3) + i * 400 + 200 - sense * c * 10.9, v: sense * 9, flip: c === 3, long: 3.4, tint: [1, 1, 1], floor: 0.2 }); });
  // A road that ends on another one ends at the lights: whoever is on it waits for green, instead of vanishing at the crossing.
  const crosses = (w) => { const e = w.spot(w.length, [0, 0, 0]); const q = [0, 0, 0]; return ways.road.some((v) => { if (v !== w) for (let s = 45; s < v.length - 45; s += 3) { v.spot(s, q); if (Math.hypot(q[0] - e[0], q[1] - e[1]) < 8) return true; } return false; }); };
  const wait = dice(3); const QUEUE = ['taxi', 'white', 'bike', 'van', 'taxi', 'silver', 'taxi', 'bus', 'white', 'red'];
  // the road: drive on the left, keep your distance
  (ways.road ?? []).forEach((w, i) => {
    if (i > 1 && crosses(w)) { w.lanes.forEach((side, l) => { let s = w.length - 17; for (let k = 0; k < 5; k++) { const kind = QUEUE[(k * 2 + l * 5 + (k > 2)) % QUEUE.length]; const long = kind === 'bus' ? 10 : kind === 'bike' ? 2.4 : 4.4; s -= long / 2; put(kind, { w, s, v: 0, side, long: kind === 'bus' ? 3.4 : 1.4, tint: coat(wait) }); s -= long / 2 + 1.5 + wait() * 1.6; } }); return; }
    const both = i < 2; let s = r() * 20; const lanes = both ? [-2.6, 2.6] : w.lanes;
    lanes.forEach((side, l) => { for (s = r() * 30; s < w.length; s += (13 + r() * 46) * (small ? 1.7 : 1)) { const q = r(); const kind = q < 0.30 ? 'taxi' : q < 0.48 ? 'white' : q < 0.60 ? 'silver' : q < 0.67 ? 'red' : q < 0.74 ? 'van' : q < 0.82 ? 'bus' : 'bike'; const sense = both && l === 0 ? -1 : 1;
      put(kind, { w, s, v: sense * (kind === 'bus' ? 7.4 : 8.2) * (0.96 + 0.08 * l), side: side + (kind === 'bike' ? 0.5 : 0), long: kind === 'bus' ? 3.4 : 1.4, tint: kind === 'white' || kind === 'silver' ? coat(r) : [1, 1, 1] }); if (kind === 'bus') s += 9; } });
  });

  // and those that stand in the yards
  PARKED.forEach(([k, x, y, az], i) => { if (small && i % 2) return; put(KINDS[k], { at: [x, y, 0.18, (az * Math.PI) / 180], v: 0, tint: k < 2 ? coat(wait) : [0.92, 0.92, 0.92] }); });

  // Close by, a car has mirrors and a driver's window; from three streets away it is a bonnet, a roof and a glint. A few boxes will do, in the colours
  // of the real thing as they run together at that distance: from above, from the front, from the side, every storey of it for itself.
  const block = (kind) => {
    const { attrs, index } = part[kind]; const src = attrs.position.array; const ink = attrs.color.array; const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < src.length; i++) { lo[i % 3] = Math.min(lo[i % 3], src[i]); hi[i % 3] = Math.max(hi[i % 3], src[i]); }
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
    const g = new InstancedBufferGeometry(); const p = []; const n = []; const c = []; const idx = []; const SIDES = [[[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[3, 0, 4, 7], [-1, 0, 0]]];
    const box = (x0, x1, w, z0, z1, inset = 0) => {
      const q = [[x0, -w, z0], [x1, -w, z0], [x1, w, z0], [x0, w, z0], [x0 + inset, -w + inset * 0.3, z1], [x1 - inset, -w + inset * 0.3, z1], [x1 - inset, w - inset * 0.3, z1], [x0 + inset, w - inset * 0.3, z1]];
      for (const [f, N] of SIDES) { const o = p.length / 3; const own = N[2] ? tone(N, z1 - H * (long ? 0.4 : 0.2), z1 + 0.05) : tone(N, z0 - 0.05, z1 + 0.05); const { col } = own ?? tone([0, 1, 0], z0, z1) ?? { col: [90, 90, 90, 0] }; const way = own?.way ?? N.map((q) => q * 127); for (const k of f) { p.push(...q[k]); n.push(...way, 110); c.push(...col); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    };
    g.userData.half = [L / 2 - 0.14, kind === 'bike' ? 0.16 : w - 0.1]; const z = (k) => lo[2] + H * k;
    if (long) { box(lo[0], hi[0], w, z(0.08), z(0.47)); box(lo[0] + 0.05, hi[0] - 0.05, w - 0.03, z(0.47), z(0.74)); box(lo[0], hi[0], w, z(0.74), hi[2], 0.18); }
    else if (kind === 'bike') { box(lo[0], hi[0], 0.13, 0.05, 0.82); box(-0.45, 0.15, 0.22, 0.8, 1.55, 0.1); }
    else { const full = kind === 'van'; box(lo[0], hi[0], w, z(0.13), z(0.6)); box(lo[0] + L * (full ? 0.02 : 0.1), hi[0] - L * (full ? 0.08 : 0.24), w - 0.06, z(0.6), hi[2], full ? 0.16 : 0.34); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(n), 4, true)); g.setAttribute('color', new BufferAttribute(new Uint8Array(c), 4, true)); g.setIndex(idx); return g;
  };
  const live = []; const a = [0, 0, 0]; const b = [0, 0, 0];
  const body = make(VERTEX, FRAGMENT, { uHead }); const lay = (floor) => make(FLAT, SHADE, { uDeep, uFloor: { value: floor } }, { transparent: true, depthWrite: false });
  const low = lay(-1); const high = lay(0.2); const onRoad = (kind) => !['coach', 'cab', 'pod', 'nose'].includes(kind);
  const share = (g, n) => { const at = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage); const tint = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage); g.setAttribute('at', at); g.setAttribute('tint', tint); return { g, at, tint, n: 0 }; };
  for (const [kind, items] of fleet) {
    const src = geometry(part[kind]); const g = new InstancedBufferGeometry(); g.setIndex(src.index); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, src.getAttribute(k));
    const near = share(g, items.length); const plain = block(kind); const far = share(plain, items.length); const flat = new InstancedBufferGeometry(); flat.setIndex(plain.index); for (const k of ['position', 'normal', 'color']) flat.setAttribute(k, plain.getAttribute(k)); const cast = share(flat, items.length);
    add(near.g, body, null).renderOrder = 1; add(far.g, body, null).renderOrder = 1; add(cast.g, items[0].floor ? high : low, null).renderOrder = 2;
    const rail = kind === 'coach' || kind === 'cab'; live.push({ items, near, far, cast, half: onRoad(kind) ? plain.userData.half : null, reach: (rail ? 260 : kind === 'pod' || kind === 'nose' ? 200 : kind === 'bus' ? 140 : 120) * (small ? 0.6 : 1), shade: rail ? 900 : 420 });
  }
  const flat = new InstancedBufferGeometry(); flat.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); flat.setAttribute('normal', new BufferAttribute(new Float32Array(16), 4)); flat.setIndex([0, 1, 2, 0, 2, 3]);
  const under = share(flat, live.reduce((n, f) => n + (f.half ? f.items.length : 0), 0)); add(under.g, make(UNDER, DIM, {}, { transparent: true, depthWrite: false }), null).renderOrder = 2;
  const write = (set, x, y, z, w, q, fade) => { const i = set.n++ * 4; const A = set.at.array; const T = set.tint.array; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = w; T[i] = q.tint[0]; T[i + 1] = q.tint[1]; T[i + 2] = q.tint[2]; T[i + 3] = fade; };
  const dim = (x, y, z, w, half, fade) => { const i = under.n++ * 4; const A = under.at.array; const T = under.tint.array; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = w; T[i] = half[0]; T[i + 1] = half[1]; T[i + 3] = fade; };
  const send = (set) => { set.g.instanceCount = set.n; for (const k of ['at', 'tint']) { set[k].clearUpdateRanges(); set[k].addUpdateRange(0, set.n * 4); set[k].needsUpdate = true; } };
  const view = new Frustum(); const both = new Matrix4(); const ball = new Sphere(new Vector3(), 13);
  // The sun is low: two metres up throws a shadow seven metres away, and the monorail throws one across the street. It is in the picture long before the train is.
  const lean = [sun.x / sun.z, sun.y / sun.z]; const veil = new Sphere(new Vector3(), 11 + 2 * Math.hypot(...lean));
  /** Puts everything where it is after t seconds, as seen by this camera. */
  function drive(t, camera, reach = small ? 1400 : 2600) {
    const eye = camera.position; view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    under.n = 0;
    for (const f of live) {
      f.near.n = f.far.n = f.cast.n = 0;
      for (const q of f.items) {
        if (q.at) {
          const [x, y, z, w] = q.at; const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z); if (d > 520) continue; ball.center.set(x, y, z); if (!view.intersectsSphere(ball)) continue;
          write(d < f.reach ? f.near : f.far, x, y, z, w, q, 2); write(f.cast, x, y, z, w, q, 2); if (d < 260) dim(x, y, z, w, f.half, 1); continue;
        }
        const L = q.w.length; let s = q.s + q.v * t; s -= Math.floor(s / L) * L; q.w.spot(s, a); const d = Math.hypot(a[0] - eye.x, a[1] - eye.y, a[2] - eye.z); if (d > reach) continue; ball.center.set(a[0], a[1], a[2]); const seen = view.intersectsSphere(ball);
        const floor = q.floor ?? a[2]; const up = a[2] - floor + 2; veil.center.set(a[0] - lean[0] * up, a[1] - lean[1] * up, floor); const cast = d < f.shade && view.intersectsSphere(veil); if (!seen && !cast) continue;
        q.w.spot(s - q.long, a); q.w.spot(s + q.long, b); const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; const side = q.side ?? 0; const back = q.v < 0 !== !!q.flip;
        const x = (a[0] + b[0]) / 2 + (dy / l) * side; const y = (a[1] + b[1]) / 2 - (dx / l) * side; const z = (a[2] + b[2]) / 2; const w = Math.atan2(dy, dx) + (back ? Math.PI : 0); const fade = q.v ? Math.min(1, Math.max(0, Math.min(s, L - s) / 14 - 0.3)) : 1;
        if (cast) write(f.cast, x, y, z, w, q, fade); if (!seen) continue;
        write(d < f.reach ? f.near : f.far, x, y, z, w, q, fade); if (f.half && d < 260) dim(x, y, z, w, f.half, fade);
      }
      send(f.near); send(f.far); send(f.cast);
    }
    send(under);
  }
  return { drive, uHead, uDeep };
}
