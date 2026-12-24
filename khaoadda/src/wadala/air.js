// Light and air over Wadala: a low sun, its long shadows, the sky, and the haze that makes distance visible.
// World units are metres, x east, y north, z up.
export const AIR = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;

uniform vec3 cameraPosition;
uniform vec3 uSunDir, uSunCol;          // where the shadows come from, and how strong
uniform vec3 uDisc;                     // where the sun is seen
uniform vec3 uUp, uSide, uBounce;       // light from the sky, from the bright side of the sky, from the ground
uniform vec3 uCool, uWarm, uHigh;       // haze away from the sun, towards it, the sky above
uniform vec4 uMist;                     // density per metre, height scale, glow, exposure
uniform float uDusk, uTime;
uniform mat4 uCast0, uCast1, uCast2, uCastW;
uniform sampler2DShadow tCast0, tCast1, tCast2, tCastW;
uniform float uWord;                    // the word standing in the yard throws a shadow of its own
uniform sampler2D tCloud;
uniform vec3 uCloud;                    // sunlight on the clouds
uniform sampler2D tGlow;                // the light of all lamps on the ground round the shop
uniform sampler2D tBack, tFront; uniform highp sampler2DShadow tSeen; uniform mat4 uEye; uniform vec2 uEve;   // the evening photograph (evening.js): how much of it, and whether it is here

float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }

// ---- shadows: three fixed pictures from the sun, fine at the shop, coarse for the rest of the city
float tap(sampler2DShadow t, vec3 q, vec2 px) {
  float s = 0.;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 1.5 - .75; s += texture(t, vec3(q.xy + o * px, q.z)); }
  return s * .25;
}
/** The same for a shadow you fly right past: its edge is as wide as the sun makes it. */
float soft(sampler2DShadow t, vec3 q, vec2 px) { float s = 0.; for (int i = 0; i < 9; i++) s += texture(t, vec3(q.xy + vec2(i % 3 - 1, i / 3 - 1) * px, q.z)); return s / 9.; }
bool within(vec3 q) { return all(greaterThan(q, vec3(.004))) && all(lessThan(q, vec3(.996))); }
float still(vec3 p, vec3 n, float s) {
  vec3 q = (uCast0 * vec4(p + n * (.05 + .10 * s), 1.)).xyz;
  if (within(q)) return tap(tCast0, q, 1. / vec2(textureSize(tCast0, 0)));
  q = (uCast1 * vec4(p + n * (.12 + .35 * s), 1.)).xyz;
  if (within(q)) return tap(tCast1, q, 1. / vec2(textureSize(tCast1, 0)));
  q = (uCast2 * vec4(p + n * (.6 + 3.2 * s), 1.)).xyz;
  if (within(q)) return tap(tCast2, q, 1. / vec2(textureSize(tCast2, 0)));
  return 1.;
}
float sunlit(vec3 p, vec3 n) {
  float nl = dot(n, uSunDir);
  if (nl <= 0. || uSunCol.g < .002) return 0.;
  float s = sqrt(max(1. - nl * nl, 0.)), k = still(p, n, s);
  if (uWord > .5 && k > .004) { vec3 q = (uCastW * vec4(p + n * (.3 + .9 * s), 1.)).xyz; if (within(q)) k *= soft(tCastW, q, 1.6 / vec2(textureSize(tCastW, 0))); }
  return k;
}
vec3 ambient(vec3 n, float open) {
  float side = dot(normalize(n.xy + 1e-5), normalize(uDisc.xy)) * length(n.xy);
  vec3 sky = uUp * (.5 + .5 * n.z) + uSide * (.32 + .68 * max(side, 0.)) * (1. - .45 * n.z);
  return sky * open + uBounce * (.5 - .5 * n.z) * (.35 + .65 * open);
}

/** What the lamps send to the things around the shop after sunset. Measured on the ground (blender/evening.py glow); walls take it from the ground at their foot. */
vec3 lamplight(vec3 p, vec3 n) {
  if (uDusk < .01) return vec3(0.);
  vec2 g = p.xy + n.xy * 1.6, q = vec2(dot(g, vec2(.6428, .7660)) + 4., dot(g, vec2(-.7660, .6428)) - 6.) / 104. + .5, e = min(q, 1. - q); if (min(e.x, e.y) < 0.) return vec3(0.);
  float up = max(n.z, 0.), wall = 1. - abs(n.z); vec3 a = textureLod(tGlow, vec2(q.x, 1. - q.y), 5. * (1. - smoothstep(.6, 1., up))).rgb; a *= a * 2.;
  return a * uDusk * (up * exp(-max(p.z - .35, 0.) * .9) + wall * .50 * exp(-p.z * .16) + max(-n.z, 0.) * .22 * exp(-p.z * .10)) * smoothstep(0., .08, min(e.x, e.y));
}

// ---- sky and haze share one function, so nothing far away has an edge it should not have
float toSun(vec3 d) { return dot(d, uDisc); }
vec3 hazeAt(vec3 d) {
  float a = dot(normalize(d.xy + 1e-5), normalize(uDisc.xy)) * .5 + .5, g = max(toSun(d), 0.);
  vec3 c = mix(uCool, uWarm, a * a * (.35 + .65 * a));
  return c + uWarm * uMist.z * (pow(g, 9.) * .40 + pow(g, 60.) * .75);
}
/** The rendered evening sky (blender/clouds.py): how much cloud, how much sun on it, how much sky on it. */
vec4 clouds(vec3 d) {
  float e = asin(clamp(d.z, 0., 1.)); vec2 q = vec2(atan(d.x, d.y) / 6.2831853 + uTime * .00004, sqrt(max(e - .0025, 0.) / .9076));
  vec3 t = textureLod(tCloud, q, 0.).rgb; float f = vnoise(q * vec2(1900., 420.)) * .5 + vnoise(q * vec2(3900., 900.)) * .3; float a = clamp(t.r + (f - .4) * .34 * t.r * (1. - t.r) * 4., 0., 1.);
  return vec4(t.gb, a, 1. - smoothstep(.93, 1., q.y));
}
vec3 heaven(vec3 d) {
  float h = max(d.z, 0.), g = max(toSun(d), 0.); vec3 lo = hazeAt(d), c = mix(lo, uHigh, 1. - exp(-h * 3.4));
  c += uWarm * uMist.z * pow(g, 14.) * .16 * exp(-h * 2.);
  vec4 k = clouds(d); float through = 1. - exp(-h * 9.);                                         // the lower, the more haze in front of them
  vec3 lit = uCloud * k.x * (.62 + .9 * pow(g, 5.)) + mix(uUp, uSide, .35) * k.y * .62;
  c = mix(c, mix(lo, lit, through), k.z * .92 * k.w);
  float s = acos(clamp(toSun(d), -1., 1.));
  // the disc itself, what the lens makes of it, and the wide shine of the haze
  c += uWarm * vec3(1.15, .95, .62) * (3.2 * (1. - smoothstep(.0135, .0165, s)) + 1.7 * exp(-max(s - .014, 0.) * 40.) + .55 * exp(-s * 9.)) * uMist.z * smoothstep(-.02, .01, d.z);
  return c;
}
/** How much air lies between here and there: thick at the ground, thin above the roofs. */
float thick(vec3 p) {
  vec3 v = p - cameraPosition; float l = length(v), H = uMist.y, a = max(cameraPosition.z, 0.) / H, b = max(p.z, 0.) / H, dz = b - a;
  float m = abs(dz) < 1e-3 ? exp(-a) : (exp(-a) - exp(-b)) / dz;
  return max(l - 25., 0.) * uMist.x * m;
}
vec3 distant(vec3 c, vec3 p) {
  float t = thick(p); vec3 d = normalize(p - cameraPosition); d.z = max(d.z, 0.);
  return mix(hazeAt(normalize(d)), c, exp(-t * vec3(.86, 1., 1.22)));
}

// ---- film: highlights roll off, colour stays (AgX, after Benjamin Wrensch)
vec3 film(vec3 c) {
  c = mat3(.842479, .0423282, .0423757, .0784336, .8784686, .0784336, .0792237, .0791661, .879143) * max(c * uMist.w, 0.);
  c = (clamp(log2(max(c, 1e-10)), -12.47393, 4.026069) + 12.47393) / 16.5;
  vec3 a = c * c, b = a * a; c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
  c = pow(max(c, 0.), vec3(1.34)) * 1.06; float l = lum(c); c = max(l + (c - l) * (1.50 - .28 * l), 0.); c += vec3(-.012, -.002, .020) * (1. - smoothstep(0., .42, l));
  c = mat3(1.196879, -.0528969, -.0529716, -.0980209, 1.151903, -.0980435, -.0990297, -.0989612, 1.151074) * c;
  return c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
}
`;
/** The photograph on the model. c: what the model shows by itself; depth: 0 = the picture behind, 1 = the one in front, .5 = neither. */
export const SLIDE = /* glsl */ `
vec3 slide(vec3 c, vec3 p, float depth) {
  float w = uEve.x * uEve.y; if (w < .002) return c;
  vec4 q = uEye * vec4(p, 1.); float far = max(q.w, .5); vec2 u = q.xy / far * .5 + .5, e = min(u, 1. - u);
  float near = far - .25 - far * far * .0012, seen = depth > .25 ? 1. : texture(tSeen, vec3(u, .5 + .5 * (1.002002 - 2.002002 / max(near, 1.01)))); u.y = 1. - u.y;
  vec3 b = texture(tBack, u).rgb; vec4 f = texture(tFront, u); if (depth > .75) b = mix(b, f.rgb, f.a);
  w *= smoothstep(0., .14, e.x) * smoothstep(0., .07, e.y) * smoothstep(0., .22, 1. - u.y) * step(1., q.w) * (1. - smoothstep(75., 115., q.w)) * step(.25, abs(depth - .5)) * seen;
  return mix(c, b + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., w);
}
`;
export const HEAD = 'precision highp float;\nprecision highp int;\nin vec3 position;\nin vec4 normal;\nuniform mat4 modelMatrix, viewMatrix, projectionMatrix;\n';
