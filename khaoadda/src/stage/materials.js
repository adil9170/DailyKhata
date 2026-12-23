import { Color, CustomBlending, DoubleSide, GLSL3, Matrix3, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Vector2, Vector3, Vector4, ZeroFactor } from 'three';
import { COMMON, VERT } from './glsl.js';

/**
 * For flat ground. Everything else stands on it, so it is painted first and never competes for depth:
 * a sheet lying a hair above a huge plane would flicker through it at some angles.
 */
export const FLOOR = { depthTest: false, depthWrite: false };

/**
 * For everything you can see through: colour arrives already multiplied by its own coverage.
 * The picture's alpha is the lens blur of whatever stands behind, so it is left alone.
 */
export const PREMULTIPLIED = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };

const rgb = (hex) => { const c = new Color(hex); return new Vector3(c.r, c.g, c.b); };
const half = (a, b) => rgb(a).add(rgb(b)).multiplyScalar(0.5);
/** Colour of the bare metal and of its polished lip, where the lip starts, how blurred its reflections are, how strong its turning marks. */
export const BRONZE = { rough: 0.36, low: half('#8a5c40', '#a97953'), high: rgb('#dcae80'), lip: new Vector2(0.085, 0.14), rings: new Vector2(150, 0.24) };
export const STEEL = { rough: 0.2, low: half('#c4bfb8', '#d6d1ca'), high: rgb('#efece6'), lip: new Vector2(0.3, 0.38), rings: new Vector2(90, 0.12) };

/**
 * Every material shares the `world` uniforms (sun, sky, haze, exposure, time), so a
 * change of hour reaches the whole counter in one write.
 */
export function materials(world) {
  const make = (vertex, fragment, uniforms = {}, options = {}) =>
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: `precision highp float;\n${VERT}${vertex}`,
      fragmentShader: `${COMMON}in vec3 vWP;\nin vec3 vN;\nout vec4 O;\nvec4 done(vec3 c) { return vec4(encode(haze(c, vWP)), lens()); }\n${fragment}`,
      uniforms: { ...world, ...uniforms },
      ...options,
    });
  const u = (value) => ({ value });

  // uT blends the two baked times of day. uLift keeps a set in step with the page's clock.
  const baked = (l0, l1, scale, set) => ({ tL0: u(l0), tL1: u(l1), tL0c: u(l0.tint ?? null), tL1c: u(l1.tint ?? null), uLS: u(scale), uT: set.uT, uLift: set.uLift });
  const BAKED = 'uniform sampler2D tL0, tL1, tL0c, tL1c; uniform float uLS, uT; uniform vec3 uLift; vec3 light(vec2 q) { return mix(lit(tL0, tL0c, q), lit(tL1, tL1c, q), uT) * uLS * uLift; }';
  const open = (L, a, b) => `smoothstep(${a}, ${b}, lum(${L}) / lum(uTableL))`; // how much of the sky this spot can see

  const plain = /* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWP = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const LIN = 'vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }';

  return {
    make,

    /** Fried bread: colour + relief maps, baked light, a thin film of oil. */
    bread: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tAlb, tNrm; uniform mat3 uRot;
      ${BAKED}
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb;
        vec3 nt = texture(tNrm, vUv).rgb * 2. - 1.;
        vec3 L = light(vUv);
        vec3 Ng = normalize(vN), N = normalize(uRot * nt);
        L *= clamp(1. + .55 * (dot(N, uSun) - dot(Ng, uSun)), .55, 1.5);
        vec3 V = normalize(cameraPosition - vWP);
        L += uTableL * vec3(.215, .185, .135) * exp2(-L / uTableL * 6.);   // light bounces from crust to crust into every joint
        float fine = crust(tAlb, vUv); alb *= 1. + fine * vec3(.20, .34, .42);
        float nv = max(dot(N, V), 0.), brown = 1. - smoothstep(.10, .62, alb.g), rough = mix(.44, .29, brown);
        float F = fresnel(nv, .040, rough);
        O = done(alb * L * (1. - F) + F * env(reflect(-V, N), rough) * ${open('L', '.10', '.80')} * .82);
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), uRot: u(o.rot ?? new Matrix3()), ...baked(o.l0, o.l1, o.ls, o.set) }),

    /** Plate, bowls and glasses. The bake holds what they mirror from one camera; moving adds the difference. */
    metal: (o) => make(plain, /* glsl */ `
      in vec2 vUv;
      uniform float uRough; uniform vec3 uEye, uLow, uHigh, uOrigin; uniform vec2 uLip, uRings;
      uniform sampler2D tL0, tL1, tNp; uniform float uLS, uT, uNp; uniform vec3 uLift;
      void main() {
        vec3 B = texture(tL0, vUv).rgb;
        if (uNp > 0.) B = mix(B, texture(tNp, vUv).rgb, uNp);
        B = mix(B, texture(tL1, vUv).rgb, uT) * uLS * uLift;
        vec3 N = normalize(vN), V = normalize(cameraPosition - vWP), V0 = normalize(uEye - vWP);
        vec3 q = vWP - uOrigin;
        vec3 tint = mix(uLow, uHigh, smoothstep(uLip.x, uLip.y, q.z));
        float occ = smoothstep(.02, .55, lum(B) / max(lum(tint * uTableL), 1e-3));
        // moving light changes brightness, never the hue of the metal
        vec3 m = tint * (env(reflect(-V, N), uRough) - env(reflect(-V0, N), uRough)) * occ * .8; float l = lum(m); vec3 up = max(m, 0.);
        vec3 c = B + (l < 0. ? B * max(l / max(lum(B), 1e-4), -.65) : up * l / max(lum(up), 1e-5));
        // fine rings left by the lathe; they melt away before they get too small to draw
        float r = (length(q.xy) + q.z * .6) * uRings.x;
        c *= 1. + (vnoise(vec2(r, 3.)) + .5 * vnoise(vec2(r * 2.7, 9.)) - .75) * uRings.y * smoothstep(1.3, .35, fwidth(r));
        O = done(c);
      }`, {
      ...baked(o.l0, o.l1, o.ls, o.set), uEye: o.eye ?? o.set.uEye, uOrigin: u(o.origin),
      uRough: u(o.rough), uLow: u(o.low), uHigh: u(o.high), uLip: u(o.lip), uRings: u(o.rings), tNp: u(o.np ?? null), uNp: o.uNp ?? u(0),
    }, { side: DoubleSide }),

    /** Chole gravy: wet, spiced, glossy where the oil has risen. */
    gravy: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tAlb, tNrm; ${BAKED}
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb * vec3(1.05, 1.16, .74), m = texture(tNrm, vUv).rgb;   // turmeric before tomato
        vec2 xy = m.xy * 2. - 1.;
        vec3 N = normalize(vec3(xy, sqrt(max(1. - dot(xy, xy), .04))));
        vec3 L = light(vUv), V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
        float F = fresnel(nv, .046, m.b);
        vec3 R = reflect(-V, N);
        O = done(alb * L * (1. - F) + F * mix(alb * L, env(R, clamp(m.b, .10, .4)) * ${open('L', '.08', '.62')} * 1.45, smoothstep(.0, .42, R.z)));
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), ...baked(o.l0, o.l1, o.ls, o.set) }),

    /** Chickpeas: seven sculpted ones in an atlas, each with its own tone, and light per vertex. */
    chick: (o) => make(/* glsl */ `
      in vec2 uv; in vec4 rot, tone; in vec3 l0, l1;
      uniform float uLS, uT; uniform vec3 uLift;
      out vec2 vUv; out vec4 vQ, vTone; out vec3 vL;
      ${LIN}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = normal; vUv = uv; vQ = rot; vTone = tone;
        vL = mix(lin(l0), lin(l1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec2 vUv; in vec4 vQ, vTone; in vec3 vL;
      uniform sampler2D tAlb, tNrm;
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb * vTone.rgb * 1.1, n = texture(tNrm, vUv).rgb * 2. - 1.;
        alb = min(mix(alb, alb * vec3(1.214, .440, .034), vTone.a) * vec3(1.02, 1.10, .80), 1.);   // the part that sat in the gravy is deeper in colour
        vec4 q = normalize(vQ);
        vec3 N = normalize(n + 2. * cross(q.xyz, cross(q.xyz, n) + q.w * n));
        vec3 V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
        vec3 L = vL * clamp(1. + .35 * (dot(N, uSun) - dot(normalize(vN), uSun)), .6, 1.4);
        float F = fresnel(nv, .046, .16);
        vec3 R = reflect(-V, N);
        O = done(alb * L * (1. - F) + F * mix(alb * L * .9, env(R, .17) * ${open('vL', '.12', '.70')} * 1.2, smoothstep(.02, .55, R.z)));   // low down it mirrors the peas around it
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift }),

    /** Rice bed: colour and light per vertex. */
    vertex: (o) => make(/* glsl */ `
      in vec3 color, l0, l1;
      uniform float uLS, uT; uniform vec3 uLift;
      out vec3 vC, vL;
      ${LIN}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = normal; vC = lin(color);
        vL = mix(lin(l0), lin(l1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL; void main() { O = done(vC * vL); }`, { uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift }, { side: DoubleSide }),

    /** Onion rings and lemon, from one sheet: onion in three quarters of it, lemon in the last. */
    garnish: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tAlb; uniform float uNp; ${BAKED}
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb, L = light(vUv);
        if (uNp > 0.) L = mix(L, max(L, uTableL * .5), uNp);   // before the puri land there is nothing above the onion
        float lemon = step(.5, vUv.x) * step(.5, vUv.y), h = lum(alb);
        float seen = ${open('L', '.1', '.7')};
        L = max(L, uTableL * mix(.24, .40, lemon));            // both are full of juice: light gets through to their darkest corner
        // juice sacs: relief from the colour map
        vec2 g = vec2(dFdx(h), dFdy(h));
        vec3 N = normalize(normalize(vN) + (dFdx(vWP) * g.x + dFdy(vWP) * g.y) * mix(12., 60., lemon));
        vec3 V = normalize(cameraPosition - vWP); if (dot(N, V) < 0.) N = -N;
        float rough = mix(.24, .16, lemon), F = fresnel(max(dot(N, V), 0.), mix(.040, .046, lemon), rough);
        O = done(alb * L * (1. - F) + F * env(reflect(-V, N), rough) * seen * mix(1., 1.2, lemon));
      }`, { tAlb: u(o.alb), uNp: o.set.uNp ?? u(0), ...baked(o.l0, o.l1, o.ls, o.set) }, { side: DoubleSide }),

    /** Coriander. Each spray can fall in on its own. */
    leaf: (o) => make(/* glsl */ `
      in vec3 color, l0, l1, piv; in float pid; in vec2 uv;
      uniform float uLS, uT, uFall; uniform vec3 uLift; uniform float uTime;
      out vec3 vC, vL; out vec2 vUv;
      ${LIN}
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
        vWP = w.xyz; vN = normal; vC = lin(color); vUv = uv;
        vL = mix(lin(l0), lin(l1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL; in vec2 vUv;
      void main() {
        vec3 V = normalize(cameraPosition - vWP), N = normalize(vN); float side = sign(dot(N, V)); N *= side;
        // veins fan out from the stalk
        float x = vUv.x * 9., v = abs(fract(x) - .5) / 9. * vUv.y, w = .008 + fwidth(vUv.x) * vUv.y;
        float vein = (1. - smoothstep(0., w, .0555 * vUv.y - v)) * step(.02, vUv.y) * min(.009 / w, 1.);
        vec3 alb = vC * (1. + .55 * vein) * (.94 + .12 * vnoise(vUv * vec2(40., 12.)));
        // a leaf is thin: sun on its far side comes through, yellower
        float through = max(-side * dot(normalize(vN), uSun), 0.) * uSunC.r * .3183 * smoothstep(.15, .6, lum(vL) / lum(uTableL));
        float F = fresnel(max(dot(N, V), 0.), .045, .3);
        O = done(alb * vL * 1.12 * (1. - F) + vC * vec3(1.25, 1.05, .35) * through * .55 + F * env(reflect(-V, N), .3) * ${open('vL', '.1', '.6')});
      }`, { uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift, uFall: o.set.uFall }, { side: DoubleSide }),

    /** Rice: one grain, instanced. */
    rice: (o) => make(/* glsl */ `
      in vec3 ipos, icol, il0, il1; in vec4 iquat, ig0, ig1; in float iscale;
      uniform float uLS, uT, uHalf; uniform vec2 uSpan; uniform vec3 uLift;
      out vec3 vC, vL; out vec4 vG; out float vE;
      ${LIN}
      vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() {
        vec4 q = normalize(iquat);
        vec4 w = modelMatrix * vec4(turn(q, position) * (uSpan.x + uSpan.y * iscale) + ipos, 1.);
        vWP = w.xyz; vN = turn(q, normal); vC = lin(icol);
        // the bake keeps, per grain, a colour and how the light changes across its surface
        vG = mix(ig0, ig1, uT) * 2.; vE = position.x / uHalf;
        vL = mix(lin(il0), lin(il1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL; in vec4 vG; in float vE;
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vWP);
        // light also travels inside a cooked grain: that softens its dark side
        vec3 L = vL * mix(1., max(1. + dot(vG.xyz, N) + vG.w * vE, .0), .78);
        float F = fresnel(max(dot(N, V), 0.), .040, .34);
        O = done(vC * L * 1.06 * (1. - F) + F * env(reflect(-V, N), .34) * ${open('L', '.2', '.85')} * .9);
      }`, { uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift, uSpan: u(new Vector2(...o.span)), uHalf: u(o.half) }),

    /** The dish's name in plaster. */
    name: (o) => make(plain, /* glsl */ `
      in vec2 vUv; ${BAKED}
      void main() {
        float g = vnoise(vWP.xz * 46.) * .6 + vnoise(vWP.xz * 130.) * .4;
        O = done(vec3(.947, .888, .799) * light(vUv) * (.985 + .03 * g));
      }`, baked(o.l0, o.l1, o.ls, o.set)),

    /**
     * The low wall behind the dishes. Its light comes from a table (profile x hour) measured in Blender,
     * the sun is added by angle, and each dish contributes the shadow its name and plates leave there.
     */
    ledge: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tTable, tPlaster, tA, tB, tAc, tBc; uniform float uRow; uniform vec4 uA, uB;   // x0, 1/width, blend of its two hours, on
      vec3 shade(sampler2D t, sampler2D c, vec4 s, float k) {
        float q = (vWP.x - s.x) * s.y; if (s.w < .5 || q <= 0. || q >= 1.) return vec3(1.);
        float v = clamp(vUv.y, .01, .99) * .5;
        return mix(vec3(1.), mix(lit(t, c, vec2(q, v)), lit(t, c, vec2(q, v + .5)), s.z) * k, smoothstep(0., .03, q) * smoothstep(1., .97, q));
      }
      void main() {
        vec3 N = normalize(vN);
        vec3 sun = uSunC * .3183 * max(dot(N, uSun), 0.);
        vec3 L = uTableL * texture(tTable, vec2(vUv.y, uRow)).rgb + sun;
        L *= shade(tA, tAc, uA, 1.3) * shade(tB, tBc, uB, 1.3);
        vec2 p = vec2(vWP.x, vWP.y + vWP.z) + abs(N.x) * vec2(0., vWP.x);
        vec3 t = texture(tPlaster, p * .23).rgb, t2 = texture(tPlaster, p.yx * .057 + .37).rgb;
        vec3 alb = STONE * (1. + (t.r - .5) * .05 + (t2.r - .5) * .05);
        O = done(alb * L * (1. + ((t.b - .5) + (t2.b - .5) * .6) * .10));
      }`, { tTable: u(o.table), tPlaster: u(o.plaster), tA: u(o.white), tB: u(o.white), tAc: u(o.white), tBc: u(o.white), uA: u(new Vector4()), uB: u(new Vector4()), uRow: u(0) }),

    /** The counter. Two slots of baked shadow, one for each dish that can be in view; the low wall's own shadow is worked out here. */
    counter: (o) => make(/* glsl */ `
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vWP = w.xyz; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      uniform sampler2D tPlaster, tA, tB, tAc, tBc;
      uniform vec4 uAr, uBr;    // corner of the set's map, 1/width, 1/height
      uniform vec4 uAs, uBs;    // two rows of the sheet, how far between them, number of rows (0: no map)
      uniform vec4 uAn;         // brightness of the two sheets in z and w
      uniform vec2 uBn;         // second sheet: row without the puri, and how much of it
      uniform vec4 uWall;       // the wall: middle line, half width, where its round end begins, height
      vec3 row(sampler2D t, sampler2D c, vec2 q, float r, float n) { return lit(t, c, vec2(q.x, (r + clamp(q.y, .004, .996)) / n)); }
      vec3 shade(sampler2D t, sampler2D c, vec4 a, vec4 s, float k, vec2 np) {
        if (s.w < .5) return vec3(1.);
        vec2 q = (vWP.xy - a.xy) * a.zw; if (min(q.x, q.y) <= 0. || max(q.x, q.y) >= 1.) return vec3(1.);
        vec3 r = mix(row(t, c, q, s.x, s.w), row(t, c, q, s.y, s.w), s.z);
        if (np.y > 0.) r = mix(r, row(t, c, q, np.x, s.w), np.y);
        vec2 e = smoothstep(vec2(0.), vec2(.05), q) * smoothstep(vec2(1.), vec2(.95, .9999), q);
        return mix(vec3(1.), r * k, e.x * e.y);
      }
      float wall(vec2 p) { p -= vec2(uWall.z, uWall.x); return length(vec2(max(p.x, 0.), p.y)) - uWall.y; }
      void main() {
        vec3 L = uTableL, sun = uSunC * .3183 * uSun.z; float clear = 1.;
        if (uWall.w > 0. && vWP.y > -1.6 && vWP.y < 4.4) {
          // measured in Blender and fitted to within one percent: what the wall takes from the sky, what its lit face gives back
          float k = uWall.w * .93, d = max(wall(vWP.xy), 0.), w = uWall.w * .065 / uSun.z;
          vec2 far = uSun.xy / uSun.z * k;
          clear = smoothstep(-w, w, min(wall(vWP.xy + far), min(wall(vWP.xy + far * .66), wall(vWP.xy + far * .33))));
          float F = .5 * (1. - d / sqrt(d * d + uWall.w * uWall.w));
          L = (L - sun) * (1. - F) + uTableL * .62 * F + sun * clear;
        }
        vec3 r = shade(tA, tAc, uAr, uAs, uAn.z, vec2(0.)) * shade(tB, tBc, uBr, uBs, uAn.w, uBn);
        L *= mix(vec3(1.045, 1., .945), vec3(1.), smoothstep(.35, .95, lum(r)));   // shade on warm plaster stays warm
        vec3 p = texture(tPlaster, vWP.xy * .23).rgb, p2 = texture(tPlaster, vWP.yx * .057 + .37).rgb;
        vec2 g = (p.gb - .5) * .8 + (p2.gb - .5) * .5;
        float relief = 1. - dot(g, uSun.xy) / max(uSun.z, .18) * .10 * clear * smoothstep(.2, .9, lum(r));
        vec3 c = STONE * (1. + (p.r - .5) * .05 + (p2.r - .5) * .05) * L * r * relief;
        vec3 V = normalize(cameraPosition - vWP);
        float F = .035 * pow(1. - max(V.z, 0.), 4.);
        c += F * skyAmb(reflect(-V, vec3(0, 0, 1)), .5) * lum(r);
        O = done(c);
      }`, {
      tPlaster: u(o.plaster), tA: u(o.white), tB: u(o.white), tAc: u(o.white), tBc: u(o.white),
      uAr: u(new Vector4(0, 0, 1, 1)), uBr: u(new Vector4(0, 0, 1, 1)), uAs: u(new Vector4()), uBs: u(new Vector4()), uAn: u(new Vector4(0, 0, 1, 1)), uBn: u(new Vector2()), uWall: u(new Vector4()),
    }, FLOOR),
  };
}
