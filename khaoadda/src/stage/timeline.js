// The day, measured in screens of scroll. Everything on the page (camera, light, copy,
// clock) reads from this file, so picture and words can never drift apart.

import { clamp, mix } from './track.js';

/** Where each chapter rests. Links and the clock jump to these. */
export const BEATS = { hero: 0, reveal: 1.8, bhature: 3.95, puri: 5.95, rice: 7.95, find: 10.0, end: 11.9 };

/** The match cut: sun-coloured crust in the kadhai becomes the same crust on plate one. */
export const CUT = 2.95;
export const LENGTH = 11.9;

/** Copy: fade in from a to b, out from c to d. */
export const COPY = {
  hero: [-1, -0.5, 0.3, 0.68],
  reveal: [1.22, 1.55, 1.94, 2.2],
  bhature: [3.42, 3.76, 4.24, 4.52],
  puri: [5.42, 5.76, 6.24, 6.52],
  rice: [7.42, 7.76, 8.22, 8.5],
  find: [9.5, 9.86, 10.72, 11.0],
  end: [11.2, 11.62, 99, 100],
};

/** Hour of the day at each point of the scroll. */
export const HOURS = [
  [0, 6.0], [0.8, 6.1], [1.8, 6.7], [2.7, 6.85], [3.2, 7.45], [3.95, 8.1], [4.7, 9.1], [5.4, 10.2], [5.95, 10.9],
  [6.7, 11.9], [7.4, 12.75], [7.95, 13.3], [8.6, 14.4], [9.4, 16.4], [10.0, 17.0], [10.8, 17.45], [11.9, 18.0],
];

/** Haze: distance where it starts, density. */
export const HAZE = [
  [0, 3.6, 0.62], [0.55, 3.9, 0.5], [1.15, 9, 0.12], [1.8, 16, 0.05], [2.9, 16, 0.05], [4, 11, 0.05], [7, 11, 0.045],
  [8.4, 12, 0.045], [9.2, 11, 0.05], [9.9, 6.6, 0.095], [10.7, 5.3, 0.1], [11.2, 5.2, 0.088], [11.9, 5, 0.09],
];

/** Which dish sits in which place on the counter. */
export const PLACE = { k: -9, b: 0, p: 7.5, r: 15, c: [28.5, 3] };

const D = Math.PI / 180;

/**
 * Camera keys. `at` is what we look at; az/el/dist place the camera around it (az 0 = in front).
 * `size` is the width and height, in units, that must stay in view. Each layout then has its own
 * frame: w/h = share of the screen that box may fill, x/y = where its centre sits (-1..1).
 * One set of keys therefore composes itself for any screen, from a phone to an ultrawide.
 * `short` is where `tall` moves to when the phone, or what its browser leaves of it, is a short one.
 */
export function shots({ macro, shop }) {
  const [cx, cy] = PLACE.c;
  const k = PLACE.k;
  const oil = 1.3;
  return [
    // ---- before the cut: the kadhai
    { s: 0, at: [k, 0, oil + 0.60], az: 0, el: -4.2, dist: 3.96, size: [2.95, 2.2], wide: { w: 0.42, h: 0.68, x: 0, y: -0.27 }, tall: { w: 0.80, h: 0.36, x: 0, y: -0.20 } },
    { s: 0.62, at: [k, 0, oil + 0.60], az: 1.5, el: 1.5, dist: 3.9, size: [2.95, 2.2], wide: { w: 0.46, h: 0.76, x: 0.04, y: -0.16 }, tall: { w: 0.90, h: 0.4, x: 0, y: -0.04 } },
    { s: 1.42, at: [k + 0.05, -0.75, oil - 0.05], az: 7, el: 43, dist: 10.6, size: [7.9, 6.6], wide: { w: 0.55, h: 1.0, x: 0.475, y: -0.03 }, tall: { w: 1.02, h: 0.49, x: 0, y: 0.36 }, short: { w: 0.79, y: 0.44 } },
    { s: 2.12, at: [k + 0.05, -0.65, oil - 0.02], az: 3, el: 45, dist: 9.9, size: [7.4, 6.2], wide: { w: 0.55, h: 1.0, x: 0.465, y: -0.03 }, tall: { w: 1.04, h: 0.5, x: 0, y: 0.36 }, short: { w: 0.79, y: 0.44 } },
    { s: CUT, macro: 'a', hold: true },
    // ---- after the cut: the counter
    { s: CUT, macro: 'b', hold: true, cut: true },
    // each dish: arrive, rest beside its name, then lean in close before moving on
    { s: 3.72, at: [0, 0.1, 0.52], az: -9, el: 20.5, dist: 8.0, size: [4.5, 2.5], wide: { w: 0.58, h: 0.74, x: 0.34, y: -0.05 }, tall: { w: 1.06, h: 0.52, x: 0, y: 0.25 }, short: { w: 0.86, y: 0.43 } },
    { s: 4.26, at: [0.04, 0.1, 0.5], az: 2, el: 22.5, dist: 7.8, size: [4.4, 2.5], wide: { w: 0.59, h: 0.76, x: 0.34, y: -0.06 }, tall: { w: 1.06, h: 0.52, x: 0, y: 0.25 }, short: { w: 0.86, y: 0.43 } },
    // the chole, glossy, over the rim of the bowl
    { s: 4.76, at: [0.58, -0.6, 0.34], az: 14, el: 32, dist: 5.2, size: [1.9, 1.3], wide: { w: 0.6, h: 0.86, x: 0.08, y: 0.02 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    { s: 5.24, at: [3.9, 0.45, 0.5], az: 13, el: 27, dist: 9.4, size: [6.6, 3.0], wide: { w: 0.78, h: 0.8, x: 0.12, y: 0 }, tall: { w: 1.1, h: 0.5, x: 0, y: 0.14 } },
    { s: 5.72, at: [7.5, 0.1, 0.45], az: -1, el: 26, dist: 8.2, size: [4.5, 2.5], wide: { w: 0.58, h: 0.74, x: 0.34, y: -0.06 }, tall: { w: 1.06, h: 0.52, x: 0, y: 0.25 }, short: { w: 0.86, y: 0.43 } },
    { s: 6.26, at: [7.52, 0.1, 0.43], az: -5, el: 27, dist: 8.0, size: [4.4, 2.5], wide: { w: 0.59, h: 0.76, x: 0.34, y: -0.06 }, tall: { w: 1.06, h: 0.52, x: 0, y: 0.25 }, short: { w: 0.86, y: 0.43 } },
    // low, along the crust of the puri
    { s: 6.76, at: [7.34, -0.1, 0.42], az: -21, el: 15, dist: 5.4, size: [2.2, 1.35], wide: { w: 0.6, h: 0.86, x: 0.04, y: -0.04 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    { s: 7.24, at: [11.4, 0.45, 0.35], az: 4, el: 33, dist: 9.8, size: [6.4, 3.0], wide: { w: 0.78, h: 0.84, x: 0.1, y: 0 }, tall: { w: 1.1, h: 0.5, x: 0, y: 0.16 } },
    // the 45 degree food angle, kept a little low: any higher and the noon sun would mirror in the gravy
    { s: 7.74, at: [15.02, 0.34, 0.42], az: 0, el: 34, dist: 8.4, size: [4.2, 3.05], wide: { w: 0.51, h: 0.76, x: 0.22, y: -0.03 }, tall: { w: 0.97, h: 0.47, x: 0, y: 0.26 }, short: { w: 0.70, y: 0.45 } },
    { s: 8.24, at: [15.02, 0.32, 0.41], az: 1, el: 37, dist: 8.2, size: [4.1, 3.05], wide: { w: 0.51, h: 0.76, x: 0.22, y: -0.02 }, tall: { w: 0.97, h: 0.47, x: 0, y: 0.26 }, short: { w: 0.70, y: 0.45 } },
    // where the chole meets the rice
    { s: 8.7, at: [15.12, -0.3, 0.24], az: -12, el: 31, dist: 5.6, size: [2.1, 1.4], wide: { w: 0.6, h: 0.86, x: 0.02, y: 0.02 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    // turn to follow the sun west, over the rail yard, down to the station
    { s: 9.2, at: [22.4, 2.0, 0.2], az: -52, el: 27, dist: 9.6, size: [8, 4.4], wide: { w: 0.8, h: 0.8, x: 0.1, y: 0 }, tall: { w: 1.1, h: 0.5, x: 0, y: 0.12 } },
    { s: 9.85, at: [cx + 0.35, cy + 0.05, 0.12], az: -84, el: 30, dist: 6.4, size: [4.4, 2.3], wide: { w: 0.78, h: 0.7, x: 0.12, y: 0.27 }, tall: { w: 1.06, h: 0.42, x: 0, y: 0.34 }, short: { y: 0.58 } },
    { s: 10.65, at: [cx + 0.2, cy, 0.12], az: -78, el: 24, dist: 5.0, size: [3.4, 1.8], wide: { w: 0.78, h: 0.7, x: 0.12, y: 0.25 }, tall: { w: 1.06, h: 0.42, x: 0, y: 0.33 }, short: { y: 0.57 } },
    { s: 11.9, at: [cx + 1.2, cy + 0.5, 0.62], az: -70, el: 6.5, dist: 6.2, size: [4.6, 2.6], wide: { w: 0.8, h: 0.62, x: 0, y: -0.44 }, tall: { w: 1.25, h: 0.42, x: 0, y: -0.10 }, hold: true },
  ].map((key) => {
    if (!key.macro) return { ...key, az: key.az * D, el: key.el * D, roll: 0 };
    return { ...key, ...macro[key.macro] };
  });
}

/**
 * Turn a key into numbers for one screen. The words sit beside the food when it is wide, below when it is tall.
 * aspect and height describe what the visitor can see; `seen` is its share of the canvas, which on a phone
 * also reaches behind the browser's own bars. Words and picture are both composed for the visible part.
 */
export function frame(key, aspect, height, seen = 1) {
  let f = (aspect < 1 ? key.tall : key.wide) ?? { w: 1, h: 1, x: 0, y: 0 };
  // the dock is a fixed strip: the shorter the window, the more of it is gone, so the food moves up and makes do with less
  if (key.wide && aspect >= 1) {
    const lift = Math.max(-0.05, Math.min(0.16, 96 / height - 0.1185));
    f = { ...f, h: f.h * (1 - lift), y: f.y + lift };
  }
  // on a short phone the words need the same room as on a long one, so the picture makes way upwards
  if (key.tall && aspect < 1) {
    const t = clamp((780 - height) / 230);
    const to = { w: f.w, y: f.y + 0.12, ...key.short };
    f = { ...f, w: mix(f.w, to.w, t), y: mix(f.y, to.y, t) };
  }
  const [w, h] = key.size;
  const tan = Math.max(h / 2 / key.dist / f.h, w / 2 / key.dist / (f.w * aspect));
  return [...key.at, key.az, key.el, Math.log(key.dist), Math.log(tan / seen), f.x, f.y * seen + 1 - seen, key.roll];
}
