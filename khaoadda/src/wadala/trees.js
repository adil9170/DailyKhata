// Fifteen thousand trees. A crown is a handful of leaf clusters (blender/leaves.py) that always turn to the camera,
// each lit like the little ball of leaves it is: so crowns stay full and soft from the side, from above, and in between.
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Vector3 } from 'three';

const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** width of the crown and where it begins, as shares of the tree's height; how flat its top is; which clusters it is made of */
const KINDS = [
  { wide: 1.18, from: 0.34, flat: 0.62, tiles: [0, 0, 2] }, // rain tree: a broad umbrella
  { wide: 0.80, from: 0.26, flat: 0.95, tiles: [1, 1, 0] }, // mango, peepal: round and dense
  { wide: 0.40, from: 0.12, flat: 1.5, tiles: [1, 0, 1] },  // ashoka: slim
];

/** One crown: n clusters over a dome, some inside it. Per corner: centre, corner, size, roll, tile, openness. */
function crown({ wide, from, flat, tiles }, n, seed) {
  const r = dice(seed); const at = []; const c = []; const s = []; const idx = [];
  const big = wide * (n > 30 ? 0.36 : n > 9 ? 0.54 : 0.80) * (wide < 0.5 ? 1.25 : 1);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n; const up = 1 - 1.42 * k; const a = i * 2.39996 + r() * 0.7; const q = Math.sqrt(Math.max(0, 1 - Math.max(up, -0.2) ** 2)) * (0.92 + r() * 0.16);
    const inner = r() < 0.2 ? 0.55 : 1; const R = (wide * 0.5 - big * 0.30) * inner; const x = Math.cos(a) * q * R; const y = Math.sin(a) * q * R;
    const half = (1 - from) * 0.5; const z = from + half + (up > 0 ? Math.pow(up, flat < 1 ? 0.8 : 1) : up * 0.9) * (half - big * 0.26) * (0.94 + r() * 0.12) * inner;
    const size = big * (0.82 + r() * 0.42) * (up < -0.1 ? 0.86 : 1); const roll = r() * 6.283; const tile = tiles[(r() * 3) | 0]; const open = Math.min(1, Math.max(0.16, 0.42 + 0.58 * up)) * (inner < 1 ? 0.55 : 1);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(x, y, z); c.push(u, v, size * 0.5, roll); s.push(tile, open, x / (wide * 0.5), y / (wide * 0.5)); }
    const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { at, c, s, idx, count: n * 4 };
}

/** Coconut palm: a leaning trunk is left out from up here; sixteen fronds that rise, arch and hang. */
function palm(n, seed) {
  const r = dice(seed); const at = []; const c = []; const s = []; const idx = []; let o = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996; const lift = 0.95 - (i / n) * 1.35 + r() * 0.15; const L = 0.40 * (0.9 + r() * 0.25); const w = 0.105; let x = 0; let z = 0.80; let e = lift;
    const S = 4; const dx = Math.cos(a); const dy = Math.sin(a);
    for (let k = 0; k <= S; k++) {
      for (const sd of [-1, 1]) { at.push(dx * x - dy * sd * w * 0.5, dy * x + dx * sd * w * 0.5, z - 0.02 * Math.abs(sd)); c.push(k / S, sd, 0, 0); s.push(3, 0.55 + 0.45 * Math.max(0, lift), dx * Math.sin(e), dy * Math.sin(e)); }
      x += (Math.cos(e) * L) / S; z += (Math.sin(e) * L) / S; e -= 0.42 + 0.1 * k;
      if (k < S) { const b = o + k * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    o += (S + 1) * 2;
  }
  return { at, c, s, idx, count: o };
}

const VERTEX = /* glsl */ `
  in vec4 c, s, at, look; uniform float uTime; out vec3 vP; out vec2 vUv, vCorner; out vec4 vLook; flat out vec4 vS; flat out vec3 vCrown; flat out mat3 vTurn;
  void main() {
    float H = at.w, a = at.z, ca = cos(a), sa = sin(a); vec3 q = position; q.xy = mat2(ca, sa, -sa, ca) * q.xy * (.88 + .24 * look.w);
    vec2 sway = vec2(sin(uTime * .8 + at.x * .13 + q.z * 3.), sin(uTime * .63 + at.y * .17)) * .012 * q.z;
    vec3 p = vec3(at.xy, 0.) + vec3(q.xy + sway, q.z) * H; vLook = look; vS = s; vCorner = c.xy;
    vec3 out_ = vec3(mat2(ca, sa, -sa, ca) * s.zw, 0.); vCrown = normalize(vec3(out_.xy * .9, .25 + s.y * .75));
    vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), Z = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec2 tile = vec2(mod(s.x, 2.), floor(s.x * .5));
    if (s.x < 2.5) {
      float r = c.w + look.y * 6.28, cr = cos(r), sr = sin(r); vec2 k = mat2(cr, sr, -sr, cr) * c.xy;
      p += (X * k.x + Y * k.y) * c.z * H + Z * c.z * H * .35; vUv = (tile + .5 + c.xy * .497) * .5; vTurn = mat3(X * cr + Y * sr, Y * cr - X * sr, Z);
    } else { vUv = (tile + vec2(.02 + c.x * .96, .5 + c.y * .16)) * .5; vTurn = mat3(1.); }
    vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;

const FRAGMENT = /* glsl */ `
  in vec3 vP; in vec2 vUv, vCorner; in vec4 vLook; flat in vec4 vS; flat in vec3 vCrown; flat in mat3 vTurn; uniform sampler2D tLeaf, tLeafA;
  void main() {
    vec2 px = fwidth(vUv) * 1024.; float mip = max(0., log2(max(px.x, px.y)));
    float a = texture(tLeafA, vUv, -.6).r * (1. + mip * .16); if (a < .30) discard;
    vec3 t = texture(tLeaf, vUv).rgb, V = normalize(cameraPosition - vP); bool frond = vS.x > 2.5;
    vec2 l = (t.xy * 2. - 1.) / (1. + mip * .3); vec3 ball = vec3(vCorner * .85, sqrt(max(1. - dot(vCorner, vCorner) * .6, .05)));
    vec3 n = frond ? normalize(vCrown + vec3(l * .3, .4)) : normalize(vTurn * normalize(ball + vec3(l * .75, 0.)) + vCrown * .85);
    float open = vS.y * (.35 + .65 * vLook.z), s = sunlit(vP + uSunDir * 1.1, normalize(n * .3 + uSunDir));
    float hue = vLook.y, tone = vLook.w; vec3 c = mix(vec3(.030, .058, .014), vec3(.092, .112, .024), hue); if (frond) c = vec3(.062, .085, .022);
    if (!frond && fract(hue * 57.3) > .965) c = mix(vec3(.42, .070, .020), vec3(.40, .27, .030), step(.5, fract(hue * 131.)));   // gulmohar and copperpod in flower
    c *= (.55 + .75 * tone) * (.38 + .92 * t.b);
    float nl = dot(n, uSunDir), g = max(dot(-V, uDisc), 0.);
    vec3 L = ambient(n, open) * (.45 + .55 * t.b) + uSunCol * max((nl + .18) / 1.18, 0.) * s;
    vec3 through = uSunCol * s * (max(-nl, 0.) * .38 + .10 + .55 * g * g * g) * c * vec3(1.35, 1.25, .35) * (.4 + .6 * t.b);
    vec3 o = c * L * .3183 * 1.55 + through * .42;
    O = vec4(film(distant(o, vP)), clamp((a - .5) / max(fwidth(a), .02) + .5, 0., 1.));
  }`;

const SHADE = 'precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D tLeafA; out vec4 O; void main() { if (texture(tLeafA, vUv).r < .42) discard; O = vec4(1.); }';

export function trees({ part, make, shade, add, tex, small }) {
  const n = part.count; const { at, look, dist } = part.attrs; const [tLeaf, tLeafA] = tex; const near = small ? 11 : 20; const mid = small ? 48 : 84; // in steps of 12 m from the flight path
  const material = make(VERTEX, FRAGMENT, { tLeaf: { value: tLeaf }, tLeafA: { value: tLeafA } }, { alphaToCoverage: true }); const dark = shade(VERTEX, SHADE, { tLeafA: { value: tLeafA }, uTime: { value: 0 } });
  const sets = new Map();
  for (let i = 0; i < n; i++) {
    const kind = Math.round(look.array[i * 4]); const d = dist.array[i]; const level = d < near ? 0 : d < mid ? 1 : 2; if (small && level === 2 && i % 3) continue;
    const key = kind * 3 + level; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(i);
  }
  for (const [key, list] of sets) {
    const kind = (key / 3) | 0; const level = key % 3; const count = [small ? 30 : 44, small ? 11 : 15, 5][level];
    const g = kind === 3 ? palm([16, 11, 7][level], 5) : crown(KINDS[kind], count, 11 + key);
    const G = new InstancedBufferGeometry(); G.setIndex(g.idx);
    G.setAttribute('position', new BufferAttribute(new Float32Array(g.at), 3)); G.setAttribute('normal', new BufferAttribute(new Int8Array(g.count * 4), 4, true)); G.setAttribute('c', new BufferAttribute(new Float32Array(g.c), 4)); G.setAttribute('s', new BufferAttribute(new Float32Array(g.s), 4));
    const a = new Float32Array(list.length * 4); const b = new Uint8Array(list.length * 4); list.forEach((i, k) => { a.set(at.array.subarray(i * 4, i * 4 + 4), k * 4); b.set(look.array.subarray(i * 4, i * 4 + 4), k * 4); });
    G.setAttribute('at', new InstancedBufferAttribute(a, 4)); G.setAttribute('look', new InstancedBufferAttribute(b, 4, true)); G.instanceCount = list.length;
    add(G, material, dark).userData.level = level;
  }
}
