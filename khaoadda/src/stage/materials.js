import { Color, CustomBlending, DoubleSide, GLSL3, Matrix3, Matrix4, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Vector2, Vector3, Vector4, ZeroFactor } from 'three';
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
export function materials(world, small) {
  const TAPS = small ? 8 : 14;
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
  const BAKED = 'uniform sampler2D tL0, tL1, tL0c, tL1c; uniform float uLS, uT; uniform vec3 uLift; vec3 light(vec2 q, float blur) { return mix(lit(tL0, tL0c, q, blur), lit(tL1, tL1c, q, blur), uT) * uLS * uLift; } vec3 light(vec2 q) { return light(q, 0.); }';
  // The bake already knows the shadow of every spray of coriander. Until a spray has come down, open light stands in for it.
  const LANDING = /* glsl */ `
    uniform vec4 uSpot[9]; uniform float uBare;
    vec3 landing(vec3 L, vec3 N) {
      if (uBare == 0.) return L;
      float k = 0.; vec3 sun = uSunC * .3183;
      for (int i = 0; i < 9; i++) k = max(k, uSpot[i].w * (1. - smoothstep(.55, 1., distance(vWP.xy, uSpot[i].xy) / uSpot[i].z)));
      return mix(L, max(L, sun * max(dot(N, uSun), 0.) + (uTableL - sun * uSun.z) * (.55 + .45 * N.z) * .86), k);
    }`;
  const landing = (set) => (set.uSpot ? { uSpot: set.uSpot, uBare: set.uBare } : {});
  const open = (L, a, b) => `smoothstep(${a}, ${b}, lum(${L}) / lum(uTableL))`; // how much of the sky this spot can see

  const plain = /* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWP = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const LIN = 'vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }';

  // The live shadow of a standing word: softer the further it has travelled, as real ones are.
  const castU = () => ({ tCast: u(null), uCast: u(new Matrix4()), uStand: u(new Vector4(0, 0, 0, 0)), uCastSize: u(new Vector2(1, 1)) });
  const CAST = /* glsl */ `
    precision highp sampler2DShadow; uniform sampler2DShadow tCast; uniform mat4 uCast; uniform vec4 uStand; uniform vec2 uCastSize;
    float inCast(vec3 p) { vec2 q = (uCast * vec4(p, 1.)).xy; vec2 e = smoothstep(vec2(0.), vec2(.04), q) * smoothstep(vec2(1.), vec2(.96), q); return e.x * e.y; }
    float sunAt(vec3 p, float path) {
      vec3 q = (uCast * vec4(p, 1.)).xyz; if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.)))) return 1.;
      vec2 r = path * uStand.y / uCastSize; float a = grain() * 6.2831853, s = 0.;
      for (int i = 0; i < ${TAPS}; i++) { float k = sqrt((float(i) + .5) / ${TAPS}.), t = a + float(i) * 2.39996; s += texture(tCast, vec3(q.xy + vec2(cos(t), sin(t)) * k * r, q.z - .0009 - .0006 * path)); }
      return s / ${TAPS}.;
    }`;

  return {
    make,

    /** Fried bread: colour + relief maps, baked light, a thin film of oil. */
    bread: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tAlb, tNrm; uniform mat3 uRot; uniform float uAir;
      ${BAKED}
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb;
        vec3 nt = texture(tNrm, vUv).rgb * 2. - 1.;
        vec3 L = light(vUv);
        vec3 Ng = normalize(vN), N = normalize(uRot * nt);
        L *= clamp(1. + .55 * (dot(N, uSun) - dot(Ng, uSun)), .55, 1.5);
        vec3 V = normalize(cameraPosition - vWP);
        L += uTableL * vec3(.215, .185, .135) * exp2(-L / uTableL * 6.);   // light bounces from crust to crust into every joint
        if (uAir > 0.) {
          // on its way down it carries no shadows from where it is going to lie: sun, sky, and light thrown back by the counter
          vec3 sun = uSunC * .3183; float up = N.z * .5 + .5, side = max((dot(N, uSun) + .35) / 1.35, 0.);
          vec3 free = sun * side * mix(side, 1., .35) + max(uTableL - sun * uSun.z, uTableL * .25) * up * up * (3. - 2. * up)
            + uTableL * vec3(.40, .32, .22) * (1. - up) * smoothstep(.02, .70, vWP.z);
          L = mix(L, free, uAir);
        }
        float fine = crust(tAlb, vUv); alb *= 1. + fine * vec3(.20, .34, .42);
        float nv = max(dot(N, V), 0.), brown = 1. - smoothstep(.10, .62, alb.g), rough = mix(.44, .29, brown);
        float F = fresnel(nv, .040, rough);
        O = done(alb * L * (1. - F) + F * env(reflect(-V, N), rough) * ${open('L', '.10', '.80')} * .82);
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), uRot: u(o.rot ?? new Matrix3()), uAir: u(0), ...baked(o.l0, o.l1, o.ls, o.set) }),

    /** Plates and bowls. The bake holds what they mirror from one camera; moving adds the difference. */
    metal: (o) => make(plain, /* glsl */ `
      in vec2 vUv;
      uniform float uRough; uniform vec3 uEye, uLow, uHigh, uOrigin; uniform vec2 uLip, uRings;
      uniform sampler2D tL0, tL1; uniform float uLS, uT; uniform vec3 uLift;
      ${o.np ? /* glsl */ `
      uniform sampler2D tNp; uniform float uNp; uniform vec3 uBall[5];
      // the bare plate, and on it the shadows of five puri that are still coming down: each one a ball between this point and the sky
      vec3 bare() {
        float shade = 1.;
        for (int i = 0; i < 5; i++) {
          vec3 v = uBall[i] - vWP; float d2 = dot(v, v), b = dot(v, uSun);
          float sky = clamp(max(v.z, 0.) * inversesqrt(d2) * .22 / d2, 0., 1.);
          float sun = b > 0. ? 1. - smoothstep(.34 - .1 * b, .44 + .22 * b, sqrt(max(d2 - b * b, 0.))) : 0.;
          shade *= (1. - .72 * sky) * (1. - .42 * sun);
        }
        return texture(tNp, vUv).rgb * shade;
      }` : ''}
      void main() {
        vec3 B = texture(tL0, vUv).rgb;
        ${o.np ? 'if (uNp > 0.) B = mix(B, bare(), uNp);' : ''}
        B = mix(B, texture(tL1, vUv).rgb, uT) * uLS * uLift;
        vec3 N = normalize(vN), V = normalize(cameraPosition - vWP), V0 = normalize(uEye - vWP);
        vec3 q = vWP - uOrigin;
        vec3 tint = mix(uLow, uHigh, smoothstep(uLip.x, uLip.y, q.z));
        float occ = smoothstep(.02, .55, lum(B) / max(lum(tint * uTableL), 1e-3));
        // moving light changes brightness, never the hue of the metal. The sun's glint only ever adds: taken away where the bake has it, it would leave a grey scar
        vec3 R = reflect(-V, N), R0 = reflect(-V0, N);
        vec3 m = tint * (around(R, uRough) - around(R0, uRough) + uSunC * max(glint(R, uRough) - glint(R0, uRough), 0.)) * occ * .8; float l = lum(m); vec3 up = max(m, 0.);
        vec3 c = B + (l < 0. ? B * max(l / max(lum(B), 1e-4), -.65) : up * l / max(lum(up), 1e-5));
        // fine rings left by the lathe; they melt away before they get too small to draw
        float r = (length(q.xy) + q.z * .6) * uRings.x;
        c *= 1. + (vnoise(vec2(r, 3.)) + .5 * vnoise(vec2(r * 2.7, 9.)) - .75) * uRings.y * smoothstep(1.3, .35, fwidth(r));
        O = done(c);
      }`, {
      ...baked(o.l0, o.l1, o.ls, o.set), uEye: o.eye ?? o.set.uEye, uOrigin: u(o.origin),
      uRough: u(o.rough), uLow: u(o.low), uHigh: u(o.high), uLip: u(o.lip), uRings: u(o.rings), ...(o.np && { tNp: u(o.np), uNp: o.set.uNp, uBall: o.set.uBall }),
    }, { side: DoubleSide }),

    /** Chole gravy: wet, spiced, glossy where the oil has risen. `pool`: it lies free on the plate and slopes down at its edge. */
    gravy: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tAlb, tNrm; ${BAKED} ${o.pool ? LANDING : ''}
      void main() {
        // the pictures were taken from above and are stretched along that slope: there the shape itself does the shading
        vec3 Ng = normalize(vN); float slope = ${o.pool ? 'smoothstep(.82, .44, Ng.z)' : '0.'}, blur = slope * 2.2;
        vec3 alb = texture(tAlb, vUv, blur).rgb * vec3(1.05, 1.16, .74), m = texture(tNrm, vUv, blur).rgb;   // turmeric before tomato
        vec2 xy = m.xy * 2. - 1.;
        vec3 N = normalize(mix(vec3(xy, sqrt(max(1. - dot(xy, xy), .04))), Ng, slope * .85));
        vec3 L = light(vUv, blur) * mix(vec3(1.), vec3(.95, .87, .80), slope), V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
        ${o.pool ? 'L = landing(L, N);' : ''}
        float F = fresnel(nv, .046, m.b);
        vec3 R = reflect(-V, N);
        O = done(alb * L * (1. - F) + F * mix(alb * L, env(R, clamp(m.b, .10, .4)) * ${open('L', '.08', '.62')} * 1.45, smoothstep(.0, .42, R.z)));
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), ...baked(o.l0, o.l1, o.ls, o.set), ...landing(o.set) }),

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
      uniform sampler2D tAlb, tNrm; ${o.set.uSpot ? LANDING : ''}
      void main() {
        vec3 alb = texture(tAlb, vUv).rgb * vTone.rgb * 1.1, n = texture(tNrm, vUv).rgb * 2. - 1.;
        alb = min(mix(alb, alb * vec3(1.214, .440, .034), vTone.a) * vec3(1.02, 1.10, .80), 1.);   // the part that sat in the gravy is deeper in colour
        vec4 q = normalize(vQ);
        vec3 N = normalize(n + 2. * cross(q.xyz, cross(q.xyz, n) + q.w * n));
        vec3 V = normalize(cameraPosition - vWP); float nv = max(dot(N, V), 0.);
        vec3 L = vL * clamp(1. + .35 * (dot(N, uSun) - dot(normalize(vN), uSun)), .6, 1.4);
        ${o.set.uSpot ? 'L = landing(L, N);' : ''}
        float F = fresnel(nv, .046, .16);
        vec3 R = reflect(-V, N);
        O = done(alb * L * (1. - F) + F * mix(alb * L * .9, env(R, .17) * ${open('vL', '.12', '.70')} * 1.2, smoothstep(.02, .55, R.z)));   // low down it mirrors the peas around it
      }`, { tAlb: u(o.alb), tNrm: u(o.nrm), uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift, ...landing(o.set) }),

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
      in vec2 vUv; uniform sampler2D tAlb; uniform float uNp, uDish; ${BAKED}
      void main() {
        if (vWP.z < mix(.028, .128, clamp((length(vWP.xy - vec2(uDish, 0.)) - 1.26) / .19, 0., 1.))) discard;   // the wedge lies on the plate and leans against its rim, it does not go through either
        vec3 alb = texture(tAlb, vUv).rgb, L = light(vUv);
        if (uNp > 0.) L = mix(L, max(L, uTableL * .5), uNp);   // before the puri land there is nothing above the onion
        float lemon = step(.5, vUv.x) * step(.5, vUv.y), h = lum(alb);
        float seen = ${open('L', '.1', '.7')};
        L = max(L, uTableL * mix(.24, .40, lemon));            // both are full of juice: light gets through to their darkest corner
        L += uTableL * .18 * (1. - lemon);                     // a slice of onion is thin as well: the sun behind it shines through, and that is what makes it look fresh
        // juice sacs: relief from the colour map
        vec2 g = vec2(dFdx(h), dFdy(h));
        vec3 N = normalize(normalize(vN) + (dFdx(vWP) * g.x + dFdy(vWP) * g.y) * mix(12., 60., lemon));
        vec3 V = normalize(cameraPosition - vWP); if (dot(N, V) < 0.) N = -N;
        float rough = spread(normalize(vN), mix(.24, .16, lemon)), F = fresnel(max(dot(N, V), 0.), mix(.040, .046, lemon), rough);
        O = done(alb * L * (1. - F) + F * env(reflect(-V, N), rough) * seen * mix(1., 1.2, lemon));
      }`, { tAlb: u(o.alb), uNp: o.set.uNp ?? u(0), uDish: u(o.set.x), ...baked(o.l0, o.l1, o.ls, o.set) }, { side: DoubleSide }),

    /** Coriander. Each spray can fall in on its own. */
    leaf: (o) => make(/* glsl */ `
      in vec3 color, l0, l1, piv; in float pid; in vec2 uv;
      uniform float uLS, uT, uFall; uniform vec3 uLift; uniform float uTime;
      out vec3 vC, vL; out vec2 vUv; out float vAir;
      ${LIN}
      void main() {
        // uFall 0: all leaves high above the plate, 1: all settled
        float t = clamp(uFall * 1.9 - fract(pid * .618) * .9, 0., 1.);
        float r = 1. - t; r *= r;
        float a = r * (5. + 3. * sin(pid * 2.1)) , b = r * 1.3 * sin(t * 13. + pid * 2.);
        mat2 A = mat2(cos(a), sin(a), -sin(a), cos(a)), B = mat2(cos(b), sin(b), -sin(b), cos(b));
        vec3 p = position - piv, n = normal;
        p.xy = A * p.xy; p.yz = B * p.yz; n.xy = A * n.xy; n.yz = B * n.yz;
        vec3 q = p + piv + vec3(sin(t * 9. + pid) * .55, cos(t * 7. + pid * 1.7) * .45, 3.4) * r;
        vec4 w = modelMatrix * vec4(q, 1.);
        vWP = w.xyz; vN = n; vC = lin(color); vUv = uv; vAir = smoothstep(0., .05, r);
        vL = mix(lin(l0), lin(l1), uT) * uLS * uLift;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL; in vec2 vUv; in float vAir;
      void main() {
        vec3 V = normalize(cameraPosition - vWP), N = normalize(vN); float side = sign(dot(N, V)); N *= side;
        // on its way down it is lit by open sky, not by the corner it is going to lie in
        vec3 sun = uSunC * .3183, L = mix(vL, sun * max(dot(N, uSun), 0.) + max(uTableL - sun * uSun.z, uTableL * .25) * (.68 + .32 * N.z) + uTableL * .16 * (1. - N.z), vAir);
        // veins fan out from the stalk
        float x = vUv.x * 9., v = abs(fract(x) - .5) / 9. * vUv.y, w = .008 + fwidth(vUv.x) * vUv.y;
        float vein = (1. - smoothstep(0., w, .0555 * vUv.y - v)) * step(.02, vUv.y) * min(.009 / w, 1.);
        vec3 alb = vC * (1. + .55 * vein) * (.94 + .12 * vnoise(vUv * vec2(40., 12.)));
        // a leaf is thin: sun on its far side comes through, yellower
        float through = max(-side * dot(normalize(vN), uSun), 0.) * uSunC.r * .3183 * smoothstep(.15, .6, lum(L) / lum(uTableL));
        float rough = spread(normalize(vN), .3), F = fresnel(max(dot(N, V), 0.), .045, rough);
        O = done(alb * L * 1.12 * (1. - F) + vC * vec3(1.25, 1.05, .35) * through * .55 + F * env(reflect(-V, N), rough) * ${open('L', '.1', '.6')});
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
      in vec3 vC, vL; in vec4 vG; in float vE; ${LANDING}
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vWP);
        // light also travels inside a cooked grain: that softens its dark side
        vec3 L = landing(vL * mix(1., max(1. + dot(vG.xyz, N) + vG.w * vE, .0), .78), normalize(N + vec3(0., 0., 1.4)));
        float F = fresnel(max(dot(N, V), 0.), .040, .34);
        O = done(vC * L * 1.06 * (1. - F) + F * env(reflect(-V, N), .34) * ${open('L', '.2', '.85')} * .9);
      }`, { uLS: u(o.ls), uT: o.set.uT, uLift: o.set.uLift, uSpan: u(new Vector2(...o.span)), uHalf: u(o.half), ...landing(o.set) }),

    /** The street behind the walls: a picture of the real one, far out of focus. `from`: what it shows straight ahead of there. Below its lower edge the paving runs on. */
    street: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tMap; uniform float uFrom;
      float slab(vec2 p, vec2 a, vec2 b, float s) { vec2 e = smoothstep(a - s, a + s, p) * (1. - smoothstep(b - s, b + s, p)); return e.x * e.y; }
      void main() {
        vec2 q = vec2(abs(fract((vWP.x - uFrom) / 148. + .29) * 2. - 1.), (30. - vWP.z) / 41.6);
        vec3 c = texture(tMap, vec2(q.x, min(q.y, .985))).rgb, floor_ = vec3(.520, .335, .215), air = vec3(.62, .47, .38);
        // somebody is always on the way: a red bus one way, a black and yellow taxi the other. One metre is 1.9 units here; the pillar stands in front of them
        float behind = 1. - slab(q, vec2(.678, -.1), vec2(.757, .69), .004), h = (.652 - q.y) * 41.6; vec2 b = vec2(mod(vWP.x + 13. * uTime + 96., 330.) - 165., h), t = vec2(mod(vWP.x - 19. * uTime - 22., 240.) - 120., h);
        vec3 bus = mix(vec3(.62, .035, .025), vec3(.36, .35, .33), slab(b, vec2(-9.6, 3.0), vec2(9.6, 4.7), .2) * smoothstep(-.96, -.7, sin(b.x * 2.05))); bus = mix(bus, vec3(.05), slab(b, vec2(-11., -.6), vec2(11., .75), .25) * .8);
        c = mix(c, mix(bus, air, .20), slab(b, vec2(-10.4, .15), vec2(10.4, 5.9), .3) * behind);
        vec3 taxi = mix(vec3(.030, .026, .028), vec3(.86, .50, .03), smoothstep(1.35, 1.75, t.y)); taxi = mix(taxi, vec3(.30, .31, .31), slab(t, vec2(-1.75, 1.75), vec2(1.45, 2.35), .16));
        c = mix(c, mix(taxi, air, .16), max(slab(t, vec2(-3.9, .10), vec2(3.9, 1.65), .26), slab(t, vec2(-2.15, 1.3), vec2(1.85, 2.80), .28)) * behind);
        c = mix(c, floor_ * (.9 + .2 * vnoise(vec2(vWP.x * .12, q.y * 9.))), smoothstep(.80, 1.02, q.y));
        O = vec4(encode(c / uExp), lens());
      }`, { tMap: u(o.map), uFrom: u(o.from) }),

    /** Walls, painted by hand: brush marks, a little weather, and the shadow of a palm that never quite stands still. */
    paint: (o) => make(plain, /* glsl */ `
      in vec2 vUv; uniform sampler2D tPlaster, tGobo; uniform vec3 uCol; uniform float uShine;
      float palm(vec2 p, float t) { return texture(tGobo, p + vec2(sin(t * .37 + p.y * 2.) * .010, sin(t * .29) * .006)).r; }
      void main() {
        vec3 N = normalize(vN); vec2 p = abs(N.x) > .5 ? vWP.yz : vWP.xz;
        float brush = (vnoise(vec2(p.x * .8, p.y * 11.)) - .5) * .040 + (vnoise(vec2(p.x * 2.1, p.y * 37.)) - .5) * .030, wear = texture(tPlaster, p * .11).b - .5;
        float shade = mix(.90, 1.06, smoothstep(-1.5, 5.5, vWP.z)) * (1. + brush + wear * .10);
        if (abs(N.x) > .5) shade *= N.x < 0. ? 1.12 : .60;
        else {
          vec2 q = vec2(vWP.x * .050 + vWP.z * .012, .62 - vWP.z * .062);
          float a = palm(q, uTime), b = palm(q * .83 + vec2(.37, .05), uTime * .8 + 4.);
          shade *= mix(.86, 1.075, a * (.55 + .45 * b)) ;
        }
        vec3 c = uCol * shade; float m = max(uCol.r, max(uCol.g, uCol.b));
        c = mix(c, uCol * uCol / m, clamp(1. - shade, 0., 1.) * .6);          // in its own shade a colour gets deeper, not greyer
        O = vec4(encode(c), mix(.5, lens(), .85));
      }`, { tPlaster: u(o.plaster), tGobo: u(o.gobo), uCol: u(new Vector3(1, 1, 1)), uShine: u(0) }),

    /** The names: painted wood, a hand thick, with the morning behind them. */
    letters: () => make(/* glsl */ `
      out float vD;
      void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vD = position.y; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
      in float vD; uniform vec3 uCol; uniform float uCrisp; ${CAST}
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vWP);
        float nl = max(dot(N, uSun), 0.), sun = nl > 0. ? nl * sunAt(vWP + N * .02, 1.2) : 0.;
        float up = N.z * .5 + .5, face = smoothstep(.2, 1., -N.y);
        float shade = mix(.46, 1.0, up) * (1. - face) + face * .985;                     // the sky from above, the bright counter from the front
        shade *= mix(.66, 1., smoothstep(-.05, .62, vWP.z)); shade += .10 * exp(-max(vWP.z - .12, 0.) * 2.2) * face;
        shade += sun * 1.05;
        vec3 c = uCol * shade; float m = max(uCol.r, max(uCol.g, uCol.b)); c = mix(c, uCol * uCol / m, clamp(.92 - shade, 0., 1.) * .7);
        c += skyAmb(reflect(-V, N), .5) * fresnel(max(dot(N, V), 0.), .035, .45) * .5;
        O = vec4(encode(c), mix(lens(), .5, uCrisp));
      }`, { uCol: u(new Vector3(1, 1, 1)), uCrisp: u(1), ...castU() }),
    dark: () => make('void main() { vWP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }', 'void main() { O = vec4(1.); }', {}, { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }),

    /** The counter. Two slots of baked shadow, one for each dish that can be in view, and the live shadow of the letters. Around the kadhai it is dark stone, under the rice a red painted table. */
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
      uniform vec4 uBoard; uniform vec3 uRed, uWhite; uniform float uPaint, uKitchen, uBack;
      ${CAST}
      vec3 row(sampler2D t, sampler2D c, vec2 q, float r, float n) { return lit(t, c, vec2(q.x, (r + clamp(q.y, .004, .996)) / n)); }
      vec3 shade(sampler2D t, sampler2D c, vec4 a, vec4 s, float k, vec2 np) {
        if (s.w < .5) return vec3(1.);
        vec2 q = (vWP.xy - a.xy) * a.zw; if (min(q.x, q.y) <= 0. || max(q.x, q.y) >= 1.) return vec3(1.);
        vec3 r = mix(row(t, c, q, s.x, s.w), row(t, c, q, s.y, s.w), s.z);
        if (np.y > 0.) r = mix(r, row(t, c, q, np.x, s.w), np.y);
        vec2 e = smoothstep(vec2(0.), vec2(.05), q) * smoothstep(vec2(1.), vec2(.95, .9999), q);
        return mix(vec3(1.), r * k, e.x * e.y);
      }
      void main() {
        vec3 r = shade(tA, tAc, uAr, uAs, uAn.z, vec2(0.)) * shade(tB, tBc, uBr, uBs, uAn.w, uBn);
        float clear = uStand.z > .5 && vWP.y < uStand.x + .5 ? sunAt(vWP, max(uStand.x - vWP.y, .12) / max(uSun.y, .2)) : 1.;
        vec3 sun = uSunC * .3183 * uSun.z, L = uTableL * r;
        // at the foot of the letters there is less sky as well
        float foot = uStand.z > .5 ? 1. - .34 * exp(-max(uStand.x - vWP.y, 0.) * 2.6) * inCast(vec3(vWP.xy, .3)) : 1.;
        L = mix(min(L, (uTableL - sun) * sqrt(r)) * foot, L * mix(1., foot, .5), clear);
        L *= mix(vec3(1.045, 1., .945), vec3(1.), smoothstep(.35, .95, lum(r) * mix(.5, 1., clear)));   // shade on warm plaster stays warm
        vec3 p = texture(tPlaster, vWP.xy * .23).rgb, p2 = texture(tPlaster, vWP.yx * .057 + .37).rgb;
        vec2 g = (p.gb - .5) * .8 + (p2.gb - .5) * .5;
        float relief = 1. - dot(g, uSun.xy) / max(uSun.z, .18) * .10 * clear * smoothstep(.2, .9, lum(r));
        float tone = 1. + (p.r - .5) * .05 + (p2.r - .5) * .05, gloss = .035;
        vec3 alb = STONE * tone;
        if (vWP.x < -30.) {                                                         // the kitchen: black stone, light only where the pan is
          vec2 q = vWP.xy - vec2(-60., 0.); float d = length(q * vec2(1., 1.1));
          alb = mix(alb, vec3(.105, .058, .036) * (.72 + .7 * p.g * p2.r) , uKitchen); L *= mix(1., .20 + 1.05 * exp(-d * d * .030), uKitchen); gloss = mix(gloss, .05, uKitchen);
        }
        vec2 e = min(vWP.xy - uBoard.xz, vec2(uBoard.y - vWP.x, 1e3)); float b = min(e.x, e.y), w = max(fwidth(b), 1e-4), board = clamp(b / w + .5, 0., 1.);   // no edge at the back: there the table itself ends
        if (board > 0.) {
          float grainy = vnoise(vec2(vWP.x * 1.3, vWP.y * 26.)) * .6 + vnoise(vec2(vWP.x * 3., vWP.y * 70.)) * .4;
          vec3 paint = mix(uRed, uWhite, uPaint) * (.90 + .20 * grainy) * (1. + (p.r - .5) * .16);
          alb = mix(alb, paint, board); gloss = mix(gloss, .06, board); relief = mix(relief, 1., board * .6);
          L *= 1. + board * .5 * smoothstep(.10, .02, b) * step(e.x, e.y);          // the table's edge catches the light
        } else L *= 1. - .30 * exp(b * 7.) * step(-1.2, b);                         // and throws a small shadow on what lies below it
        if (uPaint > .5 && board < .5) discard;
        float back = max(uBoard.x < vWP.x && vWP.x < uBoard.y ? uBoard.w : uBack, 0.) - vWP.y;   // its far edge, rounded, has the light from behind on it
        L *= 1. + .34 * smoothstep(.10, .0, back) * step(-30., vWP.x);
        vec3 c = alb * L * relief, V = normalize(cameraPosition - vWP);
        float F = gloss * pow(1. - max(V.z, 0.), 4.);
        c += F * skyAmb(reflect(-V, vec3(0, 0, 1)), .5) * lum(r);
        O = done(c);
      }`, {
      tPlaster: u(o.plaster), tA: u(o.white), tB: u(o.white), tAc: u(o.white), tBc: u(o.white),
      uAr: u(new Vector4(0, 0, 1, 1)), uBr: u(new Vector4(0, 0, 1, 1)), uAs: u(new Vector4(0, 0, 0, 0)), uBs: u(new Vector4(0, 0, 0, 0)), uAn: u(new Vector4(0, 0, 1, 1)), uBn: u(new Vector2()),
      uBoard: u(new Vector4(1e4, 1e4, 0, 0)), uRed: u(rgb('#7a1b11')), uWhite: u(rgb('#ffe9c4')), uPaint: u(0), uKitchen: u(1), uBack: u(o.back), ...castU(),
    }, FLOOR),
  };
}
