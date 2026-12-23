// The neighbourhood from the air: every house, tree and track of the real Wadala, in metres, under a late sun.
import {
  BufferAttribute, BufferGeometry, DepthTexture, DoubleSide, GLSL3, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, LessEqualCompare, LinearFilter, Matrix4, Mesh, NearestFilter,
  OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, Sphere, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import { geometry, pack } from '../stage/load.js';
import { AIR, HEAD } from './air.js';
import { trees } from './trees.js';
import { details } from './details.js';
import { shop } from './shop.js';
import { traffic } from './traffic.js';
import { layers, WALL_FRAGMENT, WALL_VERTEX } from './walls.js';

const D = Math.PI / 180;
const compass = (az, el) => new Vector3(Math.sin(az * D) * Math.cos(el * D), Math.cos(az * D) * Math.cos(el * D), Math.sin(el * D));
const v = (value) => ({ value });

/** What houses here are painted: cream, butter, peach, pink, mint, pale blue, grey, white. */
const PAINT = ['#e6d3ad', '#e2c489', '#dba77f', '#cf8f79', '#b9c3a0', '#a9bcc2', '#c2b8a8', '#e9e2d2', '#d9b48f', '#d8cdb8', '#c99a6b', '#e8dcc0', '#b7a894', '#d7a08e', '#c9cdb8', '#efe6d4'];
const toLin = (hex) => { const n = parseInt(hex.slice(1), 16); return new Vector3(...[n >> 16, (n >> 8) & 255, n & 255].map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })); };

/** One big surface as a chessboard of pieces, so that only the part in view is drawn. */
function pieces(g, size) {
  const P = g.attributes.position.array; const I = g.index.array; const n = I.length / 3; const key = new Int32Array(n); const cells = new Map();
  for (let t = 0; t < n; t++) { const a = I[t * 3] * 3; const k = (Math.floor(P[a] / size) + 128) * 256 + Math.floor(P[a + 1] / size) + 128; key[t] = k; cells.set(k, (cells.get(k) ?? 0) + 1); }
  for (const [k, c] of cells) cells.set(k, { index: new Uint32Array(c * 3), at: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
  for (let t = 0; t < n; t++) { const c = cells.get(key[t]); for (let j = 0; j < 3; j++) { const i = I[t * 3 + j]; c.index[c.at++] = i; for (let q = 0; q < 3; q++) { const x = P[i * 3 + q]; if (x < c.lo[q]) c.lo[q] = x; if (x > c.hi[q]) c.hi[q] = x; } } }
  return [...cells.values()].map((c) => { const p = new BufferGeometry(); for (const k in g.attributes) p.setAttribute(k, g.attributes[k]); p.setIndex(new BufferAttribute(c.index, 1)); p.boundingSphere = new Sphere(new Vector3(...c.lo.map((x, i) => (x + c.hi[i]) / 2)), Math.hypot(...c.lo.map((x, i) => c.hi[i] - x)) / 2); return p; });
}

export async function wadala({ renderer, tex, small }) {
  const [head, land, set, cars, words] = await Promise.all(['w', 'l', 's', 't', 'v'].map((k) => pack(k, small)));
  const mark = Object.fromEntries(land.m.map((m) => [m.name, m]));
  const part = Object.fromEntries([...head.m, ...set.m, ...cars.m, ...words.m].map((m) => [m.name, m]));
  const [tFar, tSky, ...leaf] = await Promise.all([tex.get('w_far', { half: true, aniso: true }), tex.get('w_sky', { half: true, srgb: false }), tex.get('w_leaf', { half: true, srgb: false }), tex.get('w_leafa', { half: true, srgb: false })]);
  const [sign, badge, tDirt, tCloud, ...wall] = await Promise.all([tex.get('w_sign', { half: true, aniso: true }), tex.get('w_badge', { half: true, aniso: true }), tex.get('w_dirt', { half: true, srgb: false, repeat: true, aniso: true }), tex.get('w_cloud', { half: true, srgb: false, mips: false, repeat: true }), ...['a', 'm', 'o', 'b'].map((k) => tex.picture(`w_wall_${k}`))]);
  const scene = new Scene();
  const air = {
    uSunDir: v(compass(243, 17)), uDisc: v(compass(240, 8.5)), uSunCol: v(new Vector3(7.4, 4.5, 2.1)),
    uUp: v(new Vector3(0.17, 0.24, 0.46)), uSide: v(new Vector3(0.40, 0.22, 0.16)), uBounce: v(new Vector3(0.32, 0.22, 0.14)),
    uCool: v(new Vector3(0.36, 0.31, 0.50)), uWarm: v(new Vector3(1.62, 0.68, 0.22)), uHigh: v(new Vector3(0.15, 0.27, 0.56)),
    uMist: v(new Vector4(0.00018, 120, 1.15, 1.05)), uDusk: v(0), uTime: v(0),
    tCloud: v(tCloud), uCloud: v(new Vector3(1.0, 0.66, 0.42).multiplyScalar(1.5)),
    uCast0: v(new Matrix4()), uCast1: v(new Matrix4()), uCast2: v(new Matrix4()), uCastW: v(new Matrix4()), tCast0: v(null), tCast1: v(null), tCast2: v(null), tCastW: v(null), uWord: v(0),
  };
  const make = (vertex, fragment, uniforms = {}, options = {}) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: HEAD + vertex, fragmentShader: `${AIR}\nout vec4 O;\nvec4 done(vec3 c, vec3 p) { return vec4(film(distant(c, p)), 1.); }\n${fragment}`, uniforms: { ...air, ...uniforms }, ...options });
  const dark = (vertex, options = {}) => new RawShaderMaterial({ polygonOffset: true, polygonOffsetFactor: 2.2, polygonOffsetUnits: 3, glslVersion: GLSL3, vertexShader: HEAD + vertex, fragmentShader: 'precision highp float; out vec4 O; void main() { O = vec4(1.); }', uniforms: {}, ...options });
  const shade = (vertex, fragment, uniforms, options = {}) => new RawShaderMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, glslVersion: GLSL3, vertexShader: HEAD + vertex, fragmentShader: fragment, uniforms, side: DoubleSide, ...options });
  const add = (g, material, shade, cull = false) => { const m = new Mesh(g, material); m.frustumCulled = cull; m.matrixAutoUpdate = false; m.userData.shade = shade; scene.add(m); return m; };

  // ---------------------------------------------------------------- houses
  const PLAIN = 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
  const cut = (i, srgb) => layers(wall[i], 6, 4, { srgb, aniso: small ? 4 : 8 });
  const house = make(WALL_VERTEX, WALL_FRAGMENT, { uPaint: v(PAINT.map(toLin)), tWallA: v(cut(0, true)), tWallM: v(cut(1)), tWallO: v(cut(2)), tWallB: v(cut(3)), tDirt: v(tDirt) });
  const shell = dark(PLAIN, { side: DoubleSide });
  for (const [key, size] of [['near', 240], ['far', 1300]]) for (const g of pieces(geometry(part[key]), size)) add(g, house, shell, true);

  // ---------------------------------------------------------------- the land: near the shop cut to the centimetre, beyond it one picture
  const [K, R] = head.far; const LAND = /* glsl */ `
    uniform sampler2D tFar, tSky; uniform vec4 uNear;
    vec2 warp(vec2 p) { return .5 + .5 * p / (abs(p) + ${K.toFixed(1)}) * ${(1 + K / R).toFixed(6)}; }
    vec3 wild(vec3 c, vec2 p, float d) {                                       // what grows on it, what drives over it
      float g = c.g - c.r; float a = vnoise(p * .021) * .55 + vnoise(p * .067 + 7.) * .30 + vnoise(p * .23) * .15, b = vnoise(p * .011 + 31.), f = vnoise(p * 1.1) - .5;
      float dry = smoothstep(.012, -.02, g) * smoothstep(.05, .20, c.r); c = mix(c, vec3(.105, .125, .045) * (.75 + .5 * vnoise(p * .31)), dry * smoothstep(.50, .66, a) * .72);
      c = mix(c, c * vec3(1.28, 1.16, 1.02), dry * smoothstep(.56, .72, b)); return c * (1. + f * .22 * (1. - smoothstep(150., 700., d)));
    }
    float openness(vec2 p) { vec2 q = (p - vec2(105., 150.)) / 1024. + .5; vec2 e = smoothstep(vec2(.0), vec2(.03), q) * (1. - smoothstep(vec2(.97), vec2(1.), q)); return mix(.8, texture(tSky, q).r, e.x * e.y); }`;
  const landU = { tFar: v(tFar), tSky: v(tSky), uNear: v(new Vector4(...head.near, 0)) };
  add(new PlaneGeometry(26000, 26000, 40, 40), make('out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', /* glsl */ `
    in vec3 vP; ${LAND}
    void main() {
      vec2 q = warp(vP.xy); vec3 c = texture(tFar, q).rgb; float wet = texture(tSky, q).g; if (wet < .5) c = wild(c, vP.xy, distance(vP, cameraPosition));
      vec3 V = normalize(cameraPosition - vP), n = vec3(0., 0., 1.);
      vec3 L = ambient(n, 1.) + uSunCol * uSunDir.z * sunlit(vP, n);
      vec3 o = c * L * .3183;
      if (wet > .02) {
        vec2 w = vP.xy * .05; float d = length(vP - cameraPosition), k = 1. / (1. + d * .0016);
        vec3 m = normalize(vec3((vnoise(w + uTime * .1) + vnoise(w * 2.7 - uTime * .13) - 1.) * .05 * k, (vnoise(w + 9. - uTime * .08) + vnoise(w * 2.9 + uTime * .11) - 1.) * .05 * k, 1.));
        vec3 r = reflect(-V, m); r.z = abs(r.z); float f = .02 + .98 * pow(1. - max(dot(V, m), 0.), 5.);
        vec3 s = mix(hazeAt(r), uHigh, 1. - exp(-r.z * 3.1)) + uSunCol * .5 * pow(max(dot(r, uDisc), 0.), 420.);
        o = mix(o, mix(c * L * .16, s, clamp(f, 0., 1.)), wet);
      }
      O = done(o, vP);
    }`, landU), null).renderOrder = -3;
  const GROUND = ['#8d8576', '#5c5b5b', '#9c958a', '#67713f', '#6f675e', '#978b7a', '#465732', '#6d6840', '#8b9a97', '#6d7f7c', '#a59c8d', '#d9d2c4', '#a78862', '#c9c3b4'];
  add(geometry(part.ground), make('in vec4 id; out vec3 vP; flat out int vK; void main() { vP = position; vK = int(id.x + .5); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', /* glsl */ `
    in vec3 vP; flat in int vK; uniform vec3 uGround[14]; ${LAND}
    void main() {
      vec3 c = uGround[vK]; float a = vnoise(vP.xy * .07), b = vnoise(vP.xy * .9), e = vnoise(vP.xy * 5.);
      c *= .74 + .30 * a + .14 * b + .10 * e; vec3 n = vec3(0., 0., 1.); if (vK == 4 || vK == 5 || vK == 0) c = wild(c, vP.xy, 0.);
      float d = distance(vP.xy, uNear.xy); vec3 f = texture(tFar, warp(vP.xy)).rgb; float open = openness(vP.xy);
      vec3 L = ambient(n, open) + uSunCol * uSunDir.z * sunlit(vP, n);
      c = mix(c, f / max(.3 + .7 * open, .3), smoothstep(uNear.z * .80, uNear.z * .97, d));
      O = done(c * L * .3183 + c * lamplight(vP, n), vP);
    }`, { ...landU, uGround: v(GROUND.map(toLin)) }), null).renderOrder = -2;

  // ---------------------------------------------------------------- tracks
  add(geometry(part.rail), make('in vec2 uv; out vec3 vP; out vec2 vUv; void main() { vP = position; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', /* glsl */ `
    in vec3 vP; in vec2 vUv; ${LAND}
    void main() {
      vec2 w = fwidth(vUv); float v = abs(vUv.x), sl = fract(vUv.y / .65), sw = w.y / .65;
      float sleeper = mix(smoothstep(.0, sw + .02, sl) * (1. - smoothstep(.38, .38 + sw + .02, sl)), .38, clamp(sw * 1.5 - .3, 0., 1.)) * (1. - smoothstep(.88, .90 + w.x, v));
      float rail = (1. - smoothstep(.030, .030 + w.x, abs(v - .578))) * min(1., .050 / max(w.x, .02) + .05);
      vec3 T = normalize(dFdx(vP) * dFdy(vUv.x) - dFdy(vP) * dFdx(vUv.x) + 1e-9), V = normalize(cameraPosition - vP), n = vec3(0., 0., 1.); float s = sunlit(vP, n), open = openness(vP.xy);
      vec3 L = ambient(n, open) + uSunCol * uSunDir.z * s; vec3 c = mix(vec3(.17, .125, .09) * (.8 + .4 * vnoise(vP.xy * 3.)), vec3(.30, .26, .22), sleeper);
      vec3 r = reflect(-V, n); vec3 mirror = mix(hazeAt(r), uHigh, 1. - exp(-max(r.z, 0.) * 3.1)) * (.25 + .75 * open); vec3 H = normalize(V + uDisc); float g = pow(max(1. - pow(dot(H, T), 2.), 0.), 180.) * max(H.z, 0.);
      vec3 o = mix(c * L * .3183, mirror * .30 + uSunCol * g * s * .8, rail);
      O = done(o, vP);
    }`, landU, { side: DoubleSide }), null).renderOrder = -1;

  // ---------------------------------------------------------------- monorail, flyover, footbridges, platforms
  const built = make(/* glsl */ `
    in vec4 color; in vec2 uv; out vec3 vP, vC; out vec4 vN; out vec2 vUv;
    void main() { vP = position; vN = normal; vC = color.rgb; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, /* glsl */ `
    in vec3 vP, vC; in vec4 vN; in vec2 vUv;
    void main() {
      vec3 n = normalize(vN.xyz); float open = clamp(vN.w * .5 + .5, 0., 1.); vec3 c = lin(vC), V = normalize(cameraPosition - vP);
      vec2 q = abs(n.z) > .7 ? vP.xy : vec2(dot(vP.xy, vec2(-n.y, n.x)), vP.z);
      c *= .80 + .26 * vnoise(q * vec2(.35, .22)) + .12 * vnoise(q * vec2(2.4, .5));
      float s = sunlit(vP, n); vec3 L = ambient(n, open) + uSunCol * max(dot(n, uSunDir), 0.) * s; vec3 o = c * L * .3183 + c * lamplight(vP, n);
      if (vUv.y > 1.5) { vec3 r = reflect(-V, n); float f = .06 + .94 * pow(1. - max(dot(V, n), 0.), 5.); vec3 m = r.z > 0. ? mix(hazeAt(r), uHigh, 1. - exp(-r.z * 3.1)) : uBounce * .5; o = mix(o * .6, m, clamp(f, 0., 1.) * (.3 + .7 * open)) + uSunCol * pow(max(dot(r, uDisc), 0.), 300.) * s; }
      else if (vUv.y > .5) { float w = fwidth(vUv.x) * 4.; float rib = sin(vUv.x * 4. * 6.2831) * clamp(1.2 - w * 2., 0., 1.); o *= 1. + rib * .13; }
      O = done(o, vP);
    }`);
  for (const g of pieces(geometry(mark.landmark), 420)) add(g, built, shell, true);
  // ---------------------------------------------------------------- overhead wires: never thinner than a pixel, only fainter
  {
    const W = mark.wire.attrs.at.array; const p = []; const e = []; let o = 0;
    for (const n of land.wires) { for (let i = 0; i < n - 1; i++) { const a = (o + i) * 3; p.push(W[a], W[a + 1], W[a + 2]); e.push(W[a + 3], W[a + 4], W[a + 5]); } o += n; }
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(16), 4)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('a', new InstancedBufferAttribute(new Float32Array(p), 3)); g.setAttribute('b', new InstancedBufferAttribute(new Float32Array(e), 3)); g.instanceCount = p.length / 3;
    const m = add(g, make(/* glsl */ `
      in vec3 a, b; uniform vec2 uView; out vec3 vP; out float vA; out float vS;
      void main() {
        vec4 p = projectionMatrix * viewMatrix * vec4(a, 1.), q = projectionMatrix * viewMatrix * vec4(b, 1.); vP = mix(a, b, position.x);
        if (p.w < 1. || q.w < 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec2 d = normalize((q.xy / q.w - p.xy / p.w) * uView + 1e-6), n = vec2(-d.y, d.x); vec4 c = mix(p, q, position.x);
        float px = .022 * projectionMatrix[1][1] * uView.y * .5 / c.w, w = max(px, 1.1); vA = min(1., px / w * 1.6 + .05); vS = position.y;
        c.xy += n * position.y * w * .5 / uView * 2. * c.w; gl_Position = c;
      }`, 'in vec3 vP; in float vA; in float vS; void main() { vec3 o = film(distant(vec3(.035, .030, .028) + uSunCol * .02, vP)); O = vec4(o, vA); }', { uView: v(new Vector2(1280, 720)) }, { transparent: true, depthWrite: false }), null);
    m.renderOrder = 6; air.uView = m.material.uniforms.uView;
  }

  // ---------------------------------------------------------------- trees
  trees({ part: part.tree, make, shade, add, tex: leaf, small });

  details({ part, mark, make, shade, add, small });

  // ---------------------------------------------------------------- the shop, and everything that drives past it
  const adda = shop({ part: part.shop, make, shell, add, sign, badge }); adda.uShade.value = new Vector3(1, 1, 1);
  const cars_ = traffic({ part, way: part.route.attrs.at, routes: head.routes, make, add, small });

  const eye = new OrthographicCamera();
  function shadowMap(w, h) { const t = new WebGLRenderTarget(w, h, { depthTexture: new DepthTexture(w, h, UnsignedIntType), minFilter: NearestFilter, magFilter: NearestFilter }); Object.assign(t.depthTexture, { compareFunction: LessEqualCompare, minFilter: LinearFilter, magFilter: LinearFilter }); return t; }

  // ---------------------------------------------------------------- the name of the place, as tall as its houses
  const word = add(geometry(part.vadala), make('uniform mat4 uAt; out vec3 vP, vN, vL; void main() { vL = position; vP = (uAt * vec4(position, 1.)).xyz; vN = mat3(uAt) * normal.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', /* glsl */ `
    in vec3 vP, vN, vL; uniform vec3 uTone; uniform vec2 uGlow;
    void main() {
      vec3 n = normalize(vN), V = normalize(cameraPosition - vP); float s = sunlit(vP, n), nl = max(dot(n, uSunDir), 0.); vec3 r = reflect(-V, n); float f = .035 + .5 * pow(1. - max(dot(n, V), 0.), 5.);
      float foot = .55 + .45 * smoothstep(0., 9., vP.z); vec3 o = uTone * (ambient(n, foot) + uSunCol * nl * s) * .3183 + mix(hazeAt(r), uHigh, 1. - exp(-max(r.z, 0.) * 3.1)) * f * foot * .8 + uTone * uGlow.x;
      O = done(o, vP);
    }`, { uAt: v(new Matrix4()), uTone: v(new Vector3(0.90, 0.17, 0.006)), uGlow: v(new Vector2(0.10, 0)) }), null);
  const wordShade = shade('uniform mat4 uAt; void main() { gl_Position = projectionMatrix * viewMatrix * uAt * vec4(position, 1.); }', 'precision highp float; out vec4 O; void main() { O = vec4(1.); }', { uAt: word.material.uniforms.uAt }); const foot = { x: 0, y: 0, em: 60, k: -1 };
  /** Stands the word somewhere: middle of its foot, compass direction its face looks to, height of one em. */
  function stand(x, y, z, az, em) { const k = em / 60; const [, adv] = words.words.vadala; const a = (az + 180) * D; const c = Math.cos(-a); const s = Math.sin(-a); const m = word.material.uniforms.uAt.value; m.set(c * k, -s * k, 0, 0, s * k, c * k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1); const o = new Vector3(adv / 2, 8, 0).applyMatrix4(m); m.setPosition(x - o.x, y - o.y, z); Object.assign(foot, { x, y, em, k: -1 }); }
  /** 0 = under the ground, 1 = all the way up. Its shadow is drawn again whenever it has moved. */
  function rise(k) {
    if (k === foot.k) return; foot.k = k; const up = k > 0.002; word.visible = up; word.userData.gone = !up; air.uWord.value = up ? 1 : 0; if (!up) return;
    const m = word.material.uniforms.uAt.value.elements; m[14] = -(1 - k) * foot.em * 0.7; const s = air.uSunDir.value; const w = foot.em * 1.55; const h = foot.em * 0.46; const t = word.userData.map ??= shadowMap(small ? 1024 : 2048, small ? 384 : 768);
    Object.assign(eye, { left: -w, right: w, top: h, bottom: -h, near: 1, far: 1100 }); eye.up.set(0, 0, 1); eye.position.set(foot.x, foot.y, foot.em * 0.3).addScaledVector(s, 320); eye.lookAt(foot.x, foot.y, foot.em * 0.3); eye.updateMatrixWorld(); eye.updateProjectionMatrix();
    air.uCastW.value.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse); air.tCastW.value = null;
    const keep = renderer.getRenderTarget(); const own = word.material; word.material = wordShade; renderer.setRenderTarget(t); renderer.clear(); renderer.render(word, eye); renderer.setRenderTarget(keep); word.material = own; air.tCastW.value = t.depthTexture;
  }

  // ---------------------------------------------------------------- sky
  const sg = new BufferGeometry(); sg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3)); sg.setAttribute('normal', new BufferAttribute(new Float32Array(12), 4));
  const uUn = v(new Matrix4());
  const dome = add(sg, make('uniform mat4 uUn; out vec3 vD; uniform vec3 cameraPosition; void main() { vec4 p = uUn * vec4(position.xy, 1., 1.); vD = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 1., 1.); }', 'in vec3 vD; void main() { O = vec4(film(heaven(normalize(vD))), 1.); }', { uUn }, { depthWrite: false }), null); dome.renderOrder = -9;

  // ---------------------------------------------------------------- the sun draws its shadows once
  function cast(i, centre, half, w, h, far = 900) {
    const target = shadowMap(w, h);
    const s = air.uSunDir.value; const down = half * s.z + 60; // seen from a low sun the ground is a narrow band
    Object.assign(eye, { left: -half, right: half, top: down, bottom: -down, near: 1, far: far * 2 }); eye.up.set(0, 0, 1);
    eye.position.copy(centre).addScaledVector(s, far); eye.lookAt(centre); eye.updateMatrixWorld(); eye.updateProjectionMatrix();
    air[`uCast${i}`].value.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    const swap = []; for (const m of scene.children) { m.visible = !!m.userData.shade; if (m.userData.shade) { swap.push([m, m.material]); m.material = m.userData.shade; } }
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(null);
    for (const [m, a] of swap) m.material = a; for (const m of scene.children) m.visible = !m.userData.gone;
    air[`tCast${i}`].value = target.depthTexture;
  }
  function shadows() {
    const q = small ? 0.5 : 1;
    cast(0, new Vector3(-4, 0, 0), 72, 4096 * q, 2048 * q, 500); cast(1, new Vector3(90, 130, 0), 470, 4096 * q, 2048 * q, 900); cast(2, new Vector3(450, -50, 0), 2900, 4096 * q, 1024 * q, 4000);
  }
  // ---------------------------------------------------------------- a bright afternoon, the last sun, the first lamps
  const GOLD = {}; const NOON = { uSunCol: [9.0, 6.8, 4.3], uUp: [1.18, 1.34, 1.62], uSide: [0.74, 0.60, 0.48], uBounce: [0.68, 0.55, 0.40], uCool: [0.62, 0.66, 0.78], uWarm: [1.5, 0.98, 0.56], uHigh: [0.22, 0.40, 0.78], uCloud: [1.8, 1.45, 1.1], uMist: [0.00016, 130, 0.9, 1.18] };
  const DUSK = { uSunCol: [0, 0, 0], uUp: [0.070, 0.105, 0.25], uSide: [0.13, 0.078, 0.110], uBounce: [0.045, 0.036, 0.048], uCool: [0.285, 0.185, 0.290], uWarm: [0.80, 0.34, 0.18], uHigh: [0.030, 0.058, 0.185], uCloud: [0.40, 0.165, 0.16], uMist: [0.00018, 120, 0.40, 1.75] };
  for (const k in DUSK) GOLD[k] = air[k].value.toArray();
  const soft = (t) => t * t * (3 - 2 * t);
  /** k: from the golden hour (0) to dusk (1). early: how much of the afternoon is left (1 = all of it). */
  function mood(k, early = 0) {
    const e = soft(k); const d = soft(early);
    for (const n in DUSK) air[n].value.fromArray(GOLD[n].map((a, i) => { const g = a + (NOON[n][i] - a) * d; return n === 'uSunCol' ? g * Math.max(0, 1 - k * 1.7) ** 1.5 : g + (DUSK[n][i] - g) * e; }));
    const lamps = Math.min(1, Math.max(0, (k - 0.3) / 0.5)); air.uDusk.value = soft(lamps); adda.uLamps.value = 0.45 + 1.55 * air.uDusk.value; adda.uShade.value.set(1 - 0.93 * e, 1 - 0.89 * e, 1 - 0.80 * e).multiplyScalar(1 + 0.6 * d); cars_.uHead.value = air.uDusk.value; cars_.uDeep.value = Math.max(0, 1 - k * 1.7);
  }
  return { scene, air, shadows, head, adda, word, stand, rise, mood, traffic: cars_, draw(camera, target = null) { uUn.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); renderer.setRenderTarget(target); renderer.render(scene, camera); } };
}
