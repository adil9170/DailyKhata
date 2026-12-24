// The Adda itself. Its shape and the light inside it come from Blender (blender/shop.py): sky and sunlit ground by day, its own lamps after sunset.
// The low sun, its shadows and the haze are the city's, so the shop sits in the same air as everything round it.
import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, DoubleSide, Vector3 } from 'three';
import { geometry } from '../stage/load.js';

/** From the shop's own directions (along the market row, across it) to the map. */
export const ROW = [0.6428, 0.7660];
export const place = (a, b, z = 0) => [a * ROW[0] - b * ROW[1], a * ROW[1] + b * ROW[0], z];
const TURN = `const mat2 ROW = mat2(${ROW[0]}, ${ROW[1]}, -${ROW[1]}, ${ROW[0]});`;

const VERTEX = /* glsl */ `
  in vec4 color, day; in vec4 id; in vec2 uv; out vec3 vP, vL, vN, vC, vDay; out float vLamp, vDepth; out vec2 vUv; flat out int vM; ${TURN}
  void main() { vL = position; vP = vec3(ROW * position.xy, position.z); vN = vec3(ROW * normal.xy, normal.z); vC = color.rgb; vLamp = color.a; vDay = day.rgb; vDepth = day.a; vUv = uv; vM = int(id.x + .5); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;

/** The shade of a beam twenty metres away on something right under the lens: its edge is a hand's breadth wide, not a row of steps. r: half of it, in metres. */
const WIDE = /* glsl */ `float wide(vec3 p, vec3 n, float r) {
    if (dot(n, uSunDir) <= 0. || uSunCol.g < .002) return 0.;
    vec3 q = (uCast0 * vec4(p + n * (.06 + r), 1.)).xyz; vec2 k = r * vec2(length(vec3(uCast0[0].x, uCast0[1].x, uCast0[2].x)), length(vec3(uCast0[0].y, uCast0[1].y, uCast0[2].y))) / float(STEPS / 2); float s = 0., all = 0.;
    for (int i = 0; i < STEPS * STEPS; i++) { vec2 o = vec2(i % STEPS - STEPS / 2, i / STEPS - STEPS / 2), a = float(STEPS / 2 + 1) - abs(o); s += a.x * a.y * texture(tCast0, vec3(q.xy + o * k, q.z)); all += a.x * a.y; }
    return s / all;
  }`;

const FRAGMENT = /* glsl */ `
  in vec3 vP, vL, vN, vC, vDay; in float vLamp, vDepth; in vec2 vUv; flat in int vM; uniform sampler2D tSign; uniform float uLamps; uniform vec3 uShade; ${TURN}
  ${WIDE}
  void main() {
    vec3 n = normalize(vN), V = normalize(cameraPosition - vP), c = lin(vC), day = vDay * vDay * 1.2 * uShade; float lamp = vLamp * vLamp * 3.; if (vM == 7) day *= 1. + vec3(2.5, 2.3, 2.0) * uDusk;   // after dark a whole street of lamps and windows lights the paving, not only the sky
    float gloss = 0., f0 = .04, through = 0.; vec2 w = fwidth(vL.xy);
    if (vM == 9) { c = texture(tSign, vUv).rgb; f0 = .05; gloss = .5; }
    else if (vM == 7) {                                                       // paving blocks, laid like bricks, walked on for years
      vec2 q = vL.xy / vec2(.24, .12); q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q), e = min(f, 1. - f) * vec2(.24, .12); float px = max(w.x, w.y); float far = smoothstep(.03, .10, px);
      float joint = (1. - smoothstep(.004, .010 + px, min(e.x, e.y))) * (1. - far); float t = hash(floor(q)); vec3 a = t < .5 ? vec3(.36, .31, .265) : t < .8 ? vec3(.31, .265, .225) : vec3(.40, .29, .22);
      c = mix(a, vec3(.345, .295, .245), far) * (.78 + .22 * vnoise(vL.xy * 1.3) + .14 * vnoise(vL.xy * 7.)); c *= 1. - joint * .55; c = mix(c, c * .62, smoothstep(.62, .85, vnoise(vL.xy * .47 + 3.)) * .6);
    } else if (vM == 8) { vec2 q = (abs(n.z) > .5 ? vL.xy : abs(dot(n.xy, ROW * vec2(1., 0.))) > .5 ? vL.yz : vL.xz) / .2; vec2 e = min(fract(q), 1. - fract(q)); c *= 1. - .22 * (1. - smoothstep(.02, .05 + fwidth(q.x), min(e.x, e.y))); gloss = .8; f0 = .05; }
    else if (vM == 5) { f0 = .52; gloss = 1.; c *= .32; } else if (vM == 2) { gloss = .7; f0 = .05; } else if (vM == 1) { gloss = 1.; f0 = .06; c *= .4; }
    else if (vM == 6) { through = .36; c *= .90 + .10 * vnoise(vL.xy * vec2(9., 9.)) - .06 * smoothstep(.96, 1., abs(sin(vL.y * 2.86))); }
    float nl = dot(n, uSunDir), s = vM == 6 || vM == 9 || vP.z > 2.5 ? wide(vP, n, .11) : sunlit(vP, n); vec3 sunl = uSunCol * .3183;
    vec3 o = c * (day + sunl * max(nl, 0.) * s + vec3(1., .63, .33) * lamp * uLamps);
    if (through > 0. && nl < 0.) o += c * c * 1.5 * sunl * -nl * wide(vP, -n, .11) * through;                                 // canvas glows when the sun is behind it
    if (gloss > 0.) { vec3 r = reflect(-V, n); float f = f0 + (1. - f0) * pow(1. - max(dot(n, V), 0.), 5.) * gloss; vec3 m = r.z > 0. ? mix(hazeAt(r), uHigh, 1. - exp(-r.z * 3.1)) : uBounce * .4; float seen = clamp(lum(day) * 5.5, 0., 1.); o += m * f * seen * gloss + uSunCol * f * s * pow(max(dot(r, uSunDir), 0.), mix(60., 260., gloss)) * 5. + vec3(1., .62, .3) * f * lamp * uLamps * .5; }
    if (vM == 10) o += vec3(1., .60, .24) * (.25 + 7. * uLamps); if (vM == 3) o += vec3(.5, .45, .35) * lum(day) * 2.;
    O = done(o, vP); O.rgb = slide(O.rgb, vP, vDepth);
  }`;

/** Places of the bulbs: strings to a pole and on to the tree, and to the pillar, the lamps in the tree and on the fruit cart, a row along the canvas, five over the sign. The same as in blender/shop.py. */
const STRINGS = [[[-3.6, 0.2, 4.5], [-15.4, -0.5, 5.2], 0.9, 13], [[-15.4, -0.5, 5.2], [-22.7, -3.3, 4.9], 0.6, 8], [[-3.6, 6.2, 4.5], [-13.3, 10.45, 7.3], 0.75, 11]];
function bulbs() {
  const out = []; const put = (a, b, z, r) => out.push(...place(a, b, z), r);
  for (const [p, q, sag, n] of STRINGS) for (let i = 0; i < n; i++) { const t = (2 * i + 1) / (2 * n); put(...[0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * t - (k === 2 ? sag * 4 * t * (1 - t) + 0.09 : 0)), 1); }
  put(-23.1, -1.72, 2.46, 1); put(-24.43, 6.78, 2.05, 0.9);
  for (let i = 0; i < 17; i++) put(-6.38, -0.25 + 8.37 * ((i + 0.5) / 17), 2.22, 0.62);
  for (let i = 0; i < 11; i++) put(1.0 - 7.23 * ((i + 0.5) / 11), 8.22, 2.22, 0.62);
  for (let i = 0; i < 5; i++) put(-4.36, 0.6 + 1.275 * i, 4.43, 0.8);
  return new Float32Array(out);
}

export function shop({ part, make, dark, shell, add, sign, badge, small }) {
  const uLamps = { value: 0.45 }; const uShade = { value: null };
  const steps = (glsl) => glsl.replaceAll('STEPS', small ? '3' : '5');
  const shapes = [part, ...part.far].map((m) => geometry(m, true)); const all = add(shapes[0], make(VERTEX, steps(FRAGMENT), { tSign: { value: sign }, uLamps, uShade }), shell, true);
  /** Nothing smaller than this can be seen from where the drone is: a coarser shape will do. */
  const only = (size) => { all.geometry = shapes[part.far.findLastIndex((m) => m.cell <= size) + 1]; };
  all.userData.behind = dark(`in vec4 day; out float vDepth; ${TURN} void main() { vDepth = day.a; gl_Position = projectionMatrix * viewMatrix * vec4(ROW * position.xy, position.z, 1.); }`, { side: DoubleSide, fragmentShader: 'precision highp float; in float vDepth; out vec4 O; void main() { if (vDepth > .25) discard; O = vec4(1.); }' });

  // every bulb has its halo: small and warm, a little larger on a hazy day than it is
  const h = new InstancedBufferGeometry(); h.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); h.setAttribute('normal', new BufferAttribute(new Float32Array(16), 4)); h.setIndex([0, 1, 2, 0, 2, 3]); const lamps = bulbs(); h.setAttribute('at', new InstancedBufferAttribute(lamps, 4)); h.instanceCount = lamps.length / 4;
  add(h, make(`in vec4 at; out vec2 vQ; out vec3 vP; out float vA; uniform float uDusk, uTime; void main() { vP = at.xyz; vec4 p = viewMatrix * vec4(at.xyz, 1.); float d = -p.z; p.xy += position.xy * (.20 + d * .0042) * at.w * 1.35; p.z += .12; vQ = position.xy; vA = at.w * (.93 + .07 * sin(uTime * 1.7 + at.x * 9. + at.y * 5.)); gl_Position = uDusk < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * p; }`,
    'in vec2 vQ; in vec3 vP; in float vA; void main() { float d = length(vQ), a = pow(max(1. - d, 0.), 3.2) * .62 + smoothstep(.20, .06, d) * .55; O = vec4(vec3(1., .56, .20) * a * vA * uDusk * exp(-thick(vP)), 0.); }', {}, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: 5, blendSrc: 201, blendDst: 201 }), null).renderOrder = 9;

  // painted on the roof, for anybody who comes by air: the round badge, the right way up when you arrive from the station
  const lid = new BufferGeometry(); const q = []; const uv = []; for (const [i, j] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { q.push(...place(2.05 - j * 5.0, 5.72 - i * 5.0, 3.772)); uv.push(1 - i, 1 - j); }
  lid.setAttribute('position', new BufferAttribute(new Float32Array(q), 3)); lid.setAttribute('normal', new BufferAttribute(new Float32Array(24), 4)); lid.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  add(lid, make('in vec2 uv; out vec3 vP; out vec2 vUv; void main() { vP = position; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', steps(`in vec3 vP; in vec2 vUv; uniform sampler2D tBadge; ${WIDE} void main() { vec2 e = vUv - .5; if (dot(e, e) > .249) discard; vec3 c = texture(tBadge, vUv).rgb * (.80 + .24 * vnoise(vP.xy * 1.7) - .18 * smoothstep(.55, .8, vnoise(vP.xy * .8 + 4.))), n = vec3(0., 0., 1.); O = done(c * (ambient(n, .85) + uSunCol * uSunDir.z * wide(vP, n, .11)) * .3183, vP); }`), { tBadge: { value: badge } }), null).renderOrder = 1;

  // the flag on the roof: orange, always in the sea breeze
  const g = new PlaneGeometry(1, 1, 14, 6); const at = place(-3.3, 6.1, 6.85);
  g.setAttribute('normal', new BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  const wave = /* glsl */ `vec2 q = position.xy + vec2(.5, 0.); float k = q.x; vec3 p = vec3(${at.join(', ')}) + vec3(.80, .60, 0.) * q.x * 1.55 + vec3(0., 0., q.y * 1.0 - k * k * .16);
    float a = k * 7.5 - uTime * 5.2, b = k * 4.1 - uTime * 3.7 + q.y * 1.6, h = (sin(a) * .10 + sin(b) * .07) * k, d = (cos(a) * .75 + cos(b) * .29 + (sin(a) * .1 + sin(b) * .07)) / 1.55; p += vec3(-.6, .8, 0.) * h;`;
  add(g, make(`uniform float uTime; out vec3 vP, vN; out vec2 vQ; void main() { ${wave} vP = p; vN = normalize(vec3(-.6, .8, 0.) - vec3(.8, .6, 0.) * d); vQ = q; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, /* glsl */ `
    in vec3 vP, vN; in vec2 vQ;
    void main() { vec3 V = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, V) < 0.) n = -n; vec2 e = (vQ - vec2(.46, 0.)) * vec2(1.55, 1.); float sun = 1. - smoothstep(.235, .25, length(e)); vec3 c = mix(vec3(.86, .205, .008), vec3(.92, .80, .58), sun); float s = sunlit(vP, uSunDir), nl = dot(n, uSunDir);
      O = done(c * (ambient(n, 1.) + uSunCol * s * (max(nl, 0.) + max(-nl, 0.) * .45)) * .3183, vP); }`, {}, { side: DoubleSide }), null);

  // steam over the kadhai and the plates: it lights up when the sun stands behind it
  const puffs = []; for (const [a, b, z, k, n] of [[-3.06, 5.62, 1.6, 1, 7], [-3.08, 2.02, 1.7, 0.6, 4], [-7.5, 1.8, 1.35, 0.4, 3], [-8.2, 4.5, 1.35, 0.4, 3]]) for (let i = 0; i < n; i++) puffs.push(...place(a, b, z), k + i / n);
  const s = new InstancedBufferGeometry(); s.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); s.setAttribute('normal', new BufferAttribute(new Float32Array(16), 4)); s.setIndex([0, 1, 2, 0, 2, 3]);
  s.setAttribute('at', new InstancedBufferAttribute(new Float32Array(puffs), 4)); s.instanceCount = puffs.length / 4;
  add(s, make(/* glsl */ `
    in vec4 at; uniform float uTime; out vec3 vP; out vec2 vQ; out float vA, vK;
    void main() {
      float k = floor(at.w * 1.0001 * 5.) / 5., id = fract(at.w * 7.31), t = fract(uTime * .17 + at.w); float size = at.w > 1. ? 1. : .5; vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 p = at.xyz + vec3(.8, .6, 0.) * t * t * 1.2 * size + vec3(sin(t * 5. + id * 9.), cos(t * 4. + id * 7.), 0.) * .10 * t; p.z += t * 2.3 * size; float r = (.16 + .62 * t) * size; p += (X * position.x + vec3(0., 0., 1.) * position.y * 1.3) * r;
      vP = p; vQ = position.xy; vA = smoothstep(0., .18, t) * (1. - t) * (1. - t); vK = id + floor(uTime * .17 + at.w) * .37; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, /* glsl */ `
    in vec3 vP; in vec2 vQ; in float vA, vK;
    void main() { float d = length(vQ), n = vnoise(vQ * 1.7 + vK * 31. + vec2(0., -uTime * .5)) * .6 + vnoise(vQ * 4.1 + vK * 57. - uTime * .3) * .4, a = smoothstep(1., .15, d + (n - .5) * .9) * vA * .34; if (a < .004) discard; vec3 V = normalize(vP - cameraPosition); float g = max(dot(V, uDisc), 0.);
      vec3 L = ambient(vec3(0., 0., 1.), 1.) * .5 + uSunCol * sunlit(vP, uSunDir) * (.10 + .55 * pow(g, 6.)); O = vec4(film(distant(L, vP)), a); }`, {}, { transparent: true, depthWrite: false }), null).renderOrder = 8;
  return { uLamps, uShade, only, simple: shapes.slice(1).map((g) => [g, all.material]), middle: new Vector3(...place(-4, 3, 2)) };
}
