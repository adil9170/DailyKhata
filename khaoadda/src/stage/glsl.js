// Shared GLSL. The heavy light transport (soft shadows, bounce light, glow through
// bread) is path traced in Blender Cycles and stored as light maps for two times of
// day per dish. The GPU multiplies it with colour, adds the moving reflections, haze
// and the same tone curve Blender used.

export const COMMON = /* glsl */ `
precision highp float;
precision highp sampler2D;

uniform vec3 cameraPosition;
uniform vec3 uSun;      // towards the sun
uniform vec3 uSunC;     // sun colour x irradiance
uniform vec3 uZen;      // sky overhead
uniform vec3 uHor;      // sky at the horizon
uniform vec3 uTableL;   // light on open counter
uniform vec3 uHazeA;    // haze away from the sun
uniform vec3 uHazeB;    // haze towards the sun
uniform vec3 uMid;      // sky above the haze
uniform vec3 uTop;      // sky overhead, as seen
uniform vec2 uHaze;     // start, density
uniform vec3 uExp;
uniform float uTime;

const vec3 COUNTER = vec3(.880, .774, .631);

float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 toLin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

vec3 skyAmb(vec3 d) { return mix(uHor, uZen, clamp((d.z + .3) / 1.3, 0., 1.)); }

// What a surface of a given roughness sees in direction R: sky, counter and a hazy sun.
vec3 env(vec3 R, float rough) {
  float s = .10 + rough * .55;
  vec3 c = mix(uTableL * COUNTER, skyAmb(R), smoothstep(-s, s, R.z));
  float a = rough * rough;
  float k = 1. / (.0046 + 2. * a * a);
  return c + uSunC * (k * .1592) * exp(k * (dot(R, uSun) - 1.));
}
float fresnel(float nv, float f0, float rough) {
  float x = 1. - nv, x2 = x * x;
  return f0 + (max(1. - rough, f0) - f0) * x2 * x2 * x;
}

vec3 hazeCol(vec3 d) {
  float t = pow(max(dot(normalize(d.xy + 1e-5), normalize(uSun.xy + 1e-5)) * .5 + .5, 0.), 3.);
  return mix(uHazeA, uHazeB, t);
}
vec3 haze(vec3 c, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v);
  float f = max(d - uHaze.x, 0.) * uHaze.y;
  // blue is scattered out first, so half-hazed things glow warm instead of going grey-green
  return mix(hazeCol(v / d), c, exp(-f * f * vec3(1.32, 1., .74)));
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
vec3 encode(vec3 c) {
  c = neutral(max(c * uExp, 0.));
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(.41666)) - .055, step(.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  return c + (n - .5) / 255.;
}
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
