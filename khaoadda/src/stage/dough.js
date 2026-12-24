// What the cook shouts when a bhatura comes up round, in letters of the same dough. They lie flat on the counter behind the pan
// and puff up one after the other. Same crust, same sun, same oven-warm shade as the bread they are talking about.
import { Group, InterleavedBuffer, InterleavedBufferAttribute, Matrix3, Mesh, PlaneGeometry, Vector2 } from 'three';
import { geometry, pack } from './load.js';
import { PREMULTIPLIED } from './materials.js';

export async function dough({ tex, mats, shared, small }) {
  const [head, crust, shade] = await Promise.all([pack('h', small), shared.bread('bhatura9'), tex.get('h_shade', { srgb: false, half: true, mips: false })]);
  const group = new Group(); const [, adv, x0, y0, , x1, y1] = head.words.phool;
  const uRise = { value: 0 }; const uLight = { value: 0 }; const uGone = { value: 0 }; const uLay = { value: new Matrix3() }; const uTall = { value: 1 };
  const LAY = /* glsl */ `
    uniform float uRise, uTall; uniform mat3 uLay;
    vec2 lay(vec2 p) { vec3 q = uLay * vec3(p, 1.); return q.xy / q.z; }                       // from the line of type to the counter
    // every letter starts a moment after the one before it, and every patch of skin lifts on its own clock
    float puff(vec2 p) {
      float n = sin(p.x * 5.1 + 1.) * sin(p.y * 6.3 + 2.) * .5 + .5, t = clamp(uRise * 1.75 - p.x / ${adv.toFixed(2)} * .55 - n * .16, 0., 1.);
      return 1. - pow(1. - t, 3.) + sin(t * 9.4) * .16 * (1. - t) * t * 4.;
    }`;
  const shape = geometry(head.m[0]); shape.setAttribute('edge', new InterleavedBufferAttribute(new InterleavedBuffer(shape.attributes.normal.array, 4), 1, 3, true)); // how far from the outline
  const word = new Mesh(shape, mats.make(/* glsl */ `
    ${LAY} in float edge; out vec2 vQ; out float vS, vE; out vec3 vA, vB;
    void main() {
      float s = puff(position.xy), h = uTall * mix(.17, 1., s); vec2 p = position.xy;
      vec2 c = lay(p), a = (lay(p + vec2(.01, 0.)) - c) * 100., b = (lay(p + vec2(0., .01)) - c) * 100.; vec2 g = -normal.xy / max(normal.z, .12);
      vWP = vec3(c, position.z * h + .02); vQ = position.xy; vS = s; vE = edge; vA = vec3(normalize(a), 0.); vB = vec3(normalize(b), 0.);
      vN = normalize(cross(vec3(a, g.x * h), vec3(b, g.y * h)));
      gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.);
    }`, /* glsl */ `
    in vec2 vQ; in float vS, vE; in vec3 vA, vB; uniform sampler2D tAlb, tNrm; uniform float uLight, uGone;
    void main() {
      // a piece of the top of the loaf, folded so that it never ends. From its relief only the blisters: the roundness is the letters' own
      vec2 g = mat2(.83, .56, -.56, .83) * vQ * .42 + vec2(.13, .31), f = abs(fract(g) * 2. - 1.), k = sign(fract(g) - .5), uv = .5 + (f - .5) * .46;
      vec3 alb = texture(tAlb, uv).rgb, d = (texture(tNrm, uv).rgb - textureLod(tNrm, uv, 5.).rgb) * 2.; d.xy = (d.xy * k) * mat2(.83, .56, -.56, .83);
      vec3 N0 = normalize(vN), N = normalize(N0 + (vA * d.x + vB * d.y) * 1.1 * vS), V = normalize(cameraPosition - vWP);
      alb = mix(vec3(.70, .53, .32), alb * vec3(1.02, .93, .78), smoothstep(.20, 1., vS));
      // the low sun only grazes them from behind. What shows their shape is the light it throws back from the wall: from the upper left, where the bread has its highlight too
      const vec3 KEY = vec3(-.60, -.30, .74);
      float side = max((dot(N, uSun) + .25) / 1.25, 0.), up = N0.z * .5 + .5, key = max(dot(N, KEY) * .80 + .20, 0.);
      vec3 sun = uSunC * .3183, L = sun * side * side * .75 + max(uTableL - sun * uSun.z, uTableL * .22) * up * up * .55 + mix(sun, vec3(lum(sun)) * vec3(1.12, .98, .80), .55) * key * 1.0;
      L *= mix(vec3(.46, .36, .28), vec3(1.), smoothstep(.02, .62, N0.z)) * mix(vec3(.40, .29, .21), vec3(1.), smoothstep(.0, .22, vE));   // little light reaches the folds, and it is warm
      float brown = 1. - smoothstep(.10, .62, alb.g), rough = mix(.44, .29, brown), nv = max(dot(N, V), 0.), F = fresnel(nv, .04, rough);
      O = vec4(encode((alb * L * (1. - F) + F * env(reflect(-V, N), rough) * .6) * uLight), mix(.5, lens(), mix(.2, 1., uGone)));   // it is there to be read: no haze, hardly any blur, until the lens goes for the bread
    }`, { uRise, uLight, uGone, uLay, uTall, tAlb: { value: crust.alb }, tNrm: { value: crust.nrm } }));
  const [sx, sy, ex, ey] = head.shade; const uFall = { value: new Vector2() };
  const shadow = new Mesh(new PlaneGeometry(1, 1, 12, 6).translate(0.5, 0.5, 0), mats.make(/* glsl */ `
    ${LAY} uniform vec2 uFall; out vec2 vQ;
    void main() { vQ = position.xy; vWP = vec3(lay(mix(vec2(${sx}, ${sy}), vec2(${ex}, ${ey}), position.xy)) + uFall, .012); vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.); }`, /* glsl */ `
    in vec2 vQ; uniform sampler2D tShade; uniform float uRise, uLight;
    void main() { vec2 t = texture(tShade, vQ).rg; float a = (mix(.45, .30, uRise) * t.r + mix(.15, .62, uRise) * t.g) * uLight; O = vec4(vec3(.010, .003, .001) * a, a); }`, { uRise, uLight, uLay, uTall, uFall, tShade: { value: shade } }, { ...PREMULTIPLIED, transparent: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); // it belongs to the table: painted before the letters, and hidden by the pan
  shadow.renderOrder = 0; word.renderOrder = 1;
  for (const m of [shadow, word]) { m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); }

  return {
    group, loose: true, ink: [x0, y0, x1, y1],
    /**
     * Where it lies. Letters on a table lean and squat when you look at them from an angle, so these are laid out through the resting camera,
     * like the words on a road: from there they read as if set on the page, from `left` to `right`, with their heads at `top` (page pixels).
     */
    set(camera, { width, height, left, right, top }) {
      const e = (right - left) / (x1 - x0); const base = top + y1 * e;
      const m = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
      const see = new Matrix3().set(m[0], m[4], m[12], m[1], m[5], m[13], m[3], m[7], m[15]).invert();          // from the page to the counter (z = 0)
      uLay.value.set((2 * e) / width, 0, ((left - x0 * e) * 2) / width - 1, 0, (2 * e) / height, 1 - (2 * base) / height, 0, 0, 1).premultiply(see);
      const at = (x, y) => { const q = uLay.value.elements; const w = q[2] * x + q[5] * y + q[8]; return [(q[0] * x + q[3] * y + q[6]) / w, (q[1] * x + q[4] * y + q[7]) / w]; };
      const a = at(0, 0.35); const b = at(adv, 0.35); uTall.value = (Math.hypot(a[0] - b[0], a[1] - b[1]) / adv) * 0.76;
    },
    /** rise: 0 flat, 1 puffed. light: 0 still in the dark. gone: 1 when the lens has gone past it, for the bread. */
    update(rise, light, gone, sun) {
      uRise.value = rise; uLight.value = light * (1 - 0.7 * gone); uGone.value = gone; group.visible = light > 0.004;
      const flat = Math.max(1e-3, Math.hypot(sun.x, sun.y)); const f = (Math.min(1.4, flat / Math.max(sun.z, 0.15)) / flat) * 0.06 * uTall.value * (0.25 + rise);
      uFall.value.set(-sun.x * f, -sun.y * f);
    },
  };
}
