// The layer closest to the lens. On the way to the second plate: marigolds on a string over the front of the stall, one lemon with
// seven chillies against the evil eye, and a water jug you slide past. On the way to the third: a pinch of coriander coming down.
// All of it was rendered in Blender, blurred the way a lens would blur it, and lives in the same world as the food:
// it moves faster than the food only because it is nearer.
import {
  Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Vector2, Vector3,
} from 'three';
import { PREMULTIPLIED } from './materials.js';

const OVER = { ...PREMULTIPLIED, depthTest: false };
// top half: colour (square root, linear light), carried on past the outline. bottom half: coverage.
// Out of focus and close to the lens, a card is often shown far larger than it is: a cubic filter keeps it soft instead of stepped.
const CARD = /* glsl */ `
  uniform sampler2D tCard; uniform float uScale;
  vec4 cubic(float v) { vec4 n = vec4(1., 2., 3., 4.) - v, s = n * n * n; float x = s.x, y = s.y - 4. * s.x, z = s.z - 4. * s.y + 6. * s.x; return vec4(x, y, z, 6. - x - y - z) / 6.; }
  vec3 soft(vec2 p, vec2 size) {
    p = p * size - .5; vec2 f = fract(p); p -= f;
    vec4 a = cubic(f.x), b = cubic(f.y), s = vec4(a.xz + a.yw, b.xz + b.yw), o = (p.xxyy + vec2(-.5, 1.5).xyxy + vec4(a.yw, b.yw) / s) / size.xxyy;
    float x = s.x / (s.x + s.y), y = s.z / (s.z + s.w);
    return mix(mix(texture(tCard, o.yw).rgb, texture(tCard, o.xw).rgb, x), mix(texture(tCard, o.yz).rgb, texture(tCard, o.xz).rgb, x), y);
  }
  vec4 card(vec2 q) {
    vec2 size = vec2(textureSize(tCard, 0)); float e = 1.5 / size.y, y = clamp(q.y * .5, e, .5 - e);
    vec3 c = soft(vec2(q.x, y), size); return vec4(c * c * uScale, soft(vec2(q.x, .5 + y), size).g);
  }`;

// distance from the lens, offset across the view, offset up, delay, turn, size, picture
const PINCH = [
  [2.3, -0.62, 0.10, 0.00, 0.4, 0.92, 0], [3.4, 0.42, 0.25, 0.10, 2.1, 1.00, 1], [2.0, 0.78, 0.00, 0.22, 4.0, 0.80, 2],
  [4.4, -0.15, 0.40, 0.16, 5.2, 1.00, 3], [3.0, 1.45, 0.20, 0.30, 1.2, 0.95, 1], [2.6, 1.95, 0.05, 0.42, 3.3, 0.88, 0], [4.0, 2.60, 0.30, 0.36, 0.2, 1.00, 2],
];

// What hangs from the beam: the middle of the card's top edge (wide screens; upright ones see further up), its scale, how far it swings
const HANGS = { phool: { at: [8.9, -3.0], foot: [1.66, 2.35], k: 0.80, swing: 0.016, late: 0 }, mirch: { at: [14.05, -4.2], foot: [0.55, 1.05], k: 0.70, swing: 0.030, late: 1.7 } };

export async function near({ tex, mats, meta }) {
  const [jug, leaf, phool, mirch] = await Promise.all([
    tex.get('near_jug', { srgb: false, mips: false }), tex.get('near_leaf', { srgb: false, mips: true }),
    tex.get('near_phool', { srgb: false, mips: false, half: true }), tex.get('near_mirch', { srgb: false, mips: false, half: true }),
  ]);
  const quad = new PlaneGeometry(1, 1);
  const group = new Group();

  const card = new Mesh(quad, mats.make(/* glsl */ `
    uniform vec3 cameraPosition, uAt; uniform vec2 uSize; out vec2 vQ;
    void main() {
      vec3 d = normalize(cameraPosition - uAt), r = normalize(cross(vec3(0., 0., 1.), d)), u = cross(d, r);
      vWP = uAt + r * position.x * uSize.x + u * position.y * uSize.y; vN = d; vQ = vec2(position.x + .5, .5 - position.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.);
    }`, /* glsl */ `
    in vec2 vQ; ${CARD}
    void main() { vec4 t = card(vQ); if (t.a < .004) discard; O = vec4(encode(t.rgb) * t.a, t.a); }`, {
    tCard: { value: jug }, uScale: { value: meta.jug.scale }, uAt: { value: new Vector3(...meta.jug.at) }, uSize: { value: new Vector2(...meta.jug.size) },
  }, OVER));

  const hung = Object.entries({ phool, mirch }).map(([name, map]) => {
    const { at, foot, k, swing, late } = HANGS[name]; const [w, h] = meta[name].size.map((v) => v * k); const uTop = { value: new Vector3(at[0], at[1], foot[0] + h) };
    const m = new Mesh(quad, mats.make(/* glsl */ `
      uniform vec3 uTop; uniform vec2 uSize; uniform float uTime, uSwing, uLate; out vec2 vQ;
      void main() {
        float down = .5 - position.y, a = (sin(uTime * .83 + uLate) + .4 * sin(uTime * 1.31 + uLate * 2.)) * uSwing * down;   // the morning breeze: nothing at the beam, most at the end
        vWP = uTop + vec3(position.x * uSize.x + a * uSize.y, a * uSize.y * .5, -down * uSize.y); vN = vec3(0., -1., 0.); vQ = vec2(position.x + .5, down);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.);
      }`, /* glsl */ `
      in vec2 vQ; ${CARD}
      void main() { vec4 t = card(vQ); if (t.a < .004) discard; O = vec4(encode(t.rgb) * t.a, t.a); }`, {
      tCard: { value: map }, uScale: { value: meta[name].scale }, uTop, uSize: { value: new Vector2(w, h) }, uSwing: { value: swing }, uLate: { value: late },
    }, OVER));
    m.lift = (tall) => { uTop.value.z = foot[+tall] + h; }; return m;
  });

  const g = new InstancedBufferGeometry();
  g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position); g.setAttribute('normal', quad.attributes.normal);
  g.setAttribute('a', new InstancedBufferAttribute(new Float32Array(PINCH.flatMap((p) => p.slice(0, 4))), 4));
  g.setAttribute('b', new InstancedBufferAttribute(new Float32Array(PINCH.flatMap((p) => p.slice(4))), 3));
  g.instanceCount = PINCH.length;
  const uClock = { value: 0 }; const uFrom = { value: new Vector3() }; const uBack = { value: new Vector3() };
  const pinch = new Mesh(g, mats.make(/* glsl */ `
    in vec4 a; in vec3 b; uniform vec3 uFrom, uBack; uniform float uClock; out vec2 vQ; out float vA;
    void main() {
      float t = clamp((uClock - a.w * .6) / .52, 0., 1.);
      vec3 r = normalize(cross(vec3(0., 0., 1.), uBack)), u = cross(uBack, r);
      vec3 c = uFrom - uBack * a.x + r * a.y + u * (a.x * .42 + a.z);          // starts just above the frame
      c.z -= t * a.x * 1.15; c += r * sin(t * 7. + b.x * 3.) * .10;
      float k = b.x + t * (3.2 + sin(b.x * 5.)), flip = .45 + .55 * abs(cos(t * 5.5 + b.x * 2.));
      vec2 q = position.xy * vec2(1., flip); q = mat2(cos(k), sin(k), -sin(k), cos(k)) * q * .52 * b.y;
      vec4 v = viewMatrix * vec4(c, 1.); v.xy += q;
      vWP = c; vN = uBack; vQ = vec2((position.x + .5 + b.z) * .25, .5 - position.y);
      vA = smoothstep(0., .04, t) * smoothstep(1., .96, t);
      gl_Position = projectionMatrix * v;
    }`, /* glsl */ `
    in vec2 vQ; in float vA; ${CARD}
    void main() { vec4 t = card(vQ); if (t.a < .004) discard; O = vec4(encode(t.rgb) * t.a, t.a) * vA; }`, {
    tCard: { value: leaf }, uScale: { value: meta.leaf.scale }, uClock, uFrom, uBack,
  }, OVER));

  hung[0].renderOrder = 5.8; card.renderOrder = pinch.renderOrder = 6; hung[1].renderOrder = 6.1;
  group.add(card, pinch, ...hung);
  group.traverse((o) => { o.frustumCulled = false; o.matrixAutoUpdate = false; });
  for (const m of group.children) m.visible = false;
  return {
    group,
    get active() { return group.children.some((m) => m.visible); },
    /** s: scroll. clock: 0..1 progress of the pinch. */
    update(s, clock, camera, tall) {
      card.visible = s > 4.7 && s < 5.8;
      for (const m of hung) { m.visible = s > 4.64 && s < 5.9; m.lift(tall); }
      if (clock <= 0.001) { uFrom.value.copy(camera.position); uBack.value.setFromMatrixColumn(camera.matrixWorld, 2); }
      pinch.visible = clock > 0.001 && clock < 0.999;
      uClock.value = clock;
    },
  };
}
