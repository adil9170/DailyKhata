// 6 AM. What looks like a sunrise over a golden sea is a bhatura puffing up in hot oil.
import {
  CircleGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter,
  Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Scene, Vector2, Vector3, WebGLRenderTarget,
} from 'three';
import { geometry, pack } from './load.js';
import { counterLight } from './day.js';
import { PREMULTIPLIED } from './materials.js';
import { turned } from './shapes.js';

export async function kadhai({ x, tex, mats, shared, small }) {
  const head = await pack('k', small);
  const { oilr, zc, kc, loaf, ring, eye, region } = head;
  const set = {
    id: 'k', x, times: head.times, group: new Group(), base: head.times.map((h) => counterLight(h, new Vector3())),
    uT: { value: 0 }, uLift: { value: new Vector3(1, 1, 1) }, uEye: { value: new Vector3(x + eye[0], eye[1], eye[2] - zc) },
    centre: [x + kc[0], kc[1]], oilr,
  };
  const z0 = -zc; // height of the oil above the counter
  set.group.position.set(x, 0, z0);
  const pair = async (name, opts) => {
    const [l0, l1] = await Promise.all([0, 1].map((i) => tex.get(`k_${name}_l${i}`, { light: true, ...opts })));
    return { tL0: { value: l0 }, tL1: { value: l1 }, tL0c: { value: l0.tint ?? null }, tL1c: { value: l1.tint ?? null }, uLS: { value: new Vector2(...head.light[`k_${name}`]) }, uT: set.uT, uLift: set.uLift };
  };
  const baked = (a, b) => `uniform sampler2D tL0, tL1, tL0c, tL1c; uniform vec2 uLS; uniform float uT; uniform vec3 uLift;
    vec3 light(vec2 q) { return mix(${a} * uLS.x, ${b} * uLS.y, uT) * uLift; }`;
  const LIGHT = baked('lit(tL0, tL0c, q)', 'lit(tL1, tL1c, q)');
  const METAL = baked('texture(tL0, q).rgb', 'texture(tL1, q).rgb');

  const [loafLight, loafLook, ironLight, oilLight, table] = await Promise.all([
    pair('loaf', { half: true }), shared.hero(), pair('kadhai', { light: false }), pair('oil'), tex.get('k_table', { light: true, mips: false }),
  ]);
  const [scale, tiles] = head.light.k_table;
  set.floor = { map: table, steps: head.times, scale, tiles, corner: [set.centre[0] - region / 2, kc[1] - region / 2, 1 / region, 1 / region] };

  // ---------------------------------------------------------------- the bhatura
  const uLoaf = {
    uPuff: { value: 0 },  // 0 a flat disc of dough, 1 fully risen
    uGlow: { value: 1 },  // 1 reads as the sun, 0 reads as bread
    uSwap: { value: 0 },  // before the match cut: fades to the light of the same loaf on plate one
    tS0: { value: null }, tS1: { value: null }, tS0c: { value: null }, tS1c: { value: null }, uSS: { value: 1 }, uST: { value: 0 },
    uDim: { value: new Vector3(...loaf.scale) }, uPos: { value: new Vector3(...loaf.pos) },
    uTall: { value: 1 },  // at its fullest in the first light, then it settles. Measured from the oil, so the waterline never moves
  };
  const LOAF_VERTEX = /* glsl */ `
    in vec2 uv; out vec2 vUv; out vec3 vP; out float vRise;
    uniform float uPuff, uTime, uTall; uniform vec3 uDim, uPos;
    void main() {
      // steam lifts the skin in patches: every part of the disc inflates on its own clock
      float n = sin(position.x * 3.1 + 1.) * sin(position.y * 2.7 + 2.) * .5 + .5;
      float r = length(position.xy);
      float t = clamp(uPuff * 1.55 - n * .30 - smoothstep(.2, 1.1, r) * .25, 0., 1.);
      float s = 1. - pow(1. - t, 3.);
      s += sin(t * 9.4) * .10 * (1. - t) * t * 4.;
      vec3 p = position * mix(vec3(1.05, 1.05, .10), vec3(1.), s);
      vec3 q = p * uDim + uPos;
      q.z *= uTall;
      q.z += sin(uTime * 1.1) * .010; q.xy += vec2(sin(uTime * .53), cos(uTime * .47)) * .012;
      vec4 w = modelMatrix * vec4(q, 1.);
      vWP = w.xyz; vN = normalize(normal / uDim * vec3(1., 1., mix(3., 1., s) / uTall)); vUv = uv; vP = position; vRise = s;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const LOAF_FRAGMENT = /* glsl */ `
    in vec2 vUv; in vec3 vP; in float vRise;
    uniform sampler2D tAlb, tNrm, tS0, tS1, tS0c, tS1c; uniform float uGlow, uSwap, uSS, uST, uTall; uniform vec3 uDim, uPos;
    ${LIGHT}
    vec3 bread() {
      vec3 alb = texture(tAlb, vUv).rgb;
      vec3 nt = texture(tNrm, vUv).rgb * 2. - 1.;
      vec3 N = normalize(nt / (uDim * vec3(1., 1., uTall))), Ng = normalize(vN);
      vec3 L = light(vUv);
      float up = vWP.z - ${z0.toFixed(3)};
      L += uTableL * vec3(.95, .56, .20) * .50 * (1. - smoothstep(.0, .11, up)) * (1. - uSwap);   // hot oil glows up onto the dough
      if (uSwap > 0.) L = mix(L, max(mix(lit(tS0, tS0c, vUv, 5.), lit(tS1, tS1c, vUv, 5.), uST) * uSS, L * .95), uSwap);   // softly, and without the shade of its neighbour there
      float fine = crust(tAlb, vUv); alb *= 1. + fine * vec3(.20, .34, .42);
      alb = mix(vec3(.86, .72, .46), alb, smoothstep(.25, 1., vRise));  // dough takes colour as it rises
      float shape = clamp(1. + .55 * (dot(N, uSun) - dot(Ng, uSun)), .55, 1.5);
      vec3 V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
      float brown = 1. - smoothstep(.10, .62, alb.g), rough = mix(.44, .29, brown);
      float F = fresnel(nv, .04, rough), open = smoothstep(.10, .80, lum(L) / lum(uTableL));
      vec3 c = alb * L * shape * (1. - F) + F * env(reflect(-V, N), rough) * open * .9;
      // first light comes from right behind it. The risen crust is a thin skin around steam, so the
      // sun shines through: brighter where the skin is thin, darker where it has browned.
      if (uGlow > 0.) {
        float h = clamp(up / uTall / (uDim.z * .74 + uPos.z), 0., 1.), g = max(dot(Ng, V), 0.);
        float thin = clamp(.60 + 1.25 * alb.g, .30, 1.35);
        float bump = clamp(1. + .9 * (dot(N, vec3(-.30, -.55, .78)) - dot(Ng, vec3(-.30, -.55, .78))), .5, 1.5);
        float edge = pow(1. - g, 1.5);
        vec3 k = mix(vec3(.78, .120, .006), vec3(1.00, .300, .014), smoothstep(-.02, .30, h));
        k = mix(k, vec3(1.22, .620, .072), smoothstep(.24, 1., h));
        bump = mix(1., bump, smoothstep(.02, .36, h));
        k *= pow(vec3(mix(1., thin * bump, .9)), vec3(.56, 1.30, 1.55)) * (.86 + .34 * edge);     // toasted spots glow red, thin skin glows gold; fuller colour where we look through more of it
        k += vec3(1.34, .90, .32) * (edge * .20 + pow(1. - g, 5.) * .75) * smoothstep(.02, .40, h);   // light wrapping round the edge
        c = c * (1. - uGlow * uGlow) + k / uExp * uGlow;   // both lights add up while day takes over
      }
      return c;
    }`;
  const look = { ...loafLight, tAlb: { value: loafLook.alb }, tNrm: { value: loafLook.nrm }, ...uLoaf };
  const loafMaterial = mats.make(LOAF_VERTEX, `${LOAF_FRAGMENT}\nvoid main() { O = done(bread()); }`, look);
  // for the reflection: linear colour, no tone curve
  const mirrorMaterial = mats.make(LOAF_VERTEX, `${LOAF_FRAGMENT}\nvoid main() { if (vWP.z < ${z0.toFixed(3)}) discard; O = vec4(sqrt(clamp(bread() * uExp * .35, 0., 1.)), 1.); }`, look, { side: DoubleSide });

  const parts = Object.fromEntries(head.m.map((m) => [m.name, m]));
  const loafGeometry = geometry(parts.loaf);
  const bread = new Mesh(loafGeometry, loafMaterial);
  set.group.add(bread);

  // ---------------------------------------------------------------- iron
  const uSea = { value: 1 };
  const IRON = /* glsl */ `
    uniform float uSea;
    vec4 iron(vec3 B) {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vWP), V0 = normalize(uEye - vWP);
      vec3 d = env(reflect(-V, N), .5) - env(reflect(-V0, N), .5);
      B *= clamp(1. + lum(vec3(.060, .042, .030) * d) * .8 / max(lum(B), .02), .4, 2.);   // moving light changes brightness, never hue
      // at first light the iron is lost in the haze: there is only a sea. It comes out of it glowing, red first, like anything seen against the sun
      return done(mix(B, backdrop(-V), pow(vec3(smoothstep(.42, 1., uSea)), vec3(.52, 1., 1.6))));
    }`;
  const pan = new Mesh(turned(parts.kadhai.rows, small ? 128 : 224), mats.make(/* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec2 vUv; uniform vec3 uEye; ${METAL} ${IRON}
    void main() { O = iron(light(vUv)); }`, { ...ironLight, uEye: set.uEye, uSea }, { side: DoubleSide }));
  pan.position.set(kc[0], kc[1], 0);
  const iron = new Mesh(geometry(parts.iron), mats.make(/* glsl */ `
    in vec3 l0, l1; uniform vec2 uLS; uniform float uT; uniform vec3 uLift; out vec3 vL;
    vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = mat3(modelMatrix) * normal; vL = mix(lin(l0) * uLS.x, lin(l1) * uLS.y, uT) * uLift; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec3 vL; uniform vec3 uEye; ${IRON}
    void main() { O = iron(vL); }`, { uLS: { value: new Vector2(...parts.iron.ls) }, uT: set.uT, uLift: set.uLift, uEye: set.uEye, uSea }));
  iron.position.copy(pan.position);
  /** The handles, turned about the middle of the pan. Where it runs off both sides they point straight out of the picture. */
  set.turn = (angle) => { iron.rotation.z = angle; iron.updateMatrix(); };
  pan.renderOrder = iron.renderOrder = -9.8; // at first light the iron is not there yet: what lies beyond it (see dawn.js) is painted over it
  set.group.add(pan, iron);
  const { rows } = parts.kadhai; const wide = Math.max(...rows.map((q) => q[0]));
  set.lip = rows.filter((q) => q[0] > wide - 0.09).map((q) => [q[0], q[1] + pan.position.z + z0]); // its rolled edge, ring by ring: radius, height

  // ---------------------------------------------------------------- oil
  const size = small ? 420 : 900;
  const mirror = new WebGLRenderTarget(size, size, { minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, samples: small ? 0 : 4 });
  const mirrorCamera = new PerspectiveCamera();
  mirrorCamera.matrixAutoUpdate = mirrorCamera.matrixWorldAutoUpdate = false;
  const mirrorScene = new Scene();
  const mirrored = new Mesh(loafGeometry, mirrorMaterial);
  mirrored.position.copy(set.group.position); mirrored.frustumCulled = false; mirrorScene.add(mirrored); set.more = [[loafGeometry, mirrorMaterial]];
  const oilUniforms = {
    tMirror: { value: mirror.texture }, uMirror: { value: new Matrix4() }, uTouch: { value: new Vector3(0, 0, -10) },
    uSea, uGlow: uLoaf.uGlow, uPuff: uLoaf.uPuff,
  };
  const oil = new Mesh(new CircleGeometry(oilr, small ? 96 : 160), mats.make(/* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = vec3(0, 0, 1); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec2 vUv; ${LIGHT}
    uniform sampler2D tMirror; uniform mat4 uMirror; uniform vec3 uTouch; uniform float uSea, uGlow, uPuff;
    vec2 wave(vec2 p, vec2 d, float k, float w, float a) { return d * cos(dot(p, d) * k + uTime * w) * a; }
    vec2 ripple(vec2 q) { return vec2(vnoise(q), vnoise(q + 31.)) - .5; }
    void main() {
      vec2 p = vWP.xy - vec2(${x.toFixed(2)}, 0.);
      float dist = length(cameraPosition - vWP);
      // slow swell, plus fine shimmer that fades with distance so it never flickers
      vec2 g = wave(p, vec2(.94, .34), 2.6, 1.05, .010) + wave(p, vec2(-.42, .91), 3.9, -1.3, .011) + wave(p, vec2(.20, .98), 6.7, 1.9, .010);
      float fine = 1. / (1. + dist * dist * .05);
      g += ripple(p * 7. + vec2(uTime * .22, -uTime * .16)) * .085 * fine * mix(.45, 1., uSea);
      g += ripple(p * 19. - vec2(uTime * .31, uTime * .27)) * .060 * fine * fine * uSea;
      g += ripple(p * 2.3 + vec2(-uTime * .13, uTime * .10)) * .050 * (1. - uSea);      // from above: broad, lazy ripples
      // rings travel out from the frying edge
      float r = length(p); vec2 er = p / max(r, .001);
      float e = exp(-max(r - 1.35, 0.) * 1.6);
      g += er * cos(r * 21. - uTime * 8.) * .042 * e * uPuff;
      g += er * cos(r * 13. - uTime * 6.3 + vnoise(p * 2.) * 3.) * .020 * exp(-max(r - 1.35, 0.) * 1.05) * uPuff * (1. - uSea);
      // and from a fingertip
      vec2 tp = p - uTouch.xy; float tr = length(tp), age = uTime - uTouch.z;
      g += tp / max(tr, .02) * cos(tr * 17. - age * 9.) * exp(-tr * 1.3 - age * 1.5) * .16 * step(0., age) * smoothstep(0., .25, tr);
      // the surface climbs a little where it meets the iron
      vec2 rim = p - vec2(${kc[0].toFixed(2)}, ${kc[1].toFixed(2)}); float shore = ${oilr.toFixed(3)} - length(rim);
      g -= rim / max(length(rim), .001) * smoothstep(.10, .0, shore) * .8 * (1. - uSea);
      vec3 N = normalize(vec3(-g, 1.));
      vec3 V = normalize(cameraPosition - vWP);
      vec3 R = reflect(-V, normalize(vec3(-g * mix(1.9, 1., uSea), 1.))); R.z = abs(R.z);   // from above, ripples show in what they mirror
      float F = fresnel(max(dot(N, V), 0.), .038, .02);
      vec3 L = light(vUv);
      // clear oil in a black iron bowl. Look into it: the ray bends at the surface, runs down to the iron and back up,
      // and the longer its way the deeper the amber. Ripples focus the sun into a slow net of light on the bottom.
      const float RO = ${oilr.toFixed(3)}, DEEP = 1.25;
      float churn = vnoise(p * 1.25 + vec2(uTime * .07, -uTime * .05) + g * 6.) * .65 + vnoise(p * 3.1 - uTime * .06 + g * 9.) * .35;
      vec3 T = refract(-V, N, .68);
      float d0 = DEEP * (1. - dot(rim, rim) / (RO * RO));
      vec2 pb = rim + T.xy / max(-T.z, .3) * max(d0, 0.) * .85;
      float qb = clamp(dot(pb, pb) / (RO * RO), 0., 1.), down = DEEP * (1. - qb), way = max(down, .02) * (1. / max(-T.z, .3) + 1.1);
      vec2 cq = pb * 2.1 + (vec2(vnoise(pb * 1.9 + uTime * .11), vnoise(pb * 1.9 + 7. - uTime * .09)) - .5) * 1.1;
      float net = min(abs(vnoise(cq * 1.7 + uTime * .12) - .5), abs(vnoise(cq * 2.3 + 3.7 - uTime * .10) - .5));
      net = 1. - smoothstep(.0, .42, net); net *= net * smoothstep(.0, .35, down) * smoothstep(.55, 1., lum(L) / lum(uTableL));
      vec3 nb = normalize(vec3(-pb * .95, 1.));                                                  // the bowl's own slope
      float slope = .62 + .55 * max(dot(nb, normalize(vec3(uSun.xy, max(uSun.z, .75)))), 0.);
      vec3 Lw = mix(L, lum(L) * vec3(1.12, .975, .78), .82);
      vec3 floorC = vec3(.150, .078, .040) * (slope + net * .20) * exp(-way * vec3(.06, .26, 1.10));
      vec3 milk = mix(vec3(1.00, .385, .022), vec3(1.16, .550, .050), churn) * (1. - exp(-way * .43)) * .87;
      vec3 body = (floorC + milk) * Lw * 1.06 * mix(vec3(1., .74, .58), vec3(1.), smoothstep(.15, .8, lum(L) / lum(uTableL)));
      body *= clamp(1. - dot(g, normalize(uSun.xy)) * 1.9, .78, 1.38);   // every ripple is a weak lens
      body = mix(body, mix(vec3(.80, .33, .040), vec3(.96, .52, .11), smoothstep(.55, .0, shore)) * (.82 + .36 * churn) / uExp, smoothstep(.0, .72, uSea) * .85);   // sunrise: the oil itself is lit gold
      // sky and haze above the surface, and the sun broken into glints
      vec3 sky = backdrop(R) + uFront * smoothstep(.42, .80, dot(R, vec3(0., -.8, .6)));
      sky += uSunC * .9 * exp(520. * (dot(R, uSun) - 1.)) + uHazeB * 1.4 * exp(260. * (dot(R, uSun) - 1.)) * uSea;
      sky += vec3(1.06, .99, .89) * uDawn / uExp * uHalo.w * .55 * exp(34. * (dot(R, uHalo.xyz) - 1.));   // the path of light towards us
      // the bhatura, mirrored and broken up by the swell
      vec4 m = uMirror * vec4(vWP, 1.); vec2 mu = m.xy / m.w * .5 + .5;
      mu += N.xy * vec2(.22, .62) * (.35 + .65 * uSea);
      vec4 mir = texture(tMirror, clamp(mu, .002, .998));
      // a bright doorway beyond the pan: the soft streaks that tell you it is oil
      sky += vec3(1.32, 1.06, .66) * uTableL * 2.1 * smoothstep(.975, .998, dot(R, vec3(-.36, .665, .654))) * (1. - uSea);
      // low rays meet the iron wall on the far side before they reach the sky
      vec2 rd = normalize(R.xy + 1e-5); float rb = dot(rim, rd), run = -rb + sqrt(max(rb * rb - dot(rim, rim) + RO * RO, 0.));
      float wall = smoothstep(.98, .62, run * R.z / max(length(R.xy), .05)) * (1. - uSea);
      sky = mix(sky, uTableL * vec3(.085, .046, .026), wall);
      sky = mix(sky, mir.rgb * mir.rgb / .35 / uExp, mir.a);
      O = done(mix(body, sky, clamp(F * mix(1.25, 1.1, uSea) + uSea * uSea * (.16 + .30 * F), 0., 1.)));
    }`, { ...oilLight, ...oilUniforms }));
  oil.position.set(kc[0], kc[1], 0);
  set.group.add(oil);

  // ---------------------------------------------------------------- bubbles: a ring that fizzes where dough meets oil
  const count = small ? 760 : 1900;
  const quad = new PlaneGeometry(2, 2);
  const bubbles = new InstancedBufferGeometry();
  bubbles.setIndex(quad.index); bubbles.setAttribute('position', quad.attributes.position);
  const seed = new Float32Array(count * 4);
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count * 4; i++) seed[i] = rnd();
  bubbles.setAttribute('seed', new InstancedBufferAttribute(seed, 4));
  bubbles.instanceCount = count;
  const fizz = new Mesh(bubbles, mats.make(/* glsl */ `
    in vec4 seed; uniform float uTime, uPuff, uGlow, uRing[${ring.length}]; out vec2 vQ; out float vA;
    float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      float life = mix(.35, 1.5, seed.y), c = uTime / life + seed.x * 7., n = floor(c), t = fract(c);
      float a = 6.2831853 * h1(n * 3.7 + seed.z * 91.) - 3.1415927, k = h1(n * 1.3 + seed.w * 57.);
      float f = (a + 3.1415927) / 6.2831853 * ${ring.length}.; int i0 = int(f) % ${ring.length};
      float R = mix(uRing[i0], uRing[(i0 + 1) % ${ring.length}], fract(f));
      float far = pow(k, 7.);
      float d = R - .040 + (k * .05 + far * .40) * mix(1., 1.35, uGlow);
      float size = mix(.011, .056, pow(h1(n + seed.w * 13.), 3.4)) * (1. - far * .62) * mix(1.35, 1., uGlow);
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
  set.loose = true; // everything here is shaped by its shader, so its size on paper means nothing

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
      vec3 o = uAt + rt * k * uSize.z + vec3(0., k * min(uSize.z * .5, .11), 0.);
      vec3 w = o + rt * position.x * uSize.x + vec3(0, 0, 1) * (position.y + .5) * uSize.y;
      vWP = w; vN = normal; vQ = position.xy + .5; vS = seed;
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`, /* glsl */ `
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

