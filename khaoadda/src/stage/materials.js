import { CustomBlending, DoubleSide, GLSL3, Matrix3, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { COMMON, VERT } from './glsl.js';

/**
 * For flat ground. Everything else stands on it, so it is painted first and never competes for depth:
 * a sheet lying a hair above a huge plane would flicker through it at some angles.
 */
export const FLOOR = { depthTest: false, depthWrite: false };

/** For everything you can see through: colour arrives already multiplied by its own coverage. */
export const PREMULTIPLIED = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };

/**
 * Every material shares the `world` uniforms (sun, sky, haze, exposure, time), so a
 * change of hour reaches the whole counter in one write.
 */
export function materials(world) {
  const make = (vertex, fragment, uniforms = {}, options = {}) =>
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: `precision highp float;\n${VERT}${vertex}`,
      fragmentShader: `${COMMON}in vec3 vWP;\nin vec3 vN;\nout vec4 O;\n${fragment}`,
      uniforms: { ...world, ...uniforms },
      ...options,
    });
  const u = (value) => ({ value });

  // uT blends the two baked times of day. uLift keeps a set in step with the page's clock.
  const baked = (l0, l1, scale, set) => ({ tL0: u(l0), tL1: u(l1), uLS: u(scale), uT: set.uT, uLift: set.uLift });

  const plain = /* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWP = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;

  return {
    make,

    /** Fried bread: colour + relief maps, baked light, a thin film of oil. */
    bread: (o) => make(/* glsl */ `
      in vec2 uv; out vec2 vUv; out vec3 vP;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv; vP = position;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec2 vUv; in vec3 vP;
      uniform sampler2D tAlb, tNrm, tL0, tL1;
      uniform mat3 uRot; uniform float uLS, uT, uMacro; uniform vec3 uLift;
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb;
        vec3 nt = texture(tNrm, vUv).rgb * 2. - 1.;
        vec3 L = mix(texture(tL0, vUv).rgb, texture(tL1, vUv).rgb, uT) * uLS * uLift;
        vec3 Ng = normalize(vN);
        vec3 N = normalize(uRot * nt);
        // close up, the maps run out of detail: carry on with procedural crumb and blisters
        if (uMacro > .01) {
          vec3 q = vP * 58.; vec2 e = vec2(.35, 0.);
          vec2 a = q.xy + q.z * vec2(.7, .4);
          float h = vnoise(a) + .5 * vnoise(a * 2.3 + 9.);
          float hx = vnoise(a + e.xy) + .5 * vnoise((a + e.xy) * 2.3 + 9.);
          float hy = vnoise(a + e.yx) + .5 * vnoise((a + e.yx) * 2.3 + 9.);
          vec3 g = vec3(h - hx, h - hy, 0.);
          N = normalize(N + (g - N * dot(g, N)) * .55 * uMacro);
          alb *= 1. + (h - .75) * .16 * uMacro;
        }
        L *= clamp(1. + .55 * (dot(N, uSun) - dot(Ng, uSun)), .55, 1.5);
        vec3 V = normalize(cameraPosition - vWP);
        float nv = max(dot(N, V), 0.);
        float open = smoothstep(.10, .80, lum(L) / lum(uTableL));
        float brown = 1. - smoothstep(.10, .62, alb.g);
        float rough = mix(.44, .29, brown);
        float F = fresnel(nv, .040, rough);
        vec3 c = alb * L * (1. - F) + F * env(reflect(-V, N), rough) * open * 1.15;
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, {
      tAlb: u(o.alb), tNrm: u(o.nrm), uRot: u(o.rot ?? new Matrix3()), uMacro: u(0), ...baked(o.l0, o.l1, o.ls, o.set),
    }),

    /** Plate and bowl. The bake holds what they mirror from the main camera; moving adds the difference. */
    metal: (o) => make(plain, /* glsl */ `
      in vec2 vUv;
      uniform sampler2D tL0, tL1; uniform float uLS, uT, uRough; uniform vec3 uLift, uEye, uLow, uHigh, uOrigin;
      uniform sampler2D tNp; uniform float uNp;
      void main() {
        vec3 B = texture(tL0, vUv).rgb;
        if (uNp > 0.) B = mix(B, texture(tNp, vUv).rgb, uNp);
        B = mix(B, texture(tL1, vUv).rgb, uT) * uLS * uLift;
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWP), V0 = normalize(uEye - vWP);
        vec3 tint = mix(uLow, uHigh, smoothstep(.085, .140, vWP.z - uOrigin.z));
        float occ = smoothstep(.02, .55, lum(B) / max(lum(tint * uTableL), 1e-3));
        vec3 d = env(reflect(-V, N), uRough) - env(reflect(-V0, N), uRough);
        // moving light changes brightness, never the hue of the metal
        vec3 m = tint * d * occ * .8; float l = lum(m); vec3 up = max(m, 0.);
        vec3 c = B + (l < 0. ? B * max(l / max(lum(B), 1e-4), -.65) : up * l / max(lum(up), 1e-5));
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, {
      ...baked(o.l0, o.l1, o.ls, o.set), uEye: o.set.uEye, uOrigin: o.set.uOrigin,
      uRough: u(o.rough), uLow: u(o.low), uHigh: u(o.high), tNp: u(o.np ?? null), uNp: o.uNp ?? u(0),
    }, { side: DoubleSide }),

    /** Chole gravy: wet, spiced, glossy where the oil has risen. */
    gravy: (o) => make(plain, /* glsl */ `
      in vec2 vUv;
      uniform sampler2D tAlb, tNrm, tL0, tL1; uniform float uLS, uT; uniform vec3 uLift;
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb, m = texture(tNrm, vUv).rgb;
        vec2 xy = m.xy * 2. - 1.;
        vec3 N = normalize(vec3(xy, sqrt(max(1. - dot(xy, xy), .04))));
        vec3 L = mix(texture(tL0, vUv).rgb, texture(tL1, vUv).rgb, uT) * uLS * uLift;
        vec3 V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
        float open = smoothstep(.08, .62, lum(L) / lum(uTableL));
        float F = fresnel(nv, .046, m.b);
        vec3 c = alb * L * (1. - F) + F * env(reflect(-V, N), clamp(m.b, .10, .4)) * open * 1.5;
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), ...baked(o.l0, o.l1, o.ls, o.set) }),

    /** Chickpeas: one merged mesh, seven sculpted variants in an atlas, light per vertex. */
    chick: (o) => make(/* glsl */ `
      in vec2 uv; in vec4 rot; in vec3 l0, l1;
      uniform float uLS, uT; uniform vec3 uLift;
      out vec2 vUv; out vec4 vQ; out vec3 vL;
      vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = normal; vUv = uv; vQ = rot;
        vL = mix(lin(l0), lin(l1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec2 vUv; in vec4 vQ; in vec3 vL;
      uniform sampler2D tAlb, tNrm;
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb, n = texture(tNrm, vUv).rgb * 2. - 1.;
        vec4 q = normalize(vQ);
        vec3 N = normalize(n + 2. * cross(q.xyz, cross(q.xyz, n) + q.w * n));
        vec3 V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
        float open = smoothstep(.12, .70, lum(vL) / lum(uTableL));
        vec3 L = vL * clamp(1. + .35 * (dot(N, uSun) - dot(normalize(vN), uSun)), .6, 1.4);
        float F = fresnel(nv, .046, .16);
        vec3 c = alb * L * (1. - F) + F * env(reflect(-V, N), .17) * open * 1.25;
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift }),

    /** Onion, rice bed: colour and light per vertex. */
    vertex: (o) => make(/* glsl */ `
      in vec3 color, l0, l1;
      uniform float uLS, uT; uniform vec3 uLift;
      out vec3 vC, vL;
      vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = normal; vC = lin(color);
        vL = mix(lin(l0), lin(l1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL; uniform float uRough, uSpec;
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vWP); float nv = abs(dot(N, V));
        float open = smoothstep(.12, .70, lum(vL) / lum(uTableL));
        float F = fresnel(nv, .044, uRough) * uSpec;
        vec3 c = vC * vL * (1. - F) + F * env(reflect(-V, N), uRough) * open;
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, { uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift, uRough: u(o.rough ?? .2), uSpec: u(o.spec ?? 1) }, { side: DoubleSide }),

    /** Coriander. Each leaf can fall in on its own. */
    leaf: (o) => make(/* glsl */ `
      in vec3 color, l0, l1, piv; in float pid;
      uniform float uLS, uT, uFall, uTime; uniform vec3 uLift;
      out vec3 vC, vL;
      vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
      void main() {
        // uFall 0: all leaves high above the plate, 1: all settled
        float t = clamp(uFall * 1.9 - fract(pid * .618) * .9, 0., 1.);
        float r = 1. - t; r *= r;
        float a = r * (5. + 3. * sin(pid * 2.1)) , b = r * 1.3 * sin(t * 13. + pid * 2.);
        vec3 p = position - piv;
        p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
        p.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.yz;
        vec3 q = p + piv + vec3(sin(t * 9. + pid) * .55, cos(t * 7. + pid * 1.7) * .45, 3.4) * r;
        vec4 w = modelMatrix * vec4(q, 1.);
        vWP = w.xyz; vN = normal; vC = lin(color);
        vL = mix(lin(l0), lin(l1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL;
      void main() {
        vec3 V = normalize(cameraPosition - vWP);
        vec3 N = normalize(cross(dFdx(vWP), dFdy(vWP))); if (dot(N, V) < 0.) N = -N;
        N = normalize(mix(N, normalize(vN) * sign(dot(vN, V)), .5));
        float F = fresnel(max(dot(N, V), 0.), .045, .3);
        vec3 c = vC * vL * 1.08 * (1. - F) + F * env(reflect(-V, N), .3) * smoothstep(.1, .6, lum(vL) / lum(uTableL));
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, { uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift, uFall: o.set.uFall }, { side: DoubleSide }),

    lemon: (o) => make(plain, /* glsl */ `
      in vec2 vUv;
      uniform sampler2D tAlb, tL0, tL1; uniform float uLS, uT; uniform vec3 uLift;
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb;
        vec3 L = mix(texture(tL0, vUv).rgb, texture(tL1, vUv).rgb, uT) * uLS * uLift;
        // juice sacs: relief from the colour map
        float h = lum(alb); vec2 g = vec2(dFdx(h), dFdy(h));
        vec3 N = normalize(normalize(vN) + (dFdx(vWP) * g.x + dFdy(vWP) * g.y) * 60.);
        vec3 V = normalize(cameraPosition - vWP); if (dot(N, V) < 0.) N = -N;
        float F = fresnel(max(dot(N, V), 0.), .046, .16);
        vec3 c = alb * L * (1. - F) + F * env(reflect(-V, N), .17) * smoothstep(.1, .7, lum(L) / lum(uTableL)) * 1.2;
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, { tAlb: u(o.alb), ...baked(o.l0, o.l1, o.ls, o.set) }, { side: DoubleSide }),

    /** Rice: one grain, instanced. */
    rice: (o) => make(/* glsl */ `
      in vec3 ipos, icol, il0, il1; in vec4 iquat, ig0, ig1; in float iscale;
      uniform float uLS, uT; uniform vec3 uLift;
      out vec3 vC, vL; out vec4 vG; out float vE;
      vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
      vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() {
        vec4 q = normalize(iquat);
        vec4 w = modelMatrix * vec4(turn(q, position) * (.8 + .4 * iscale) + ipos, 1.);
        vWP = w.xyz; vN = turn(q, normal); vC = lin(icol);
        // the bake keeps, per grain, a colour and how the light changes across its surface
        vG = mix(ig0, ig1, uT) * 4.; vE = position.x / .041; // half a grain
        vL = mix(lin(il0), lin(il1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL; in vec4 vG; in float vE;
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vWP);
        // .24 and 1.26 put back the light that travels inside a cooked grain (measured against the Cycles render)
        vec3 L = vL * (.24 + 1.26 * max(1. + dot(vG.xyz, N) + vG.w * vE, .0));
        float open = smoothstep(.2, .85, lum(L) / lum(uTableL));
        float F = fresnel(max(dot(N, V), 0.), .040, .34);
        vec3 c = vC * L * (1. - F) + F * env(reflect(-V, N), .34) * open * .9;
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, { uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift }),

    /** Plaster lettering. */
    letters: (o) => make(plain, /* glsl */ `
      in vec2 vUv;
      uniform sampler2D tL0, tL1; uniform float uLS, uT; uniform vec3 uLift, uCol;
      void main() {
        if (vWP.z < 0.) discard;   // some letters are set into the counter
        vec3 L = mix(texture(tL0, vUv).rgb, texture(tL1, vUv).rgb, uT) * uLS * uLift;
        float g = vnoise(vWP.xz * 46.) * .6 + vnoise(vWP.xz * 130.) * .4;
        O = vec4(encode(haze(uCol * L * (.975 + .05 * g), vWP)), 1.);
      }`, { ...baked(o.l0, o.l1, o.ls, o.set), uCol: u(new Vector3(1.03, .935, .805)) }),

    /** Slim posts that carry the lettering. */
    post: () => make(/* glsl */ `
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      void main() {
        vec3 N = normalize(vN);
        vec3 L = (skyAmb(N) + uTableL * COUNTER * (.5 - .5 * N.z) * .6) + uSunC * .3183 * max(dot(N, uSun), 0.) * .5;
        O = vec4(encode(haze(vec3(.930, .840, .716) * L, vWP)), 1.);
      }`),

    /** The counter. Two slots of baked shadow, one for each dish that can be in view. */
    counter: (o) => make(/* glsl */ `
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      uniform sampler2D tPlaster, tA0, tA1, tB0, tB1, tAn;
      uniform vec4 uA, uB;      // x, y of the set, scale of its map (B), blend of its two hours
      uniform vec2 uA2;         // separate scales for the two hours of slot A
      uniform float uAn, uAs, uGrain;
      vec3 shade(sampler2D a, sampler2D b, vec4 s, float size, vec2 k) {
        vec2 q = (vWP.xy - s.xy) / size + .5;
        vec2 e = smoothstep(vec2(.5), vec2(.44), abs(q - .5));
        vec3 r = mix(texture(a, q).rgb * k.x, texture(b, q).rgb * k.y, s.w);
        return mix(vec3(1.), r, e.x * e.y);
      }
      void main() {
        vec3 p = texture(tPlaster, vWP.xy * .19).rgb, p2 = texture(tPlaster, vWP.yx * .043 + .37).rgb;
        vec3 r = shade(tA0, tA1, uA, uAs, uA2);
        if (uAn > 0.) {
          vec2 q = (vWP.xy - uA.xy) / 10. + .5; vec2 e = smoothstep(vec2(.5), vec2(.44), abs(q - .5));
          r = mix(r, mix(vec3(1.), texture(tAn, q).rgb * uA2.x, e.x * e.y), uAn);
        }
        r *= shade(tB0, tB1, uB, 10., uB.zz);
        float up = max(uSun.z, .18);
        vec2 g = (p.gb - .5) * .9 + (p2.gb - .5) * .7;
        float relief = 1. - dot(g, uSun.xy) / up * .16 * uGrain * smoothstep(.2, .9, lum(r));
        vec3 alb = COUNTER * (1. + ((p.r - .5) * .055 + (p2.r - .5) * .075) * uGrain);
        vec3 c = alb * uTableL * r * relief;
        vec3 V = normalize(cameraPosition - vWP);
        float F = .035 * pow(1. - max(V.z, 0.), 4.);
        c += F * skyAmb(reflect(-V, vec3(0, 0, 1))) * lum(r);
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, {
      tPlaster: u(o.plaster), tA0: u(o.white), tA1: u(o.white), tB0: u(o.white), tB1: u(o.white), tAn: u(o.white),
      uA: u(new Vector4(0, 0, 1, 0)), uB: u(new Vector4(0, 0, 1, 0)), uA2: u(new Vector2(1, 1)), uAs: u(10), uAn: u(0), uGrain: u(1),
    }, FLOOR),
  };
}
