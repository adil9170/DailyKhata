// One take. Up from the awning, back over the rail yard into the evening sun, down along the tracks and straight through the name of the place,
// a turn over the roofs, and home to the orange counter. Each key: when, where (metres), compass direction, tilt, lens, roll.
import { place } from './shop.js';

const at = (a, b, z) => place(a, b, z);
const aim = (p, t) => { const d = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; return [(Math.atan2(d[0], d[1]) * 180) / Math.PI, (Math.atan2(d[2], Math.hypot(d[0], d[1])) * 180) / Math.PI]; };
/** a key that looks at something; turn = how many full circles have been flown already */
const see = (u, p, t, fov, roll = 0, turn = 0) => { const [az, el] = aim(p, t); return [u, ...p, az + (az < -90 ? 360 : 0) + turn * 360, el, fov, roll]; };

/** The word: middle of its foot, the way it faces, height of one em. */
export const WORD = { wide: [-66, -140, 0, 52, 88], tall: [-65, -140.7, 0, 52, 78] };

const SHOP = at(-3.5, 3, 3);
const KEYS = {
  wide: [
    [0.00, ...at(-5.0, 3.9, 5.4), 208, -90, 40, 0],
    [0.45, ...at(-6.4, 3.6, 24), 212, -90, 40, 0],
    [1.00, ...at(-13, -1, 104), 222, -88, 40, 0],
    [1.30, ...at(4, -6, 122), 227, -76, 41, 0],
    [1.75, 136, 168, 140, 224, -30, 42, 0],
    [2.15, 196, 244, 120, 221, -7.2, 35, 0],
    [2.75, 172, 214, 108, 221, -7.0, 35, 0],
    [3.20, 84, 74, 62, 222, -10, 42, 0],
    [3.52, 6, -84, 31, 224, -4, 50, 0],
    [3.76, -57, -146, 25, 230, -1, 56, 0],
    [4.05, -122, -204, 33, 240, -3, 52, 7],
    [4.40, -196, -206, 46, 300, -7, 48, 12],
    [4.75, -196, -146, 42, 372, -8, 44, 7],
    see(5.20, at(-88, 4, 19), SHOP, 38, 1, 1),
    see(5.65, at(-41, 5.6, 6.8), at(-3.5, 4.8, 4.6), 38, 0, 1),
    // down to where people stand: the counter on the right, the street runs off on the left
    see(6.16, at(-22.4, 5.0, 2.9), at(-1.4, 8.3, 4.0), 46, 0, 1),
    see(6.66, at(-19.4, 5.0, 2.4), at(-1, 8.6, 4.0), 48, 0, 1),
    // and up with the last light
    see(6.98, at(-25.5, 5.4, 5.6), at(-1, 6.4, 6.0), 50, 0, 1),
    see(7.30, at(-35.5, 6.4, 13.2), at(-0.5, 4.6, 10.0), 53, 0, 1),
    see(7.60, at(-41, 7.2, 18.5), at(0, 3.9, 13.0), 55, 0, 1),
  ],
  tall: [
    [0.00, ...at(-5.0, 3.9, 5.4), 208, -90, 44, 0],
    [0.45, ...at(-6.4, 3.4, 24), 212, -90, 46, 0],
    [1.00, ...at(-13, -1, 104), 222, -88, 48, 0],
    [1.30, ...at(4, -6, 122), 227, -76, 50, 0],
    [1.75, 136, 168, 150, 219, -30, 56, 0],
    [2.15, 196, 244, 132, 214.6, -10, 54, 0],
    [2.75, 176, 219, 119, 214.6, -9.5, 54, 0],
    [3.20, 84, 74, 68, 215.5, -10, 56, 0],
    [3.52, 6, -84, 33, 224, -4, 60, 0],
    [3.76, -57, -146, 25, 230, -1, 64, 0],
    [4.05, -122, -204, 33, 240, -3, 62, 5],
    [4.40, -196, -206, 48, 300, -8, 60, 9],
    [4.75, -196, -146, 44, 372, -9, 58, 5],
    see(5.20, at(-88, 4, 22), SHOP, 50, 1, 1),
    see(5.65, at(-44, 5.6, 8.4), at(-3.5, 3.6, 5.2), 50, 0, 1),
    see(6.16, at(-24.5, 4.6, 3.2), at(-2, 3.2, 0.2), 53, 0, 1),
    see(6.66, at(-21.5, 4.5, 2.5), at(-2, 3.2, -0.2), 54, 0, 1),
    see(6.98, at(-24.5, 4.9, 5.4), at(-2, 3.4, 4.0), 55, 0, 1),
    see(7.30, at(-31, 5.8, 11.6), at(-2.5, 3.8, 9.4), 57, 0, 1),
    see(7.60, at(-35, 6.4, 16.0), at(-3, 4.0, 12.6), 58, 0, 1),
  ],
};


/** Smooth through every key, whatever the time between them. */
export function flight(u, wide = true, out = {}) {
  const K = wide ? KEYS.wide : KEYS.tall; const n = K.length; let i = 0; while (i < n - 2 && u > K[i + 1][0]) i++;
  const A = K[Math.max(0, i - 1)]; const B = K[i]; const C = K[i + 1]; const E = K[Math.min(n - 1, i + 2)]; const h = C[0] - B[0]; const t = Math.min(1, Math.max(0, (u - B[0]) / h)); const v = [];
  for (let k = 1; k < 8; k++) {
    const slope = (p, q, r) => { const a = (q[k] - p[k]) / (q[0] - p[0] || 1); const b = (r[k] - q[k]) / (r[0] - q[0] || 1); return p === q || q === r ? 0 : (a * (r[0] - q[0]) + b * (q[0] - p[0])) / (r[0] - p[0]); };
    const m0 = i === 0 ? 0 : slope(A, B, C); const m1 = i === n - 2 ? 0 : slope(B, C, E); const t2 = t * t; const t3 = t2 * t;
    v.push(B[k] * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + C[k] * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2));
  }
  const [x, y, z, az, el, fov, roll] = v; const D = Math.PI / 180; const ca = Math.cos(az * D); const sa = Math.sin(az * D); const ce = Math.cos(el * D); const se = Math.sin(el * D); const cr = Math.cos(roll * D); const sr = Math.sin(roll * D);
  const f = [sa * ce, ca * ce, se]; const r = [ca, -sa, 0]; const w = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  out.pos = [x, y, z]; out.fov = fov; out.dir = f; out.right = r.map((q, j) => q * cr - w[j] * sr); out.up = w.map((q, j) => q * cr + r[j] * sr); return out;
}
export const LAST = KEYS.wide.at(-1)[0];

const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How far the word has come up, and how late it is. */
export const word = (u) => (u > 3.96 ? 0 : ease(1.02, 1.62, u));
export const late = (u) => ease(6.55, 7.35, u);
/** How much of the afternoon is left. */
export const early = (u) => 1 - ease(0.7, 2.05, u);

/** Points a three.js camera along the path. */
export function steer(camera, u, wide) {
  const { pos, dir, right, up, fov } = flight(u, wide); camera.position.set(...pos); camera.matrix.set(right[0], up[0], -dir[0], pos[0], right[1], up[1], -dir[1], pos[1], right[2], up[2], -dir[2], pos[2], 0, 0, 0, 1);
  camera.matrix.decompose(camera.position, camera.quaternion, camera.scale); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return camera;
}
