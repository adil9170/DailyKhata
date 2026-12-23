// The layer closest to the lens: a water jug you slide past on the way to the second plate,
// and a pinch of coriander on its way down to the third. Both were rendered in Blender through
// a real lens, so their blur is optical, and both live in the same world as the food: they
// move faster than it only because they are nearer.
import {
  Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Vector2, Vector3,
} from 'three';
import { PREMULTIPLIED } from './materials.js';

const OVER = { ...PREMULTIPLIED, depthTest: false };
// top half: colour (square root, linear light), carried on past the outline. bottom half: coverage.
const CARD = /* glsl */ `
  uniform sampler2D tCard; uniform float uScale;
  vec4 card(vec2 q) { vec3 c = texture(tCard, vec2(q.x, q.y * .5)).rgb; return vec4(c * c * uScale, texture(tCard, vec2(q.x, .5 + q.y * .5)).g); }`;

// distance from the lens, offset across the view, offset up, delay, turn, size, picture
const PINCH = [
  [2.3, -0.62, 0.10, 0.00, 0.4, 0.92, 0], [3.4, 0.42, 0.25, 0.10, 2.1, 1.00, 1], [2.0, 0.78, 0.00, 0.22, 4.0, 0.80, 2],
  [4.4, -0.15, 0.40, 0.16, 5.2, 1.00, 3], [3.0, 1.45, 0.20, 0.30, 1.2, 0.95, 1], [2.6, 1.95, 0.05, 0.42, 3.3, 0.88, 0], [4.0, 2.60, 0.30, 0.36, 0.2, 1.00, 2],
];

export async function near({ tex, mats, meta }) {
  const [jug, leaf] = await Promise.all([
    tex.get('near_jug', { srgb: false, mips: false }), tex.get('near_leaf', { srgb: false, mips: true }),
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

  card.renderOrder = pinch.renderOrder = 6;
  group.add(card, pinch);
  group.traverse((o) => { o.frustumCulled = false; o.matrixAutoUpdate = false; });
  card.visible = pinch.visible = false;
  return {
    group,
    get active() { return card.visible || pinch.visible; },
    /** s: scroll. clock: 0..1 progress of the pinch. */
    update(s, clock, camera) {
      card.visible = s > 4.66 && s < 5.72;
      if (clock <= 0.001) { uFrom.value.copy(camera.position); uBack.value.setFromMatrixColumn(camera.matrixWorld, 2); }
      pinch.visible = clock > 0.001 && clock < 0.999;
      uClock.value = clock;
    },
  };
}
