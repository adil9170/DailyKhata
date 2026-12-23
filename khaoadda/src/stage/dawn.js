// The first picture, in depth. From far to near: clouds, the towers of Wadala, its houses and the monorail station, trees and
// masts of the rail yard (all cut out of the 3D model of the place, see tools/skyline.mjs), then the title, then the bread.
// Each stands at its own distance, so each moves at its own speed as soon as the camera or the visitor's pointer does.
import { ConstantAlphaFactor, CustomBlending, Group, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Vector2, Vector3, Vector4 } from 'three';
import { geometry, pack } from './load.js';
import { PLACE } from './timeline.js';
import { smooth } from './track.js';

/** Laid over what is there, and noted for the lens as `focus` (0.5 = sharp). */
const over = (focus) => ({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ConstantAlphaFactor, blendDstAlpha: OneMinusSrcAlphaFactor, blendAlpha: focus });

// colour of the file, how far to the right (wide windows, phones: there the bread fills the middle, so the city stands at the edges) and behind the bread, width and height in units, how dark
const LAYERS = [
  { of: [0, 0, 1], x: [18, 10.5], y: 44, w: 92, h: 11.2, k: 0.40, ink: '#9a5f6b', focus: 0.53 },
  { of: [0, 1, 0], x: [0, 2], y: 21, w: 52, h: 6.6, k: 0.42, ink: '#8d4f50', focus: 0.52 },
  { of: [1, 0, 0], x: [0, 3.6], y: 10.5, w: 33, h: 4.35, k: 0.58, ink: '#7a3b34', focus: 0.51 },
];
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return new Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
// distance on the page from the middle of the bread: for its light in the air measured by the smaller side of the picture, for the title by its height
const FADE = 'uniform vec4 uHeart; float near(vec2 p, float unit) { return length(p - uHeart.xy) / unit; }';

export async function dawn({ tex, mats, small, level }) {
  const [head, line, cloud] = await Promise.all([pack('o', small), tex.get('o_line', { srgb: false, half: true }), tex.get('o_cloud', { srgb: false, half: true, mips: false })]);
  const group = new Group(); const uHeart = { value: new Vector4(0, 0, 1, 1) }; const uFade = { value: 1 }; const quad = new PlaneGeometry(1, 1);
  const flat = (vertex, fragment, uniforms, focus, order) => {
    // painted right after the sky and before everything else, whatever its distance
    const m = new Mesh(quad, mats.make(vertex, fragment, { uHeart, uFade, ...uniforms }, { ...over(focus), transparent: false, depthTest: false }));
    m.renderOrder = order; m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); return m;
  };
  const place = 'uniform vec3 uAt; uniform vec2 uSize; out vec2 q; void main() { q = vec2(position.x + .5, position.y + .5); vWP = uAt + vec3(position.x * uSize.x, 0., (position.y + .5) * uSize.y); vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.); }';

  // clouds: how much, how much sun on them, how much sky
  flat(place, /* glsl */ `
    in vec2 q; uniform sampler2D tCloud; uniform float uFade; ${FADE}
    void main() {
      vec2 p = vec2(.5 + (q.x - .5) * .94 + uTime * .00035, 1. - q.y); vec3 t = texture(tCloud, vec2(p.x, q.y)).rgb; vec3 d = normalize(vWP - cameraPosition);
      float g = exp(-pow(near(gl_FragCoord.xy, uHeart.w), 2.) * 3.4), a = t.r * .80 * smoothstep(.0, .16, q.y) * smoothstep(1., .80, q.y) * smoothstep(.0, .07, q.x) * smoothstep(1., .93, q.x) * uFade;
      vec3 c = vec3(1.00, .70, .50) * t.g * (1. + .45 * g) + vec3(.60, .42, .53) * t.b * .70;
      O = vec4(c * a, a);
    }`, { uAt: { value: new Vector3(PLACE.k, 90, level) }, uSize: { value: new Vector2(226, 66) }, tCloud: { value: cloud } }, 0.53, -9.5);

  const city = LAYERS.map((l, i) => {
    const m = flat(place, /* glsl */ `
      in vec2 q; uniform sampler2D tLine; uniform vec3 uOf, uInk; uniform float uK, uFade; ${FADE}
      void main() {
        float a = dot(texture(tLine, vec2(q.x, 1. - q.y)).rgb, uOf); if (a < .004) discard;
        float r = near(gl_FragCoord.xy, uHeart.w), lit = exp(-r * r * 5.2);                                   // against the light everything grows pale
        a *= uK * (1. - .82 * lit) * smoothstep(.02, .50, q.y) * smoothstep(.0, .05, q.x) * smoothstep(1., .95, q.x) * uFade;   // and mist lies at its feet
        O = vec4(mix(uInk, vec3(.98, .60, .30), lit * .8) * a, a);
      }`, { tLine: { value: line }, uOf: { value: new Vector3(...l.of) }, uInk: { value: rgb(l.ink) }, uK: { value: l.k }, uAt: { value: new Vector3(PLACE.k + l.x[0], l.y, level - 0.1) }, uSize: { value: new Vector2(l.w, l.h) } }, l.focus, -9 + i * 0.1);
    return { l, at: m.material.uniforms.uAt.value };
  });

  // ---- the title: the page's own headline, letter for letter in the same place, standing in the air behind the bread
  const uBurn = { value: -1 }; const parts = Object.fromEntries(head.m.map((m) => [m.name, m]));
  const words = ['t0', 't1', 't2'].map((name) => {
    const m = new Mesh(geometry(parts[name]), mats.make('void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = vec3(0.); gl_Position = projectionMatrix * viewMatrix * w; }', /* glsl */ `
      uniform float uBurn; ${FADE}
      void main() {
        float r = near(gl_FragCoord.xy, uHeart.z) + (vnoise(gl_FragCoord.xy / uHeart.z * 9.) - .5) * .07;
        float a = smoothstep(uBurn, uBurn + .085, r), hot = smoothstep(uBurn + .34, uBurn + .05, r);   // the light eats its way outwards
        vec3 c = mix(vec3(.165, .070, .024), vec3(.76, .19, .030), smoothstep(0., .55, hot)); c = mix(c, vec3(1., .66, .20), smoothstep(.5, 1., hot));
        O = vec4(c * a, a);
      }`, { uHeart, uBurn }, { ...over(0.5), depthTest: true }));
    m.renderOrder = 1; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m); return m;
  });
  group.userData.words = words;

  const X = new Vector3(); const Y = new Vector3(); const Z = new Vector3(); const P = new Vector3();
  return {
    group, words, loose: true,
    /** lines: [{ x, base, em }] in page pixels, measured where the page has them. The camera must stand at the very beginning. */
    set(lines, camera, { width, height, depth }) {
      for (const { l, at } of city) at.x = PLACE.k + l.x[width < height ? 1 : 0];
      camera.matrixWorld.extractBasis(X, Y, Z); const e = camera.projectionMatrix.elements; const unit = (2 * depth) / (e[5] * height);
      lines.forEach(({ x, base, em }, i) => {
        const nx = (x / width) * 2 - 1; const ny = 1 - (base / height) * 2;
        P.copy(camera.position).addScaledVector(X, ((nx + e[8]) * depth) / e[0]).addScaledVector(Y, ((ny + e[9]) * depth) / e[5]).addScaledVector(Z, -depth);
        const k = em * unit; words[i].matrix.makeBasis(X.clone().multiplyScalar(k), Y.clone().multiplyScalar(k), Z).setPosition(P); words[i].matrixWorldNeedsUpdate = true;
      });
    },
    /** heart: the middle of the bread in device pixels; w, h: the size of the picture; warm: how far its light has reached the letters. */
    update(s, heart, w, h, warm = 1) {
      uHeart.value.set(heart.x, heart.y, h, Math.min(h, w * 1.15)); uFade.value = 1 - smooth(0.50, 0.80, s); uBurn.value = -0.44 + 0.37 * warm + 1.34 * smooth(0.04, 0.70, s);
      for (const w of words) w.visible = uBurn.value < 1.1; group.visible = uFade.value > 0;
    },
  };
}
