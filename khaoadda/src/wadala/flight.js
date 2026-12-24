// One take. Up from the awning, back over the rail yard into the evening sun, down along the tracks and straight through the name of the place,
// a turn over the roofs, and home to the orange counter. Each key: when, where (metres), compass direction, tilt, lens, roll.
import { place } from './shop.js';

const at = (a, b, z) => place(a, b, z);
const aim = (p, t) => { const d = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; return [(Math.atan2(d[0], d[1]) * 180) / Math.PI, (Math.atan2(d[2], Math.hypot(d[0], d[1])) * 180) / Math.PI]; };
/** a key that looks at something; turn = how many full circles have been flown already */
const see = (u, p, t, fov, roll = 0, turn = 0) => { const [az, el] = aim(p, t); return [u, ...p, az + (az < -90 ? 360 : 0) + turn * 360, el, fov, roll]; };

/** The word: middle of its foot, the way it faces, height of one em. It is LONG ems long. */
export const WORD = { wide: [-66, -140, 0, 52, 88], tall: [-65, -140.7, 0, 52, 78] };
const LONG = 2.74;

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
    see(5.62, at(-43, 7.6, 7.4), at(-3.5, 5.2, 4.4), 38, 0, 1),
    // down to where people stand: past the pillar of the monorail, the counter on the right, the street runs off on the left
    see(6.10, at(-21.6, 9.9, 2.45), at(-3.4, 6.35, 2.75), 43, 0, 1),
    see(6.64, at(-18.9, 9.1, 2.0), at(-3.4, 6.05, 2.65), 43, 0, 1),
    // and up with the last light
    see(6.98, at(-23.5, 6.2, 5.2), at(-1, 6.0, 5.4), 48, 0, 1),
    see(7.30, at(-41, 8.0, 12.5), at(0, 6.1, 13.7), 57, 0, 1),
    see(7.60, at(-56, 10.0, 17.0), at(4, 6.4, 15.6), 45, 0, 1),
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
    see(5.62, at(-45, 6.4, 9.0), at(-3.5, 3.6, 5.2), 50, 0, 1),
    see(6.10, at(-22.9, 6.5, 2.55), at(-3.4, 3.05, -0.5), 53, 0, 1),
    see(6.64, at(-21.3, 5.9, 2.3), at(-3.4, 3.05, -0.6), 53, 0, 1),
    see(6.98, at(-24.8, 5.7, 5.4), at(-2, 3.3, 3.2), 54, 0, 1),
    see(7.30, at(-41, 7.5, 12.5), at(0, 5.9, 14.1), 57, 0, 1),
    see(7.60, at(-56, 9.0, 18.0), at(4, 7.1, 14.3), 52, 0, 1),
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
export const late = (u) => ease(4.95, 5.95, u);
/** The evening photograph on the model (evening.js): it comes with the lamps, and stays behind when the drone climbs. */
export const picture = (u) => ease(5.70, 6.00, u) * (1 - ease(6.66, 6.92, u));
/** The lamps on the station's roof: put up while the drone is down in the street, switched on when it can see them. */
export const call = (u) => (u < 6.4 ? -1 : ease(7.0, 7.3, u));
/** The crows go home while the drone turns back over the roofs. */
export const crows = (u) => ease(4.58, 4.74, u) * (1 - ease(5.2, 5.4, u));
/** How much of the afternoon is left: all of it until the drone turns from the ground to the horizon, a third until it is through the word. */
export const early = (u) => 1 - 0.66 * ease(1.25, 2.3, u) - 0.34 * ease(3.7, 4.7, u);

/** How far down the page a point of the city is, in px, before anything is trimmed. */
export function level(u, wide, p, height) {
  const { pos, dir, up, fov } = flight(u, wide); const q = p.map((v, i) => v - pos[i]); const dot = (a) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2];
  return (1 - dot(up) / dot(dir) / Math.tan((fov * Math.PI) / 360)) * height * 0.5;
}
/** How far the ends of the word are from the middle of the page, as a share of half its width. */
function reach(u, wide, w, aspect) {
  const { pos, dir, right, fov } = flight(u, wide); const a = ((w[3] + 90) * Math.PI) / 180; const end = (k) => { const q = [w[0] + Math.sin(a) * k - pos[0], w[1] + Math.cos(a) * k - pos[1], w[4] / 2 - pos[2]]; const dot = (v) => v[0] * q[0] + v[1] * q[1] + v[2] * q[2]; return Math.abs(dot(right) / dot(dir)); };
  return Math.max(end((w[4] * LONG) / 2), end((-w[4] * LONG) / 2)) / Math.tan((fov * Math.PI) / 360) / aspect;
}
/** What must be seen whole in the shots that carry words: the name of the place; the shop from its sign to the feet of its guests; the lamps on the roof with the shop below. */
const NAME = (w) => [[w[0], w[1], w[4] * 0.66], [w[0], w[1], 0]];
const FIND = [at(-3.78, 3.2, 4.46), at(-8.3, 3.6, 0.1)];
const HOME = [at(8.5, 5.2, 24.6), at(-8.3, 3.6, 0.1)];
/**
 * Every screen leaves another strip between its words. The drone does not move for that; the picture is taken through a wider lens and slid up or down,
 * so everything keeps its perspective. Returns what to do at any moment of the flight: y on the page becomes g·y + c.
 */
export function trim(aspect, height, room, find, end = LAST) {
  const wide = aspect >= 1;
  const fit = (u, [t, b], from, to, most = 1) => {
    const T = level(u, wide, t, height); const B = level(u, wide, b, height); const need = (to - from) / (B - T); const g = Math.min(most, Math.max(0.64, need)); const low = from - g * T; const high = to - g * B;
    return { g, c: need < g ? low : Math.min(Math.max(((1 - g) * height) / 2, low), high) }; // if it still does not fit, the lower end goes behind the dock, never the upper one behind the words
  };
  const w = wide ? WORD.wide : WORD.tall; const whole = Math.min(1, 0.87 / reach(2.42, wide, w, aspect)); // on the longest phones the word would touch both edges
  /** the same picture, smaller about the middle of its subject: a squarer window would cut the shop off on the right */
  const part = (u, [t, b], g) => (g < 1 ? { g, c: ((1 - g) * (level(u, wide, t, height) + level(u, wide, b, height))) / 2 } : null);
  const stops = [
    [fit(2.42, NAME(w), room.place + 12, height - (wide ? 88 : 128), whole), 1.55, 2.1, 2.8, 3.25],
    [wide ? part(find, FIND, aspect / 1.5) : fit(find, FIND, room.head + 6, room.find - 12), 5.3, 6.0, 6.7, 7.15],
    [fit(end, HOME, room.bye + 14, wide ? height - 96 : room.facts - 14), 6.95, 7.55, 98, 99],
  ].filter(([f]) => f && (f.g < 1 || Math.abs(f.c) > 0.5));
  return (u) => stops.reduce((o, [f, a, b, c, d]) => { const k = ease(a, b, u) * (1 - ease(c, d, u)); o.g += (f.g - 1) * k; o.c += f.c * k; return o; }, { g: 1, c: 0 });
}

/** Points a three.js camera along the path. */
export function steer(camera, u, wide) {
  const { pos, dir, right, up, fov } = flight(u, wide); camera.position.set(...pos); camera.matrix.set(right[0], up[0], -dir[0], pos[0], right[1], up[1], -dir[1], pos[1], right[2], up[2], -dir[2], pos[2], 0, 0, 0, 1);
  camera.matrix.decompose(camera.position, camera.quaternion, camera.scale); camera.fov = fov;
  camera.near = Math.min(1.5, Math.max(0.4, pos[2] * 0.2)); // down in the street the ground begins right at our feet
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return camera;
}
