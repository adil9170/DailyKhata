// The light of one day at the counter, 6 AM to sunset. The same table drives the Blender bakes
// (blender/set2.py), so real-time reflections always agree with the baked light.
import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector2, Vector3, Vector4 } from 'three';
import measured from './light.json';

const hex = (h) => { const c = new Color(h); return [c.r, c.g, c.b]; }; // linear
const D = Math.PI / 180;

//  hour  azimuth  elevation  sun     power  zenith     horizon    ambient  shop front
const KEYS = [
  [6.0, -14, 6, '#ff9445', 1.56, '#5d4460', '#ff9a52', 0.33, 0.06],
  [7.0, -60, 25, '#ffcf98', 2.9, '#dccfd8', '#ffdcb4', 0.47, 0.36],
  [8.1, -54, 33, '#ffe2bd', 3.1, '#e6e6ec', '#ffeed8', 0.5, 0.56],
  [9.2, -48, 39, '#ffeacf', 3.1, '#e9edf4', '#fff2e2', 0.5, 0.6],
  [10.9, -37, 46, '#fff0dc', 3.0, '#ebeff6', '#fff4e6', 0.52, 0.62],
  [12.0, -20, 51, '#fff4e6', 2.9, '#ecf1f8', '#fff5e8', 0.53, 0.62],
  [13.3, 40, 47, '#fff3e3', 2.95, '#eff1f5', '#fff5e8', 0.54, 0.7],
  [14.6, 52, 42, '#ffecd2', 3.0, '#ecedf2', '#fff0dc', 0.52, 0.66],
  [17.0, 60, 22, '#ffc288', 2.7, '#c9b2c0', '#ffc88e', 0.41, 0.28],
  [18.2, 72, 6, '#ff8340', 1.6, '#564061', '#ec7f4b', 0.264, 0.06],
].map(([h, az, el, sun, power, zen, hor, amb, front]) => ({ h, az, el, sun: hex(sun), power, zen: hex(zen), hor: hex(hor), amb, front }));

// What the eye should see in the distance at each hour. Written as screen colours, then pushed
// back through the tone curve so they land exactly. The last column is how bright open counter
// is meant to look: 1 is a white card in full light.
//  hour  haze     haze sunward  mid sky    high sky   counter
const AIR = [
  [5.4, '#a98593', '#d79b8c', '#97809a', '#645f84', 0.08],
  [6.0, '#f4bd8b', '#ffd996', '#f3b48c', '#b999b4', 0.10],
  [6.4, '#f5cba2', '#ffdfa6', '#f2c3a2', '#c3abc0', 0.40],
  [6.8, '#f4dabc', '#ffe6bd', '#f1d2bb', '#cbbbca', 0.76],
  [7.5, '#f3e0c8', '#fbe8cb', '#ecdbd0', '#cdc9d8', 0.94],
  [8.1, '#f3e4cf', '#f9ead2', '#e9dfd9', '#ccd2e0', 1.0],
  [9.5, '#f3e7d6', '#f8eddd', '#e7e6e8', '#c4d1e4', 1.0],
  [12.8, '#f4e9da', '#f8efe1', '#e6eaf0', '#bdcfe6', 1.0],
  [14.6, '#f4e6d1', '#fbebd3', '#e9e4e4', '#c0cce0', 1.0],
  [16.4, '#f0cda8', '#ffdca3', '#eec3a4', '#b2abc8', 0.82],
  [17.0, '#ebc096', '#ffd28c', '#ebb18a', '#a69bbd', 0.70],
  [17.6, '#cc9281', '#fbb26c', '#cb8a83', '#7c6d97', 0.52],
  [18.2, '#8f566c', '#f08f52', '#a5647e', '#453d69', 0.36],
];

const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Inverse of the Khronos neutral curve in glsl.js. */
export function untone([r, g, b]) {
  let c = [r, g, b];
  const n = Math.max(...c);
  if (n > 0.76) {
    const p = 0.0576 / (1 - Math.min(n, 0.93)) - 0.24 + 0.76; // brighter than this and a colour would swamp whatever it is mixed with
    const d = 1 - 1 / (0.15 * (p - n) + 1);
    c = c.map((v) => (((v - d * n) / (1 - d)) * p) / n);
  }
  const m = Math.max(Math.min(...c), 0);
  const o = m < 0.04 ? Math.sqrt(m / 6.25) - m : 0.04;
  return c.map((v) => Math.max(0, v + o));
}
const air = AIR.map(([h, a, b, m, t, e]) => ({ h, a: untone(hex(a)), b: untone(hex(b)), m: untone(hex(m)), t: untone(hex(t)), e }));

/** The two rows of a table around hour h, and how far between them. */
function between(table, h) {
  let i = table.findIndex((k) => k.h > h);
  if (i < 0) i = table.length - 1;
  const a = table[Math.max(0, i - 1)];
  const b = table[i];
  return [a, b, a === b ? 0 : Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)))];
}

/** Light received by open counter, measured in Blender. */
const open = measured.hours.map((h, i) => ({ h, rgb: measured.base[i] }));
export function counterLight(h, out) {
  const [a, b, t] = between(open, h);
  return out.set(...mix3(a.rgb, b.rgb, t));
}

/** Sky light along the profile of the low wall (across) for the hours of the day (down). */
export function wallTable() {
  const { wall, s, wallHours } = measured;
  const w = 64;
  const data = new Uint16Array(w * wall.length * 4);
  wall.forEach((row, j) => {
    for (let i = 0; i < w; i++) {
      const q = i / (w - 1);
      let k = s.findIndex((v) => v >= q);
      k = Math.max(1, k < 0 ? s.length - 1 : k);
      const t = Math.min(1, Math.max(0, (q - s[k - 1]) / (s[k] - s[k - 1])));
      for (let c = 0; c < 3; c++) data[(j * w + i) * 4 + c] = DataUtils.toHalfFloat(mix(row[(k - 1) * 3 + c], row[k * 3 + c], t));
      data[(j * w + i) * 4 + 3] = DataUtils.toHalfFloat(1);
    }
  });
  const t = new DataTexture(data, w, wall.length, RGBAFormat, HalfFloatType);
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  const rows = wallHours.map((h, i) => ({ h, i }));
  return { texture: t, row: (h) => { const [a, b, k] = between(rows, h); return (mix(a.i, b.i, k) + 0.5) / rows.length; } };
}

export function daylight(h, world) {
  const [a, b, t] = between(KEYS, h);
  const az = mix(a.az, b.az, t) * D;
  const el = mix(a.el, b.el, t) * D;
  const amb = mix(a.amb, b.amb, t);
  const hor = mix3(a.hor, b.hor, t);
  world.uSun.value.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
  world.uSunC.value.set(...mix3(a.sun, b.sun, t)).multiplyScalar(mix(a.power, b.power, t));
  world.uZen.value.set(...mix3(a.zen, b.zen, t)).multiplyScalar(amb);
  world.uHor.value.set(...hor).multiplyScalar(amb);
  world.uFront.value.set(...hor.map((v) => v * 0.5 + 0.5)).multiplyScalar(mix(a.front, b.front, t) * 0.52);
  counterLight(h, world.uTableL.value);

  const [p, q, s] = between(air, h);
  // a photographer half-corrects warm light: keep the mood, keep whites believable
  const L = world.uTableL.value;
  const m = 0.2126 * L.x + 0.7152 * L.y + 0.0722 * L.z;
  const e = (mix(p.e, q.e, s) / (m * 0.815)) * (world.gain ?? 1);
  const E = world.uExp.value.set(e * (m / L.x) ** 0.32, e * (m / L.y) ** 0.32, e * (m / L.z) ** 0.32);
  // distance colours are final: cancel the exposure the shader applies to everything
  world.uHazeA.value.set(...mix3(p.a, q.a, s)).divide(E);
  world.uHazeB.value.set(...mix3(p.b, q.b, s)).divide(E);
  world.uMid.value.set(...mix3(p.m, q.m, s)).divide(E);
  world.uTop.value.set(...mix3(p.t, q.t, s)).divide(E);
}

export const newWorld = () => ({
  uSun: { value: new Vector3(0, 0, 1) },
  uSunC: { value: new Vector3(2, 2, 2) },
  uZen: { value: new Vector3(0.5, 0.5, 0.5) },
  uHor: { value: new Vector3(0.6, 0.55, 0.5) },
  uFront: { value: new Vector3() },
  uTableL: { value: new Vector3(0.85, 0.72, 0.6) },
  uHazeA: { value: new Vector3(0.9, 0.8, 0.7) },
  uHazeB: { value: new Vector3(1, 0.85, 0.7) },
  uMid: { value: new Vector3(0.9, 0.8, 0.7) },
  uTop: { value: new Vector3(0.7, 0.75, 0.85) },
  uHalo: { value: new Vector4(0, 1, 0, 0) },
  uDawn: { value: new Vector3(1.22, 1.03, 0.62) },
  uHaze: { value: new Vector2(14, 0.03) },
  uLens: { value: new Vector2(8, 0) },
  uExp: { value: new Vector3(1, 1, 1) },
  uTime: { value: 0 },
});
