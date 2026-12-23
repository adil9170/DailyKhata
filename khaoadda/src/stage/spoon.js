// The one with a spoon: it lies across the border of rice and chole, the first bite already on it.
// A single picture from Blender, four on top of each other: colour, coverage, the shadow under it, height. The heights lift it into
// a relief, so it stays a spoon when the camera comes in from the side or somebody turns the plate.
import { CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, SrcColorFactor, Vector2, Vector4, ZeroFactor } from 'three';
import meta from './spoon.json';

const KEEP = { blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }; // alpha belongs to the lens
const CARD = 'uniform sampler2D tCard; vec3 part(vec2 q, float i) { return textureLod(tCard, vec2(q.x, (clamp(q.y, .004, .996) + i) * .25), 0.).rgb; }';

export async function spoon({ tex, mats, small }) {
  const map = await tex.get('r_spoon', { srgb: false, mips: false, half: true });
  const u = { tCard: { value: map }, uSize: { value: new Vector2(...meta.size) }, uLie: { value: new Vector4(...meta.mid, Math.cos(meta.turn), Math.sin(meta.turn)) }, uZ: { value: new Vector2(...meta.z) }, uScale: { value: meta.scale } };
  const vert = (relief) => /* glsl */ `
    in vec2 uv; uniform vec2 uSize, uZ; uniform vec4 uLie; out vec2 vQ; ${CARD}
    void main() {
      vQ = vec2(uv.x, 1. - uv.y); vec2 p = position.xy * uSize; float z = ${relief ? 'mix(uZ.x, uZ.y, part(vQ, 3.).g)' : 'mix(uZ.x, uZ.y, .25)'};
      vec4 w = modelMatrix * vec4(uLie.xy + vec2(p.x * uLie.z - p.y * uLie.w, p.x * uLie.w + p.y * uLie.z), z, 1.); vWP = w.xyz; vN = vec3(0., 0., 1.);
      vec4 v = viewMatrix * w; gl_Position = projectionMatrix * v; v.z += .07; v = projectionMatrix * v; gl_Position.z = v.z / v.w * gl_Position.w;   // it lies on the food: a little nearer than it is
    }`;
  const shade = new Mesh(new PlaneGeometry(1, 1), mats.make(vert(false), `in vec2 vQ; ${CARD} void main() { O = vec4(part(vQ, 2.), 1.); }`, u, { blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, ...KEEP, depthTest: false, depthWrite: false }));
  const it = new Mesh(new PlaneGeometry(1, 1, small ? 90 : 170, small ? 32 : 60), mats.make(vert(true), /* glsl */ `
    in vec2 vQ; uniform float uScale; ${CARD}
    void main() { float a = smoothstep(.04, .96, part(vQ, 1.).g); if (a < .01) discard; vec3 c = part(vQ, 0.); O = vec4(encode(c * c * uScale) * a, a); }`, u, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, ...KEEP }));
  shade.name = 'spoon shadow'; it.name = 'spoon'; shade.renderOrder = 0.3; it.renderOrder = 0.4;
  return [shade, it];
}
