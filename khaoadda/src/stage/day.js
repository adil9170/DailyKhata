// The light of one day at the counter, 6 AM to 6 PM. Same table the Blender bakes use
// (blender/world.py), so real-time reflections always agree with the baked light.
import { Color, Vector3 } from 'three';

const hex = (h) => { const c = new Color(h); return [c.r, c.g, c.b]; }; // linear
const D = Math.PI / 180;

//  hour  azimuth  elevation  sun     power  zenith     horizon    ambient
const KEYS = [
  [6.0, -14, 6, '#ff9445', 1.56, '#5d4460', '#ff9a52', 0.33],
  [7.0, -58, 26, '#ffd09a', 2.4, '#dccfd8', '#ffdcb4', 0.516],
  [9.3, -42, 41, '#ffe7ca', 2.22, '#e9e8ec', '#ffefdc', 0.576],
  [10.3, -28, 47, '#ffeedb', 2.1, '#ecf0f4', '#fff2e2', 0.6],
  [12.0, -8, 58, '#fff6ea', 1.98, '#edf2f8', '#fff5e8', 0.624],
  [12.8, 8, 62, '#fff6ea', 1.98, '#edf2f8', '#fff4e6', 0.624],
  [15.0, 38, 48, '#ffeed6', 2.16, '#eae9ee', '#ffecd4', 0.576],
  [17.0, 60, 22, '#ffc288', 2.4, '#c9b2c0', '#ffc88e', 0.432],
  [18.2, 72, 6, '#ff8340', 1.56, '#564061', '#ec7f4b', 0.264],
].map(([h, az, el, sun, power, zen, hor, amb]) => ({ h, az, el, sun: hex(sun), power, zen: hex(zen), hor: hex(hor), amb }));

// What the eye should see in the distance at each hour. Written as screen colours, then
// pushed back through the tone curve so they land exactly.
//  hour  haze     haze sunward  mid sky    high sky   exposure
const AIR = [
  [5.4, '#a98593', '#d79b8c', '#97809a', '#645f84', 0.8],
  [6.0, '#f3bd90', '#ffd896', '#f2b48f', '#bb9db6', 1.0],
  [6.8, '#f2d6b6', '#ffe3b4', '#efcdb6', '#c9b6c8', 1.85],
  [8.0, '#f1e1cb', '#f9ead2', '#e9ddd6', '#ccd0de', 1.26],
  [9.5, '#f3e7d6', '#f8eddd', '#e7e6e8', '#c4d1e4', 1.08],
  [12.8, '#f4e9da', '#f8efe1', '#e6eaf0', '#bdcfe6', 1.03],
  [15.0, '#f4e5cf', '#fbead0', '#e9e3e2', '#c0cce0', 1.07],
  [17.0, '#ebc096', '#ffd28c', '#ebb18a', '#a69bbd', 1.45],
  [18.2, '#8f566c', '#f08f52', '#a5647e', '#453d69', 3.2],
];

const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Inverse of the Khronos neutral curve in glsl.js. */
export function untone([r, g, b]) {
  let c = [r, g, b];
  const n = Math.max(...c);
  if (n > 0.76) {
    const p = 0.0576 / (1 - Math.min(n, 0.985)) - 0.24 + 0.76;
    const d = 1 - 1 / (0.15 * (p - n) + 1);
    c = c.map((v) => (((v - d * n) / (1 - d)) * p) / n);
  }
  const m = Math.max(Math.min(...c), 0);
  const o = m < 0.04 ? Math.sqrt(m / 6.25) - m : 0.04;
  return c.map((v) => Math.max(0, v + o));
}
const air = AIR.map(([h, a, b, m, t, e]) => ({ h, a: untone(hex(a)), b: untone(hex(b)), m: untone(hex(m)), t: untone(hex(t)), e }));

/** Light received by open counter, measured by the bakes at these hours. */
const counter = [];
export function measured(hour, rgb) {
  if (counter.some((k) => k.h === hour)) return;
  counter.push({ h: hour, rgb });
  counter.sort((a, b) => a.h - b.h);
}
export function counterLight(h, out) {
  if (!counter.length) return out.set(0.85, 0.72, 0.6);
  let i = counter.findIndex((k) => k.h > h);
  if (i < 0) i = counter.length;
  const a = counter[Math.max(0, i - 1)];
  const b = counter[Math.min(counter.length - 1, i)];
  const t = a === b ? 0 : Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
  return out.set(...mix3(a.rgb, b.rgb, t));
}

export function daylight(h, world) {
  let i = KEYS.findIndex((k) => k.h > h);
  if (i < 0) i = KEYS.length - 1;
  const a = KEYS[Math.max(0, i - 1)];
  const b = KEYS[i];
  const t = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h || 1)));
  const az = mix(a.az, b.az, t) * D;
  const el = mix(a.el, b.el, t) * D;
  const amb = mix(a.amb, b.amb, t);
  const power = mix(a.power, b.power, t);
  world.uSun.value.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
  world.uSunC.value.set(...mix3(a.sun, b.sun, t)).multiplyScalar(power);
  world.uZen.value.set(...mix3(a.zen, b.zen, t)).multiplyScalar(amb);
  world.uHor.value.set(...mix3(a.hor, b.hor, t)).multiplyScalar(amb);
  counterLight(h, world.uTableL.value);

  i = air.findIndex((k) => k.h > h);
  if (i < 0) i = air.length - 1;
  const p = air[Math.max(0, i - 1)];
  const q = air[i];
  const s = Math.min(1, Math.max(0, (h - p.h) / (q.h - p.h || 1)));
  // a photographer half-corrects warm light: keep the mood, keep whites believable
  const L = world.uTableL.value;
  const m = 0.2126 * L.x + 0.7152 * L.y + 0.0722 * L.z;
  const e = mix(p.e, q.e, s) * (world.gain ?? 1);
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
  uTableL: { value: new Vector3(0.85, 0.72, 0.6) },
  uHazeA: { value: new Vector3(0.9, 0.8, 0.7) },
  uHazeB: { value: new Vector3(1, 0.85, 0.7) },
  uMid: { value: new Vector3(0.9, 0.8, 0.7) },
  uTop: { value: new Vector3(0.7, 0.75, 0.85) },
  uHaze: { value: { x: 14, y: 0.03, isVector2: true } },
  uExp: { value: new Vector3(1, 1, 1) },
  uTime: { value: 0 },
});
