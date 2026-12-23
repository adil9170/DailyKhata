/* Evening clouds, all the way round the horizon: a layer of altocumulus with a few high veils, marched through and lit by a sun just over the horizon.
   out: float rgb per pixel = how much cloud, how much sun it catches, how much sky light. cc -O3 -march=native -ffast-math -fopenmp clouds.c -lm -o clouds; ./clouds w h out.f32 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
typedef struct { float x, y, z; } V;
static inline uint32_t hs(int x, int y, int z) { uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static inline float gr(uint32_t h, float x, float y, float z) { h &= 15; float u = h < 8 ? x : y, v = h < 4 ? y : (h == 12 || h == 14) ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
static float pn(float x, float y, float z) {
  int X = (int)floorf(x), Y = (int)floorf(y), Z = (int)floorf(z); x -= X; y -= Y; z -= Z; float u = x*x*x*(x*(x*6-15)+10), v = y*y*y*(y*(y*6-15)+10), w = z*z*z*(z*(z*6-15)+10);
#define L(a, b, t) ((a) + (t) * ((b) - (a)))
  return L(L(L(gr(hs(X,Y,Z),x,y,z), gr(hs(X+1,Y,Z),x-1,y,z), u), L(gr(hs(X,Y+1,Z),x,y-1,z), gr(hs(X+1,Y+1,Z),x-1,y-1,z), u), v), L(L(gr(hs(X,Y,Z+1),x,y,z-1), gr(hs(X+1,Y,Z+1),x-1,y,z-1), u), L(gr(hs(X,Y+1,Z+1),x,y-1,z-1), gr(hs(X+1,Y+1,Z+1),x-1,y-1,z-1), u), v), w); }
static float wo(float x, float y) { /* cells: the grain of altocumulus */ int X = (int)floorf(x), Y = (int)floorf(y); float m = 9; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { uint32_t h = hs(X + i, Y + j, 7); float a = X + i + (h & 1023) / 1023.f - x, b = Y + j + ((h >> 10) & 1023) / 1023.f - y, d = a * a + b * b; if (d < m) m = d; } return 1 - fminf(1, sqrtf(m)); }
static float fb(float x, float y, float z, int n) { float a = 0, w = .5f; for (int i = 0; i < n; i++) { a += w * pn(x, y, z); float t = x * 1.63f + y * 1.18f; y = y * 1.63f - x * 1.18f; x = t + 3.7f; z = z * 2.03f + 1.9f; w *= .5f; } return a; }
static inline float ss(float a, float b, float t) { t = (t - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
#define LO 3.6f
#define HI 4.05f
/* kilometres. Bands run north-north-west to south-south-east, so they fan out from the sunset */
static float den(V p, int o) {
  float t = (p.z - LO) / (HI - LO); if (t <= 0 || t >= 1) return 0;
  float ax = p.x * .36f + p.y * .93f, ay = -p.x * .93f + p.y * .36f; float wx = fb(p.x * .11f, p.y * .11f, 3, 3), wy = fb(p.x * .11f + 9, p.y * .11f, 5, 3); ax += wx * 3.2f; ay += wy * 3.2f;
  float cover = fb(ax * .040f + 7.3f, ay * .085f + 4.2f, .5f, 4) * 1.05f - .035f; float band = .5f + .5f * sinf(ay * 2.1f + wx * 9); float cell = wo(ax * .95f, ay * 1.5f) * .58f + wo(ax * 2.1f + 4, ay * 3.2f) * .42f;
  float base = cover * 1.5f + (cell - .56f) * .74f + (band - .5f) * .26f; float shape = ss(0, .16f, t) * (1 - ss(.30f + .5f * cell, 1.f, t)); float d = base - (1 - shape) * .55f; if (d < -.35f) return 0;
  d += fb(p.x * 2.9f, p.y * 2.9f, p.z * 4.1f, o) * .50f; return d > 0 ? fminf(d * 1.8f, 1) : 0; }
int main(int c, char **v) {
  int W = atoi(v[1]), H = atoi(v[2]); float *o = calloc((size_t)W * H * 3, 4); const float D = .017453293f, SA = 240 * D, SE = 8.5f * D; V S = { sinf(SA) * cosf(SE), cosf(SA) * cosf(SE), sinf(SE) };
#pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    float e = (j + .5f) / H; e = e * e * 52 * D + .0025f; float a = (i + .5f) / W * 6.2831853f; V d = { sinf(a) * cosf(e), cosf(a) * cosf(e), sinf(e) }; const float R = 6371; float sb = R * d.z;
    float t0 = sqrtf(sb * sb + 2 * R * LO + LO * LO) - sb, t1 = sqrtf(sb * sb + 2 * R * HI + HI * HI) - sb; if (t0 > 150) t0 = 150; int n = 44; float st = (t1 - t0) / n; if (st > .9f) { st = .9f; } float T = 1, lit = 0, amb = 0, mu = d.x * S.x + d.y * S.y + d.z * S.z; float jit = (hs(i, j, 1) & 1023) / 1023.f;
    for (int k = 0; k < n && T > .02f; k++) {
      float t = t0 + (k + jit) * st; V p = { d.x * t, d.y * t, d.z * t }; p.z = sqrtf(p.x * p.x + p.y * p.y + (p.z + R) * (p.z + R)) - R; float q = den(p, st > .3f ? 3 : 5); if (q <= 0) continue;
      float s = 0, l = .04f; V r = p; for (int m = 0; m < 6; m++) { r.x += S.x * l; r.y += S.y * l; r.z += S.z * l * 1.0f; s += den(r, 3) * l; l *= 1.7f; }
      float ext = q * 6.0f, tr = expf(-ext * st), sun = expf(-s * 5.f) * .62f + expf(-s * 1.0f) * .38f; float up = ss(LO, HI, p.z); lit += T * (1 - tr) * sun; amb += T * (1 - tr) * (.55f + .45f * up); T *= tr; }
    { float far = expf(-t0 / 62.f); lit *= far; amb *= far; T = 1 - (1 - T) * far; }   /* the farthest dissolve in the haze */
    /* a high thin veil above */
    float th = 9.f / fmaxf(d.z, .02f); if (th < 220) { float x = d.x * th, y = d.y * th; float f = fb(x * .035f + y * .010f, y * .16f - x * .05f, 8, 6) + .42f * fb(x * .012f, y * .012f, 2, 3); float q = ss(.0f, .62f, f) * .40f; lit += T * q * .92f; amb += T * q * .9f; T *= 1 - q; }
    float A = 1 - T; float *z = o + ((size_t)j * W + i) * 3; z[0] = A; z[1] = A > 1e-3 ? lit / A : .6f; z[2] = A > 1e-3 ? amb / A : .6f; (void)mu; }
  FILE *f = fopen(v[3], "wb"); fwrite(o, 4, (size_t)W * H * 3, f); fclose(f); return 0; }
