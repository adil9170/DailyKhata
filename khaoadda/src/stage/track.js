// Camera choreography maths. Every channel runs through a monotone quintic spline: speed and
// acceleration are continuous, so no move ever starts or stops with a jolt, and it never overshoots a composition.

export class Track {
  /** keys: [{ s, v: [numbers], hold?, pass? }] sorted by s. hold = come to rest here, pass = be at your fastest here. */
  constructor(keys) {
    this.s = keys.map((k) => k.s);
    this.v = keys.map((k) => k.v);
    const n = keys.length;
    const dims = keys[0].v.length;
    this.m = keys.map(() => new Array(dims).fill(0));
    for (let c = 0; c < dims; c++) {
      const slope = [];
      for (let i = 0; i < n - 1; i++) slope.push((this.v[i + 1][c] - this.v[i][c]) / (this.s[i + 1] - this.s[i]));
      for (let i = 1; i < n - 1; i++) {
        const a = slope[i - 1];
        const b = slope[i];
        if (a * b <= 0 || keys[i].hold) continue;
        const h0 = this.s[i] - this.s[i - 1];
        const h1 = this.s[i + 1] - this.s[i];
        this.m[i][c] = (keys[i].pass ?? 1) * (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
      }
      if (keys[0].free) this.m[0][c] = slope[0];
      if (keys[n - 1].free) this.m[n - 1][c] = slope[n - 2];
    }
    this.out = new Array(dims).fill(0);
  }

  at(s) {
    const { out } = this;
    const S = this.s;
    const n = S.length;
    if (s <= S[0]) return copy(out, this.v[0]);
    if (s >= S[n - 1]) return copy(out, this.v[n - 1]);
    let i = 0;
    while (s > S[i + 1]) i++;
    const h = S[i + 1] - S[i];
    const t = (s - S[i]) / h;
    const t3 = t * t * t;
    const c = t3 * (10 - 15 * t + 6 * t * t);
    const a = 1 - c;
    const b = t - t3 * (6 - 8 * t + 3 * t * t);
    const d = t3 * (7 * t - 4 - 3 * t * t);
    for (let k = 0; k < out.length; k++) {
      out[k] = a * this.v[i][k] + b * h * this.m[i][k] + c * this.v[i + 1][k] + d * h * this.m[i + 1][k];
    }
    return out;
  }
}

function copy(out, v) {
  for (let i = 0; i < out.length; i++) out[i] = v[i];
  return out;
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

/** Frame-rate independent approach to a target. */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
