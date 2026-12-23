// 6 AM. What looks like a sunrise over a golden sea is a bhatura puffing up in hot oil.
import {
  CircleGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter,
  Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Scene, Vector2, Vector3, WebGLRenderTarget,
} from 'three';
import { geometry, pack } from './load.js';
import { measured } from './day.js';
import { PREMULTIPLIED } from './materials.js';

export async function kadhai({ x, eye, tex, mats, shared, small }) {
  const head = await pack('k');
  const scale = head.light;
  head.times.forEach((h, i) => measured(h, head.base[i]));
  const { oilr, zc, kc, loaf, ring } = head;

  const set = {
    id: 'k', x, times: head.times, group: new Group(), base: head.base.map((c) => new Vector3(...c)),
    uT: { value: 0 }, uLift: { value: new Vector3(1, 1, 1) }, uEye: { value: new Vector3(x + eye[0], eye[1], eye[2] - zc) },
    uOrigin: { value: new Vector3(x, 0, -9) },
    region: head.region, centre: [x + kc[0], kc[1]], oilr,
  };
  set.group.position.set(x, 0, -zc);
  const z0 = -zc; // height of the oil above the counter
  const pair = async (name, opts) => {
    const [l0, l1] = await Promise.all([tex.get(`k_${name}_l0`, opts), tex.get(`k_${name}_l1`, opts)]);
    return { tL0: { value: l0 }, tL1: { value: l1 }, uLS: { value: new Vector2(...scale[`k_${name}`]) }, uT: set.uT, uLift: set.uLift };
  };
  const LIGHT = /* glsl */ `
    uniform sampler2D tL0, tL1; uniform vec2 uLS; uniform float uT; uniform vec3 uLift;
    vec3 light(vec2 uv) { return mix(texture(tL0, uv).rgb * uLS.x, texture(tL1, uv).rgb * uLS.y, uT) * uLift; }`;

  const [loafLight, loafLook, ironLight, oilLight, t0, t1] = await Promise.all([
    pair('loaf', { half: true }), shared.hero(), pair('kadhai'), pair('oil'), tex.get('k_table_l0'), tex.get('k_table_l1'),
  ]);
  set.shadow = { a: t0, b: t1, scale: new Vector2(...scale.k_table) };

  // ---------------------------------------------------------------- the bhatura
  const uLoaf = {
    uPuff: { value: 0 },  // 0 a flat disc of dough, 1 fully risen
    uGlow: { value: 1 },  // 1 reads as the sun, 0 reads as bread
    uMacro: { value: 0 },
    uSwap: { value: 0 },  // before the match cut: fades to the light of the same loaf on plate one
    tS0: { value: null }, tS1: { value: null }, uSS: { value: 1 }, uST: { value: 0 },
    uDim: { value: new Vector3(...loaf.scale) }, uPos: { value: new Vector3(...loaf.pos) },
  };
  const LOAF_VERTEX = /* glsl */ `
    in vec2 uv; out vec2 vUv; out vec3 vP; out float vRise;
    uniform float uPuff, uTime; uniform vec3 uDim, uPos;
    void main() {
      // steam lifts the skin in patches: every part of the disc inflates on its own clock
      float n = sin(position.x * 3.1 + 1.) * sin(position.y * 2.7 + 2.) * .5 + .5;
      float r = length(position.xy);
      float t = clamp(uPuff * 1.55 - n * .30 - smoothstep(.2, 1.1, r) * .25, 0., 1.);
      float s = 1. - pow(1. - t, 3.);
      s += sin(t * 9.4) * .10 * (1. - t) * t * 4.;
      vec3 p = position * mix(vec3(1.05, 1.05, .10), vec3(1.), s);
      vec3 q = p * uDim + uPos;
      float bob = sin(uTime * 1.1) * .010;
      q.z += bob; q.xy += vec2(sin(uTime * .53), cos(uTime * .47)) * .012;
      vec4 w = modelMatrix * vec4(q, 1.);
      vWP = w.xyz; vN = normalize(normal / uDim * vec3(1., 1., mix(3., 1., s))); vUv = uv; vP = position; vRise = s;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const LOAF_FRAGMENT = /* glsl */ `
    in vec2 vUv; in vec3 vP; in float vRise;
    uniform sampler2D tAlb, tNrm, tS0, tS1; uniform float uGlow, uMacro, uSwap, uSS, uST; uniform vec3 uDim, uPos;
    ${LIGHT}
    vec3 bread() {
      vec3 alb = texture(tAlb, vUv).rgb;
      vec3 nt = texture(tNrm, vUv).rgb * 2. - 1.;
      vec3 N = normalize(nt / uDim), Ng = normalize(vN);
      vec3 L = light(vUv);
      L += uTableL * vec3(.95, .56, .20) * .62 * (1. - smoothstep(.0, .11, vWP.z - ${z0.toFixed(3)})) * (1. - uSwap);   // hot oil glows up onto the dough
      if (uSwap > 0.) L = mix(L, mix(texture(tS0, vUv).rgb, texture(tS1, vUv).rgb, uST) * uSS, uSwap);
      alb = mix(vec3(.86, .72, .46), alb, smoothstep(.25, 1., vRise));  // dough takes colour as it rises
      if (uMacro > .01) {
        vec3 q = vP * 58.; vec2 e = vec2(.35, 0.), a = q.xy + q.z * vec2(.7, .4);
        float h = vnoise(a) + .5 * vnoise(a * 2.3 + 9.);
        vec3 g = vec3(h - vnoise(a + e.xy) - .5 * vnoise((a + e.xy) * 2.3 + 9.), h - vnoise(a + e.yx) - .5 * vnoise((a + e.yx) * 2.3 + 9.), 0.);
        N = normalize(N + (g - N * dot(g, N)) * .55 * uMacro);
        alb *= 1. + (h - .75) * .16 * uMacro;
      }
      float shape = clamp(1. + .55 * (dot(N, uSun) - dot(Ng, uSun)), .55, 1.5);
      vec3 V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
      float brown = 1. - smoothstep(.10, .62, alb.g), rough = mix(.44, .29, brown);
      float F = fresnel(nv, .04, rough), open = smoothstep(.10, .80, lum(L) / lum(uTableL));
      vec3 c = alb * L * shape * (1. - F) + F * env(reflect(-V, N), rough) * open * 1.15;
      // early light: haze and backlight turn the crust into a low sun, without hiding its blisters
      if (uGlow > 0.) {
        float h = clamp((vWP.z - uPos.z - ${z0.toFixed(3)}) / (uDim.z * .74), 0., 1.);
        float relief = clamp(.92 + 1.05 * (lum(alb) - .34) + .55 * (dot(N, normalize(vec3(-.35, -.75, .7))) - dot(Ng, normalize(vec3(-.35, -.75, .7)))), .25, 1.5);
        vec3 disc = mix(vec3(.86, .150, .008), vec3(1.04, .325, .016), smoothstep(-.02, .42, h));
        disc = mix(disc, vec3(1.26, .610, .070), smoothstep(.30, 1.0, h));
        disc = mix(disc, vec3(1.42, .82, .19), pow(1. - nv, 3.) * .5);
        c = mix(c, disc * relief / uExp, uGlow);
      }
      return c;
    }`;
  const loafMaterial = mats.make(LOAF_VERTEX, /* glsl */ `${LOAF_FRAGMENT}
    void main() { O = vec4(encode(haze(bread(), vWP)), 1.); }`, { ...loafLight, tAlb: { value: loafLook.alb }, tNrm: { value: loafLook.nrm }, ...uLoaf });
  // for the reflection: linear colour, no tone curve
  const mirrorMaterial = mats.make(LOAF_VERTEX, /* glsl */ `${LOAF_FRAGMENT}
    void main() { if (vWP.z < ${z0.toFixed(3)}) discard; O = vec4(sqrt(clamp(bread() * .25, 0., 1.)), 1.); }`, { ...loafLight, tAlb: { value: loafLook.alb }, tNrm: { value: loafLook.nrm }, ...uLoaf }, { side: DoubleSide });

  const parts = Object.fromEntries(head.m.map((m) => [m.name, m]));
  const loafGeometry = geometry(parts.loaf);
  const bread = new Mesh(loafGeometry, loafMaterial);
  set.group.add(bread);

  // ---------------------------------------------------------------- iron
  const IRON = /* glsl */ `
    void shadeIron(vec3 B, float occ) {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vWP), V0 = normalize(uEye - vWP);
      vec3 tint = vec3(.060, .042, .030);
      vec3 d = env(reflect(-V, N), .5) - env(reflect(-V0, N), .5);
      float l = lum(tint * d) * occ;   // moving light changes brightness, never hue
      O = vec4(encode(haze(B * max(1. + l / max(lum(B), .02), .4), vWP)), 1.);
    }`;
  const pan = new Mesh(geometry(parts.kadhai), mats.make(/* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec2 vUv; uniform vec3 uEye; ${LIGHT} ${IRON}
    void main() { shadeIron(light(vUv), .8); }`, { ...ironLight, uEye: set.uEye }, { side: DoubleSide }));
  pan.position.set(kc[0], kc[1], 0);
  const iron = new Mesh(geometry(parts.iron), mats.make(/* glsl */ `
    in vec3 l0, l1; uniform vec2 uLS; uniform float uT; uniform vec3 uLift; out vec3 vL;
    vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vL = mix(lin(l0) * uLS.x, lin(l1) * uLS.y, uT) * uLift; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec3 vL; uniform vec3 uEye; ${IRON}
    void main() { shadeIron(vL, .8); }`, { uLS: { value: new Vector2(...parts.iron.ls) }, uT: set.uT, uLift: set.uLift, uEye: set.uEye }));
  iron.position.copy(pan.position);
  set.group.add(pan, iron);

  // ---------------------------------------------------------------- oil
  const mirror = new WebGLRenderTarget(small ? 320 : 640, small ? 320 : 640, { minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, samples: 0 });
  const mirrorCamera = new PerspectiveCamera();
  mirrorCamera.matrixAutoUpdate = mirrorCamera.matrixWorldAutoUpdate = false;
  const mirrorScene = new Scene();
  const mirrored = new Mesh(loafGeometry, mirrorMaterial);
  mirrored.position.copy(set.group.position); mirrored.frustumCulled = false; mirrorScene.add(mirrored);
  const oilUniforms = {
    tMirror: { value: mirror.texture }, uMirror: { value: new Matrix4() }, uTouch: { value: new Vector3(0, 0, -10) },
    uCalm: { value: 1 }, uSea: { value: 1 }, uGlow: uLoaf.uGlow, uPuff: uLoaf.uPuff,
  };
  const oil = new Mesh(new CircleGeometry(oilr, small ? 64 : 96), mats.make(/* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = vec3(0, 0, 1); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec2 vUv; ${LIGHT}
    uniform sampler2D tMirror; uniform mat4 uMirror; uniform vec3 uTouch; uniform float uCalm, uSea, uGlow, uPuff;
    float slab(float v, float h, float e) { return smoothstep(h + e, h - e, abs(v)); }
    // what hangs behind the camera and shows up in every wet surface: the shop's window, two tall panes
    float window(vec3 R) {
      const vec3 W = vec3(-.233, .617, .751), X = vec3(-.9355, -.3533, 0.), Y = vec3(.2653, -.7026, .6595);
      vec2 q = vec2(dot(R, X), dot(R, Y)) / max(dot(R, W), .2);
      return slab(abs(q.x) - .066, .040, .022) * slab(q.y, .105, .034) * step(0., dot(R, W));
    }
    vec2 wave(vec2 p, vec2 d, float k, float w, float a) { return d * cos(dot(p, d) * k + uTime * w) * a; }
    void main() {
      vec2 p = vWP.xy - vec2(${x.toFixed(2)}, 0.);
      float dist = length(cameraPosition - vWP);
      // slow swell, plus fine shimmer that fades with distance so it never aliases
      vec2 g = wave(p, vec2(.94, .34), 2.6, 1.05, .010) + wave(p, vec2(-.42, .91), 3.9, -1.3, .011) + wave(p, vec2(.20, .98), 6.7, 1.9, .010);
      float fine = 1. / (1. + dist * dist * .05);
      vec2 q = p * 7. + vec2(uTime * .22, -uTime * .16);
      g += (vec2(vnoise(q), vnoise(q + 31.)) - .5) * .085 * fine * mix(.45, 1., uSea);
      vec2 q1 = p * 2.3 + vec2(-uTime * .13, uTime * .10);                          // from above: broad, lazy ripples
      g += (vec2(vnoise(q1), vnoise(q1 + 43.)) - .5) * .046 * (1. - uSea);
      vec2 q2 = p * 19. - vec2(uTime * .31, uTime * .27);
      g += (vec2(vnoise(q2), vnoise(q2 + 17.)) - .5) * .060 * fine * fine * uSea;
      // rings travel out from the frying edge
      float r = length(p); vec2 er = p / max(r, .001);
      float e = exp(-max(r - 1.35, 0.) * 1.6);
      g += er * cos(r * 21. - uTime * 8.) * .050 * e * uPuff;
      g += er * cos(r * 13. - uTime * 6.3 + vnoise(p * 2.) * 3.) * .020 * exp(-max(r - 1.35, 0.) * 1.05) * uPuff * (1. - uSea);
      // and from a fingertip
      vec2 tp = p - uTouch.xy; float tr = length(tp), age = uTime - uTouch.z;
      g += tp / max(tr, .02) * cos(tr * 17. - age * 9.) * exp(-tr * 1.3 - age * 1.5) * .16 * step(0., age) * smoothstep(0., .25, tr);
      vec3 N = normalize(vec3(-g * uCalm, 1.));
      vec3 V = normalize(cameraPosition - vWP);
      vec3 R = reflect(-V, N); R.z = abs(R.z);
      float F = fresnel(max(dot(N, V), 0.), .036, .02);
      vec3 L = light(vUv);
      float edge = 1. - smoothstep(${(oilr - 0.55).toFixed(2)}, ${oilr.toFixed(2)}, length(p - vec2(${kc[0].toFixed(2)}, ${kc[1].toFixed(2)})));
      // amber, deeper towards the middle, with slow clouds of hotter oil turning over
      vec3 Lw = mix(L, lum(L) * vec3(1.20, .95, .70), .60);
      float churn = vnoise(p * 1.25 + vec2(uTime * .07, -uTime * .05) + g * 6.) * .65 + vnoise(p * 3.1 - uTime * .06 + g * 9.) * .35;
      vec3 body = mix(vec3(1.06, .55, .10), mix(vec3(.50, .165, .014), vec3(.74, .275, .028), uSea), edge) * Lw * (.80 + .54 * churn);
      body = mix(body, mix(vec3(.93, .47, .10), vec3(.70, .27, .035), edge) * (.80 + .40 * churn) / uExp, uSea * .85);   // sunrise: the oil itself is lit gold
      // sky and haze above the surface
      vec3 sky = mix(mix(hazeCol(R), uMid, smoothstep(0., .30, R.z)), uTop, smoothstep(.12, .78, R.z) * (1. - .85 * uSea));
      float k = 260.; sky += uHazeB * exp(k * (dot(R, uSun) - 1.)) * 1.4;
      sky += vec3(1.0, .80, .50) * window(R) * 4.4 * (1. - uSea);
      // the bhatura, mirrored and broken up by the swell
      vec4 m = uMirror * vec4(vWP, 1.); vec2 mu = m.xy / m.w * .5 + .5;
      mu += N.xy * vec2(.22, .62) * (.35 + .65 * uSea);
      vec4 mir = texture(tMirror, clamp(mu, .002, .998));
      vec3 mc = mir.rgb * mir.rgb * 4.;
      sky = mix(sky, mc, mir.a);
      vec3 c = mix(body, sky, clamp(F * 1.15 + uSea * (.18 + .30 * F), 0., 1.));
      O = vec4(encode(haze(c, vWP)), 1.);
    }`, { ...oilLight, ...oilUniforms }));
  oil.position.set(kc[0], kc[1], 0);
  set.group.add(oil);

  // ---------------------------------------------------------------- bubbles: a ring that fizzes where dough meets oil
  const count = small ? 620 : 1500;
  const quad = new PlaneGeometry(2, 2);
  const bubbles = new InstancedBufferGeometry();
  bubbles.setIndex(quad.index); bubbles.setAttribute('position', quad.attributes.position);
  const seed = new Float32Array(count * 4);
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count * 4; i++) seed[i] = rnd();
  bubbles.setAttribute('seed', new InstancedBufferAttribute(seed, 4));
  bubbles.instanceCount = count;
  const fizz = new Mesh(bubbles, mats.make(/* glsl */ `
    in vec4 seed; uniform float uTime, uPuff, uGlow, uRing[64]; out vec2 vQ; out float vA;
    float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      float life = mix(.35, 1.5, seed.y), c = uTime / life + seed.x * 7., n = floor(c), t = fract(c);
      float a = 6.2831853 * h1(n * 3.7 + seed.z * 91.) - 3.1415927, k = h1(n * 1.3 + seed.w * 57.);
      float f = (a + 3.1415927) / 6.2831853 * 64.; int i0 = int(f) % 64;
      float R = mix(uRing[i0], uRing[(i0 + 1) % 64], fract(f));
      float far = pow(k, 5.);
      float d = R - .03 + far * .62;
      float size = mix(.012, .046, pow(h1(n + seed.w * 13.), 3.2)) * (1. - far * .5) * mix(1.6, 1., uGlow);
      float grow = sqrt(min(t * 2.2, 1.));
      vA = (1. - smoothstep(.86, 1., t)) * smoothstep(0., .08, t) * smoothstep(.12, .5, uPuff);
      size *= grow * smoothstep(.1, .45, uPuff);
      vec3 o = vec3(cos(a) * d, sin(a) * d, 0.);
      o.xy += normalize(o.xy) * t * .05;
      vec4 w = modelMatrix * vec4(o, 1.);
      vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      w.xyz += (rt * position.x + up * position.y) * size + vec3(0, 0, size * .12);
      vWP = w.xyz; vN = normal; vQ = position.xy;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`, /* glsl */ `
    in vec2 vQ; in float vA; uniform float uGlow; uniform mat4 viewMatrix;
    void main() {
      float r2 = dot(vQ, vQ); if (r2 > 1.) discard;
      vec3 n = vec3(vQ, sqrt(1. - r2));
      vec3 N = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * n.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * n.y + vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * n.z);
      vec3 V = normalize(cameraPosition - vWP);
      float rim = pow(1. - n.z, 2.2);
      vec3 R = reflect(-V, N);
      float glint = smoothstep(.93, .985, dot(n, normalize(vec3(-.35, .62, .70)))) + .55 * smoothstep(.95, .99, dot(n, normalize(vec3(.42, -.50, .76))));
      vec3 gold = mix(uTableL * vec3(1.05, .62, .20), vec3(1.0, .56, .13) / uExp, uGlow);
      vec3 c = mix(gold * .75, uHazeB, rim * .55) + uHazeB * glint;
      float a = clamp(.16 + .62 * rim + glint, 0., 1.) * vA * (1. - smoothstep(.90, 1., r2));
      O = vec4(encode(haze(c, vWP)) * a, a);
    }`, { uPuff: uLoaf.uPuff, uGlow: uLoaf.uGlow, uRing: { value: ring } }, PREMULTIPLIED));
  fizz.renderOrder = 2;
  set.group.add(fizz);

  set.group.traverse((o) => { o.frustumCulled = false; if (o !== set.group) { o.matrixAutoUpdate = false; o.updateMatrix(); } });

  const flip = new Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 2 * z0, 0, 0, 0, 1);
  set.loaf = { mesh: bread, uniforms: uLoaf, scale: loaf.scale, pos: loaf.pos, z0 };
  set.oil = oilUniforms;
  /** Draw the mirrored loaf into its small buffer. */
  set.reflect = (renderer, camera) => {
    mirrorCamera.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
    mirrorCamera.matrixWorldInverse.copy(mirrorCamera.matrixWorld).invert();
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
    // points on the surface are their own mirror image, so they look themselves up directly
    oilUniforms.uMirror.value.multiplyMatrices(mirrorCamera.projectionMatrix, mirrorCamera.matrixWorldInverse);
    const a = renderer.getClearAlpha();
    renderer.setRenderTarget(mirror); renderer.setClearAlpha(0); renderer.clear(); renderer.render(mirrorScene, mirrorCamera);
    renderer.setRenderTarget(null); renderer.setClearAlpha(a);
  };
  set.dispose = () => mirror.dispose();
  return set;
}

/** Steam: soft, slow wisps. Card stack with domain-warped noise, lit from the sun side. */
export function steam({ mats, count = 5 }) {
  const g = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) seed[i] = i;
  g.setAttribute('seed', new InstancedBufferAttribute(seed, 1));
  g.instanceCount = count;
  const uniforms = { uAt: { value: new Vector3() }, uSize: { value: new Vector3(1.6, 2.2, 0.5) }, uAmount: { value: 0 }, uCount: { value: count } };
  const mesh = new Mesh(g, mats.make(/* glsl */ `
    in float seed; uniform vec3 uAt, uSize; uniform float uCount; out vec2 vQ; out float vS;
    void main() {
      vec3 rt = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], 0.));
      float k = seed - (uCount - 1.) * .5;
      vec3 o = uAt + rt * k * uSize.z + vec3(0., k * .11, 0.);
      vec3 w = o + rt * position.x * uSize.x + vec3(0, 0, 1) * (position.y + .5) * uSize.y;
      vWP = w; vN = normal; vQ = position.xy + .5; vS = seed;
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`.replace('', ''), /* glsl */ `
    in vec2 vQ; in float vS; uniform float uAmount;
    void main() {
      float y = vQ.y;
      vec2 p = vec2((vQ.x - .5) * 2.1, y * 1.7) + vS * 7.3;
      p.y -= uTime * (.17 + .03 * vS);
      vec2 w = vec2(vnoise(p * 1.4 + uTime * .05), vnoise(p * 1.4 + 9.)) - .5;
      float n = vnoise(p * 1.9 + w * 2.4) * .62 + vnoise(p * 4.3 + w * 3.1) * .38;
      float x = vQ.x - .5 + w.x * .34 * y;
      float body = exp(-x * x * mix(34., 10., y)) * smoothstep(0., .16, y) * smoothstep(1., .30, y);
      float a = smoothstep(.40, .92, n) * body * uAmount;
      if (a < .003) discard;
      vec3 c = uHazeB * 1.10 + uSunC * .05;
      O = vec4(encode(c) * a, a);
    }`, uniforms, { ...PREMULTIPLIED, side: DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  mesh.matrixAutoUpdate = false;
  return { mesh, uniforms };
}

