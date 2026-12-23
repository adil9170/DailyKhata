// The small things a skyline here is made of: black water tanks on every roof, street lamps, and the birds that own the evening.
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Sphere, Vector3 } from 'three';

const quad = () => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(16), 4)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

/** A turned shape: rings of [radius, height], closed at the top. */
function turned(rings, k) {
  const p = []; const n = []; const idx = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const [r0, z0] = rings[i]; const [r1, z1] = rings[i + 1]; const l = Math.hypot(z1 - z0, r0 - r1) || 1; const base = p.length / 3;
    for (let j = 0; j <= k; j++) { const a = (j / k) * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a); p.push(c * r0, s * r0, z0, c * r1, s * r1, z1); for (let q = 0; q < 2; q++) n.push((c * (z1 - z0)) / l, (s * (z1 - z0)) / l, (r0 - r1) / l, 1); }
    for (let j = 0; j < k; j++) { const q = base + j * 2; idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
  }
  return { p, n, idx };
}
const instanced = ({ p, n, idx }, at) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 4)); g.setIndex(idx); g.setAttribute('at', new InstancedBufferAttribute(at, 4)); g.instanceCount = at.length / 4; return g; };

export function details({ part, mark, make, shade, add, small }) {
  // ---------------------------------------------------------------- water tanks
  const all = part.tank.attrs.at.array; const near = []; const far = [];
  for (let i = 0; i < all.length; i += 4) { const d = Math.hypot(all[i], all[i + 1]); if (d < (small ? 180 : 320)) near.push(...all.subarray(i, i + 4)); else if (d < (small ? 700 : 1500)) far.push(...all.subarray(i, i + 4)); }
  const stand = 'in vec4 at; vec3 stood() { return at.xyz + position * at.w; }';
  const body = make(`${stand} out vec3 vP, vN; out vec2 vH; void main() { vP = stood(); vN = normal.xyz; vH = vec2(position.z, fract(at.x * 7.3 + at.y * 3.1)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, /* glsl */ `
    in vec3 vP, vN; in vec2 vH;
    void main() {
      vec3 n = normalize(vN), V = normalize(cameraPosition - vP), c = vH.y < .74 ? vec3(.013, .013, .015) : vH.y < .87 ? vec3(.52, .50, .46) : vec3(.05, .12, .28); float w = fwidth(vH.x) * 12.;
      n = normalize(n + vec3(0., 0., .22 * sin(vH.x * 37.7) * (1. - smoothstep(.4, 1.2, w)) * step(.1, vH.x))); vec3 r = reflect(-V, n); float f = .045 + .7 * pow(1. - max(dot(n, V), 0.), 5.), s = sunlit(vP, normalize(vN));
      vec3 o = c * (ambient(n, .85) + uSunCol * max(dot(n, uSunDir), 0.) * s) * .3183 + mix(hazeAt(r), uHigh, 1. - exp(-max(r.z, 0.) * 3.1)) * f * step(0., r.z) + uSunCol * s * .055 * pow(max(dot(r, uSunDir), 0.), 26.);
      O = done(o, vP);
    }`);
  const dark = shade(`${stand} void main() { gl_Position = projectionMatrix * viewMatrix * vec4(stood(), 1.); }`, 'precision highp float; out vec4 O; void main() { O = vec4(1.); }', {});
  const tank = [[1, 0], [1, 1.75], [0.92, 1.92], [0.42, 2.12], [0.42, 2.26], [0, 2.30]];
  if (near.length) add(instanced(turned(tank, small ? 8 : 12), new Float32Array(near)), body, dark);
  const cells = new Map(); for (let i = 0; i < far.length; i += 4) { const k = `${Math.floor(far[i] / 750)},${Math.floor(far[i + 1] / 750)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(...far.slice(i, i + 4)); }
  for (const [k, list] of cells) { const [x, y] = k.split(',').map(Number); const g = instanced(turned([[1, 0], [1, 1.8], [0, 2.2]], 6), new Float32Array(list)); g.boundingSphere = new Sphere(new Vector3((x + 0.5) * 750, (y + 0.5) * 750, 30), 560); add(g, body, null, true); }

  // ---------------------------------------------------------------- street lamps, and what they light after sunset
  const L = mark.lamp.attrs; const lamps = []; for (let i = 0; i < mark.lamp.count; i++) lamps.push(L.at.array[i * 3], L.at.array[i * 3 + 1], L.at.array[i * 3 + 2], (L.turn.array[i * 4] / 255) * Math.PI * 2 + (Math.round((L.turn.array[i * 4 + 1] / 255) * 20) - 8) * 100);
  const mast = turned([[0.10, 0], [0.055, 1]], 5); const arm = [];
  { const base = mast.p.length / 3; for (const [a, b, z0, z1, w] of [[0, 1.75, 1, 1.045, 0.045], [1.35, 2.25, 1.035, 1.055, 0.16]]) { const o = base + arm.length * 8; arm.push(1); for (const [x, y, z] of [[a, -w, z0], [b, -w, z1], [b, w, z1], [a, w, z0], [a, -w, z0 - 0.015], [b, -w, z1 - 0.015], [b, w, z1 - 0.015], [a, w, z0 - 0.015]]) { mast.p.push(x, y, z); mast.n.push(0, 0, 1, 1); } mast.idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 4, o + 6, o + 5, o + 4, o + 7, o + 6, o, o + 5, o + 1, o, o + 4, o + 5, o + 3, o + 2, o + 6, o + 3, o + 6, o + 7); } }
  const at = 'in vec4 at; uniform float uTime; float tall() { return 8. + floor(at.w / 100. + .001); } vec3 swung(vec3 p) { float a = mod(at.w, 100.), c = cos(a), s = sin(a); return vec3(at.xy, at.z) + vec3(mat2(c, s, -s, c) * p.xy, p.z * tall()); }';
  add(instanced(mast, new Float32Array(lamps)), make(`${at} out vec3 vP, vN; void main() { vP = swung(position); vN = normal.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, 'in vec3 vP, vN; void main() { vec3 n = normalize(vN); O = done(vec3(.16, .17, .165) * (ambient(n, 1.) + uSunCol * max(dot(n, uSunDir), 0.) * sunlit(vP, n)) * .3183, vP); }'),
    shade(`${at} void main() { gl_Position = projectionMatrix * viewMatrix * vec4(swung(position), 1.); }`, 'precision highp float; out vec4 O; void main() { O = vec4(1.); }', {}));
  const glow = quad(); glow.setAttribute('at', new InstancedBufferAttribute(new Float32Array(lamps), 4)); glow.instanceCount = lamps.length / 4;
  add(glow, make(`${at} out vec2 vQ; out vec3 vP; uniform float uDusk; void main() { vec3 c = swung(vec3(1.8, 0., 1.02)); vP = c; vec4 p = viewMatrix * vec4(c, 1.); float d = -p.z; p.xy += position.xy * (.34 + d * .0062); p.z += .4; vQ = position.xy; gl_Position = uDusk < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * p; }`, 'in vec2 vQ; in vec3 vP; void main() { float d = length(vQ), a = pow(max(1. - d, 0.), 3.) * .55 + smoothstep(.26, .10, d) * .9; O = vec4(vec3(1., .72, .38) * a * uDusk * exp(-thick(vP)), 0.); }', {}, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: 5, blendSrc: 201, blendDst: 201 }), null).renderOrder = 9;
  const pool = quad(); pool.setAttribute('at', new InstancedBufferAttribute(new Float32Array(lamps), 4)); pool.instanceCount = lamps.length / 4;
  add(pool, make(`${at} out vec2 vQ; out vec3 vP; uniform float uDusk; void main() { vec3 c = swung(vec3(1.8 + position.x * 11., position.y * 11., 0.)); c.z = at.z + .06; vP = c; vQ = position.xy; gl_Position = uDusk < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(c, 1.); gl_Position.z -= .00006 * gl_Position.w; }`, 'in vec2 vQ; in vec3 vP; void main() { float d = dot(vQ, vQ); O = vec4(vec3(1., .62, .28) * .20 * pow(max(1. - d, 0.), 2.) / (1. + d * 7.) * uDusk * exp(-thick(vP)), 0.); }', {}, { transparent: true, depthWrite: false, blending: 5, blendSrc: 201, blendDst: 201 }), null).renderOrder = 3;

  // ---------------------------------------------------------------- birds: kites turning high over the yard, crows and egrets on their way home
  const birds = []; const kind = []; const dice = ((a) => () => { a = (a * 16807) % 2147483647; return a / 2147483647; })(77);
  for (let i = 0; i < (small ? 5 : 9); i++) { birds.push(20 + dice() * 260 - 60, -60 + dice() * 240, 70 + dice() * 90, dice() * 6.28); kind.push(18 + dice() * 34, 0.16 + dice() * 0.08, 0.78, 0); }   // centre, phase; radius, turn, span, soaring
  for (let i = 0; i < (small ? 14 : 34); i++) { birds.push(dice() * 60 - 30, dice() * 44 - 22, 34 + dice() * 26, dice() * 6.28); kind.push(0, 8.5 + dice() * 1.2, 0.46, 1); }                                                       // crows crossing in a loose crowd
  for (let i = 0; i < 9; i++) { birds.push(-(i % 2 ? i : -i) * 1.3 - i * 0.9, (i % 2 ? i : -i) * 1.5, 58 + dice() * 1.2, dice() * 6.28); kind.push(0, 9.5, 0.62, 2); }                                                            // egrets, in a wedge
  const w = new InstancedBufferGeometry(); // body and two hinged wings
  const P = [[0.52, 0, 0], [-0.10, 0.10, 0.02], [-0.10, -0.10, 0.02], [-0.55, 0.12, 0], [-0.55, -0.12, 0], [0.20, 0.05, 0.02], [-0.16, 0.06, 0.02], [0.16, 0.55, 0], [-0.14, 0.52, 0], [-0.12, 1.12, 0], [0.20, -0.05, 0.02], [-0.16, -0.06, 0.02], [0.16, -0.55, 0], [-0.14, -0.52, 0], [-0.12, -1.12, 0]];
  w.setAttribute('position', new BufferAttribute(new Float32Array(P.flat()), 3)); w.setAttribute('normal', new BufferAttribute(new Float32Array(P.length * 4), 4)); w.setIndex([0, 1, 2, 1, 3, 4, 1, 4, 2, 5, 7, 8, 5, 8, 6, 7, 9, 8, 10, 13, 12, 10, 11, 13, 12, 13, 14]);
  w.setAttribute('at', new InstancedBufferAttribute(new Float32Array(birds), 4)); w.setAttribute('ways', new InstancedBufferAttribute(new Float32Array(kind), 4)); w.instanceCount = birds.length / 4;
  add(w, make(/* glsl */ `
    in vec4 at, ways; uniform float uTime; out vec3 vP; flat out float vK; flat out float vTop;
    void main() {
      vec3 c = at.xyz, d; float beat, t = uTime;
      if (ways.w < .5) { float a = at.w + t * ways.y; c += vec3(cos(a), sin(a), 0.) * ways.x; c.z += sin(t * .11 + at.w) * 9.; d = vec3(-sin(a), cos(a), 0.); beat = .13 + .10 * sin(t * .9 + at.w * 3.) * smoothstep(.6, 1., sin(t * .37 + at.w)); }
      else if (ways.w < 1.5) { d = normalize(vec3(-.55, -.80, 0.)); float s = mod(t * ways.y + at.w * 12., 900.) - 330.; c += vec3(260., 330., 0.) + d * s + vec3(sin(t * .7 + at.w * 5.), cos(t * .6 + at.w * 4.), sin(t * .9 + at.w * 2.)) * 2.4; beat = .52 * sin(t * 15. + at.w * 9.); }
      else { d = normalize(vec3(-.93, .36, 0.)); c += vec3(330., -120., 0.) + d * mod(t * ways.y, 1100.); beat = .42 * sin(t * 9. + at.w * .4); }
      vec3 r = normalize(cross(d, vec3(0., 0., 1.))), u = vec3(0., 0., 1.); if (ways.w < .5) { u = normalize(u + r * -.34); r = normalize(cross(d, u)); }
      float y = position.y, a = abs(y) > .2 ? beat * (abs(y) > .8 ? 1.25 : 1.) : 0.; vec3 p = c + (d * position.x + r * y * cos(a) + u * (abs(y) * sin(a) + position.z)) * ways.z;
      vP = p; vK = ways.w; vTop = u.z; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`, 'in vec3 vP; flat in float vK; flat in float vTop; void main() { vec3 c = vK > 1.5 ? vec3(.62, .60, .56) : vK > .5 ? vec3(.012, .012, .015) : vec3(.050, .034, .022); O = done(c * (uUp * .6 + uSide * .5 + uSunCol * .22) * .3183, vP); }', {}, { side: DoubleSide }), null);
}
