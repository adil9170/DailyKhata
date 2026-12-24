// The lens. The scene is drawn sharp, with the size of each point's blur in its alpha; this pass
// turns that into focus: a soft disc for everything in front of or behind what the shot is about.
import {
  BufferAttribute, BufferGeometry, Camera, GLSL3, LinearFilter, Mesh, NoBlending, RawShaderMaterial, Scene,
  Vector2, Vector3, Vector4, WebGLRenderTarget,
} from 'three';

/** The largest blur, as a share of the picture's height. Camera keys give their aperture in the same unit. */
export const WIDEST = 0.03;

const HEAD = 'precision highp float; precision highp sampler2D; in vec2 q; out vec4 O;';
const VERTEX = 'in vec3 position; out vec2 q; void main() { q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

// Four soft taps: a quarter of the points, colour in linear light (square root, so eight bits are enough).
const SHRINK = /* glsl */ `${HEAD}
  uniform sampler2D tSharp; uniform vec2 uStep;
  void main() {
    vec4 s = vec4(0.); float near = .5, sum = 0.;
    for (int i = 0; i < 4; i++) {
      vec4 t = texture(tSharp, q + uStep * (vec2(i & 1, i >> 1) - .5));
      float w = .2 + abs(t.a - .5);                       // what is sharp must not leak into the blur next to it
      s += vec4(t.rgb * t.rgb, t.a) * w; sum += w; near = min(near, t.a);
    }
    s /= sum;
    O = vec4(sqrt(s.rgb), near < .47 ? near : s.a);
  }`;

// A disc of samples on a sunflower spiral. A sample counts if its own blur reaches this point.
// They lie closer together towards the middle, and count for less there: so a shot with one large blur
// still has enough of them for the small ones. `uTap`: direction, distance, the area each stands for.
// The result's alpha says how much of the point is covered by something blurred in front of it.
const TAPS = 52;
const GATHER = /* glsl */ `${HEAD}
  uniform sampler2D tSmall; uniform vec2 uPixel; uniform float uFull; uniform vec4 uTap[${TAPS}]; uniform int uTaps;
  float size(float a) { return abs(a - .5) * 2. * uFull; }
  void main() {
    vec4 c = texture(tSmall, q); float mine = size(c.a);
    float first = uTap[0].w * .5, n = first, all = first, front = 0.; vec3 sum = c.rgb * c.rgb * n;
    float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853;
    mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
    for (int i = 0; i < ${TAPS}; i++) {
      if (i >= uTaps) break;
      vec4 tap = uTap[i];
      vec4 t = texture(tSmall, q + turn * tap.xy * uPixel);
      float s = size(t.a);
      if (t.a > c.a) s = min(s, mine * 2.);                // things further away never spill over nearer ones
      float m = smoothstep(tap.z - .7, tap.z + .7, s);
      vec3 k = t.rgb * t.rgb;
      float w = tap.w * (1. + 2.2 * m * smoothstep(.62, 1., max(k.r, max(k.g, k.b))));   // glints count for more, so they stay glints; an even sky stays as it is
      sum += mix(sum / n, k, m) * w; n += w; all += tap.w;
      if (t.a < .485 && t.a < c.a) front += m * tap.w;
    }
    O = vec4(sqrt(sum / n), clamp(front / all * 2.4, 0., 1.));
  }`;

const FINISH = /* glsl */ `${HEAD}
  uniform sampler2D tSharp, tSoft; uniform vec2 uSoftPixel, uPoint; uniform float uFull; uniform vec3 uGrad;
  float size(vec2 d) { return abs(texture(tSharp, q + uPoint * d).a - .5) * 2. * uFull; }
  float soft(float s) { return smoothstep(.30, 1.35, s); }
  void main() {
    vec4 c = texture(tSharp, q); vec3 o = c.rgb;
    if (uFull > 0.) {
      // four neighbours wipe out what is left of the spiral
      vec4 s = vec4(0.);
      for (int i = 0; i < 4; i++) { vec4 t = texture(tSoft, q + uSoftPixel * (vec2(i & 1, i >> 1) - .5) * 1.3); s += vec4(t.rgb * t.rgb, t.a) * .25; }
      float mine = abs(c.a - .5) * 2. * uFull;             // in points of the small picture
      // on the outline of something sharp a point belongs half to it, half to the blur behind: it keeps its smooth edge
      vec4 n = vec4(size(vec2(1, 0)), size(vec2(-1, 0)), size(vec2(0, 1)), size(vec2(0, -1)));
      float lo = min(mine, min(min(n.x, n.y), min(n.z, n.w))), hi = max(mine, max(max(n.x, n.y), max(n.z, n.w)));
      float far = (mine - lo) / max(hi - lo, 1e-3); far *= far;
      float k = max(mix(soft(mine), mix(soft(lo), soft(hi), far * far), smoothstep(.4, 1.2, hi - lo)), s.a);
      o = mix(o, sqrt(s.rgb) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., k);
    }
    // a graduated filter, as one slides in front of a lens so that words can stand in the picture: from the left, from above, from below
    // (the one from above holds back sky and concrete, never a lamp or a lit sign)
    float top = max(o.r, max(o.g, o.b)); float lamp = smoothstep(.72, .96, top) * smoothstep(.34, .60, top - min(o.r, min(o.g, o.b)));
    float g = 1. - (1. - uGrad.x * smoothstep(.66, .10, q.x)) * (1. - uGrad.y * (1. - .9 * lamp) * smoothstep(.50, .80, q.y)) * (1. - uGrad.z * smoothstep(.56, .10, q.y));
    if (g > 0.) o = mix(o, o * o * vec3(.52, .44, .50) + o * vec3(.10, .08, .10), g);
    O = vec4(o, 1.);
  }`;

export class Lens {
  constructor(renderer, small) {
    this.renderer = renderer;
    this.budget = small ? 2.6e5 : 5.2e5; // points in the soft picture
    this.on = true;
    const target = (samples, depthBuffer) => new WebGLRenderTarget(4, 4, { samples, depthBuffer, stencilBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
    this.sharp = target(4, true);
    this.trial = target(4, true); // sixteen points of the same kind: here things are drawn for the first time, and nobody sees it
    this.small = target(0, false);
    this.soft = target(0, false);
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const pass = (fragmentShader, uniforms) => {
      const scene = new Scene();
      const material = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending });
      const mesh = new Mesh(g, material); mesh.frustumCulled = false; scene.add(mesh);
      return { scene, u: uniforms };
    };
    const v = (value) => ({ value });
    this.shrink = pass(SHRINK, { tSharp: v(this.sharp.texture), uStep: v(new Vector2()) });
    this.gather = pass(GATHER, { tSmall: v(this.small.texture), uPixel: v(new Vector2()), uFull: v(0), uTap: v(Array.from({ length: TAPS }, () => new Vector4())), uTaps: v(0) });
    this.finish = pass(FINISH, { tSharp: v(this.sharp.texture), tSoft: v(this.soft.texture), uSoftPixel: v(new Vector2()), uPoint: v(new Vector2()), uFull: v(0), uGrad: v(new Vector3()) });
    this.eye = new Camera();
  }

  /** Size of the drawing buffer in device pixels. */
  resize(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    this.sharp.setSize(w, h);
    const k = Math.min(0.5, Math.sqrt(this.budget / (w * h)));
    const a = Math.max(2, Math.round(w * k)); const b = Math.max(2, Math.round(h * k));
    this.small.setSize(a, b); this.soft.setSize(a, b);
    this.shrink.u.uStep.value.set(0.5 / a, 0.5 / b);
    this.gather.u.uPixel.value.set(1 / a, 1 / b);
    this.finish.u.uSoftPixel.value.set(1 / a, 1 / b);
    this.finish.u.uPoint.value.set(1 / w, 1 / h);
  }

  /** Lay the samples out for blurs of up to `most` points. */
  spread(most) {
    if (Math.abs(most - this.most) < 0.02) return;
    this.most = most;
    const { uTap, uTaps } = this.gather.u;
    const n = Math.min(TAPS, Math.ceil(5 + most * most * 0.65));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n; const r = most * u ** 0.82; const a = i * 2.39996323;
      uTap.value[i].set(Math.cos(a) * r, Math.sin(a) * r, r, u ** 0.64);
    }
    uTaps.value = n;
  }

  /** reach: the largest blur in this shot, as a share of WIDEST. */
  show(reach) {
    const { renderer, eye } = this;
    const full = WIDEST * this.soft.height;
    const most = Math.min(1, reach) * full;
    const on = this.on && most > 0.35;
    if (on) {
      renderer.setRenderTarget(this.small); renderer.render(this.shrink.scene, eye);
      const u = this.gather.u;
      u.uFull.value = full;
      this.spread(most + 0.7);
      renderer.setRenderTarget(this.soft); renderer.render(this.gather.scene, eye);
    }
    this.finish.u.uFull.value = on ? full : 0;
    renderer.setRenderTarget(null);
    renderer.render(this.finish.scene, eye);
  }
}
