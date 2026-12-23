// Shared GLSL. The heavy light transport (soft shadows, bounce light, glow through bread) is
// path traced in Blender Cycles and stored as light maps for two times of day per dish. The
// GPU multiplies it with colour, adds the moving reflections, haze and the same tone curve
// Blender used, and notes how far out of focus each point is for the lens in post.js.

export const COMMON = /* glsl */ `
precision highp float;
precision highp sampler2D;

uniform vec3 cameraPosition;
uniform vec3 uSun;      // towards the sun
uniform vec3 uSunC;     // sun colour x irradiance
uniform vec3 uZen;      // sky overhead
uniform vec3 uHor;      // sky at the horizon
uniform vec3 uFront;    // the open shop front: a broad soft light behind the camera
uniform vec3 uTableL;   // light on open counter
uniform vec3 uHazeA;    // haze away from the sun
uniform vec3 uHazeB;    // haze towards the sun
uniform vec3 uMid;      // sky above the haze
uniform vec3 uTop;      // sky overhead, as seen
uniform vec4 uHalo;     // sunrise: where the air glows, and how much
uniform vec3 uDawn;     // and in which colour
uniform vec2 uHaze;     // start, density
uniform vec2 uLens;     // focus distance, blur far behind it (1 = the most the lens pass can do)
uniform vec3 uExp;
uniform float uTime;

const vec3 STONE = vec3(.880, .807, .701);

float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 toLin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Baked light comes in two pictures (see load.js): its strength, sharp, one byte per point, and its colour, a quarter of the size.
vec3 lit(sampler2D strength, sampler2D colour, vec2 uv, float blur) {
  float r = texture(strength, uv, blur).r; vec3 k = texture(colour, uv, max(blur - 2., 0.)).rgb;
  return k * (r * (r * (r * .305306011 + .682171111) + .012522878) / max(k.r, .003));
}
vec3 lit(sampler2D strength, sampler2D colour, vec2 uv) { return lit(strength, colour, uv, 0.); }

// Close up, the picture of the crust is too coarse. The same picture again, folded to a quarter of its size,
// supplies the small blisters and freckles between the big ones; from further away it averages out to nothing.
float crust(sampler2D t, vec2 uv) {
  vec2 q = abs(fract(uv * 2.15 + .31) * 2. - 1.);
  return clamp(texture(t, q).g / max(textureLod(t, q, 4.6).g, .02) - 1., -.6, .5);
}

vec3 skyAmb(vec3 d, float soft) {
  return mix(uHor, uZen, clamp((d.z + .3) / 1.3, 0., 1.)) + uFront * smoothstep(.42 - soft * .5, .80 + soft * .2, dot(d, vec3(0., -.8, .6)));
}

// What a surface of a given roughness sees in direction R: sky and counter, and a hazy sun.
vec3 around(vec3 R, float rough) {
  float s = .10 + rough * .55;
  return mix(uTableL * STONE, skyAmb(R, rough), smoothstep(-s, s, R.z));
}
float glint(vec3 R, float rough) {
  float a = rough * rough, k = 1. / (.0046 + 2. * a * a);
  return k * .1592 * exp(k * (dot(R, uSun) - 1.));
}
vec3 env(vec3 R, float rough) { return around(R, rough) + uSunC * glint(R, rough); }
// Where a rounded edge turns within a single pixel its glint has to spread out, or it breaks into a row of dots.
float spread(vec3 N, float rough) {
  vec3 a = dFdx(N), b = dFdy(N);
  return sqrt(sqrt(min(rough * rough * rough * rough + min(.5 * (dot(a, a) + dot(b, b)), .22), 1.)));
}
// How much of its surroundings a surface mirrors: little from the front, more from the side, and the rougher the less of that
// (Karis' fit to the full integral). Crust stays crust right up to its outline.
float fresnel(float nv, float f0, float rough) {
  float x = 1. - rough, a = 1.04 * (min(x * x, exp2(-9.28 * nv)) * x + .0425 - .0275 * rough);
  return f0 * (1.04 - .572 * rough - a) + a - .04 + .022 * rough;
}

vec3 hazeCol(vec3 d) {
  float t = pow(max(dot(normalize(d.xy + 1e-5), normalize(uSun.xy + 1e-5)) * .5 + .5, 0.), 3.);
  return mix(uHazeA, uHazeB, t);
}
// The sky behind everything. Haze fades into exactly this, so nothing far away has an edge it should not have.
vec3 backdrop(vec3 d) {
  float h = max(d.z, 0.);
  vec3 c = mix(mix(hazeCol(d), uMid, smoothstep(.0, .30, h)), uTop, smoothstep(.12, .78, h));
  c = mix(c, uHazeB * 1.06, .55 * pow(max(dot(d, uSun), 0.), 26.));
  if (uHalo.w > 0.) {
    float a = acos(clamp(dot(d, uHalo.xyz), -1., 1.));
    c = mix(c, uDawn / uExp, uHalo.w * exp(-a * a * 7.5));
  }
  return c;
}
vec3 haze(vec3 c, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v);
  float f = max(d - uHaze.x, 0.) * uHaze.y;
  // blue is scattered out first, so half-hazed things glow warm instead of going grey-green
  return mix(backdrop(v / d), c, exp(-f * f * vec3(1.32, 1., .74)));
}

// Khronos PBR Neutral, identical to the Blender view transform used for the bakes.
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  c -= x < .08 ? x - 6.25 * x * x : .04;
  float p = max(c.r, max(c.g, c.b));
  if (p < .76) return c;
  float n = 1. - .0576 / (p + .24 - .76);
  c *= n / p;
  return mix(c, vec3(n), 1. - 1. / (.15 * (p - n) + 1.));
}
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
vec3 encode(vec3 c) {
  c = neutral(max(c * uExp, 0.));
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(.41666)) - .055, step(.0031308, c));
  return c + (grain() - .5) / 255.;
}
// Alpha carries the blur of the lens: .5 sharp, 1 far behind the focus, 0 far in front of it.
float lens() { return clamp(.5 + .5 * uLens.y * (1. - uLens.x * gl_FragCoord.w), 0., 1.); }
`;

export const VERT = /* glsl */ `
in vec3 position;
in vec3 normal;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
out vec3 vWP;
out vec3 vN;
`;
