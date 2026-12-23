// The day, measured in screens of scroll. Everything on the page (camera, light, copy,
// clock) reads from this file, so picture and words can never drift apart.

import { clamp, mix } from './track.js';

/** Where each chapter rests. Links and the clock jump to these. */
export const BEATS = { hero: 0, reveal: 1.8, bhature: 3.95, puri: 5.95, rice: 7.95, find: 10.4, end: 12.3 };
/** The chapter nearest to a place in the story. */
export const chapter = (s) => Object.keys(BEATS).reduce((a, b) => (Math.abs(BEATS[b] - s) < Math.abs(BEATS[a] - s) ? b : a));

/** The match cut: sun-coloured crust in the kadhai becomes the same crust on plate one. */
export const CUT = 2.95;
export const LENGTH = 12.3;

/** Copy: fade in from a to b, out from c to d. The words are gone before the camera leans in and the plate takes their place. */
export const COPY = {
  hero: [-1, -0.5, 0.3, 0.68],
  reveal: [1.22, 1.55, 1.94, 2.2],
  bhature: [3.42, 3.76, 4.2, 4.46],
  puri: [5.48, 5.8, 6.2, 6.46],
  rice: [7.46, 7.79, 8.17, 8.43],
  find: [9.9, 10.26, 11.12, 11.4],
  end: [11.6, 12.02, 99, 100],
};

/** Hour of the day at each point of the scroll. */
export const HOURS = [
  [0, 6.0], [0.5, 6.15], [1.0, 6.45], [1.42, 6.65], [1.8, 6.75], [2.7, 6.95], [3.2, 7.45], [3.95, 8.1], [4.7, 9.1], [5.4, 10.2], [5.95, 10.9],
  [6.7, 11.9], [7.4, 12.75], [7.95, 13.3], [8.6, 14.4], [9.8, 16.4], [10.4, 17.0], [11.2, 17.45], [12.3, 18.0],
];

/** Haze: distance where it starts, density. */
export const HAZE = [
  [0, 3.6, 0.62], [0.55, 3.9, 0.5], [1.15, 9, 0.12], [1.8, 16, 0.05], [2.9, 16, 0.05], [4, 12, 0.05], [7, 12, 0.045],
  [8.4, 12, 0.045], [9.7, 21, 0.045], [10.3, 6.6, 0.095], [11.1, 5.3, 0.1], [11.6, 5.2, 0.088], [12.3, 5, 0.09],
];

/**
 * Where things stand on the counter. The kadhai is around the corner: nothing of the day is in its picture yet.
 * The plates stand far enough apart that a resting view never shows the one before: not its name, not even the shadow of it.
 */
export const PLACE = { k: -60, b: 0, p: 9.65, r: 18.95, c: [32.45, 3] };

const D = Math.PI / 180;

/**
 * Camera keys. `at` is what we look at; az/el/dist place the camera around it (az 0 = in front).
 * `size` is the width and height, in units, that must stay in view. Each layout then has its own
 * frame: w/h = share of the screen that box may fill, x/y = where its centre sits (-1..1).
 * One set of keys therefore composes itself for any screen, from a phone to an ultrawide.
 * `bleed` instead of x: this share of the box runs off the right edge, however wide the screen is.
 * `pass` marks a key the camera flies through on its way: it is at its fastest there, not slowing down for it.
 * `el` inside a frame looks from that height on that kind of screen instead.
 * `short` is where `tall` moves to when the phone, or what its browser leaves of it, is a short one.
 * The three dishes: the name on the wall has as much air above it, up to the header, as the plate has below it, down to its words.
 * `whole` takes the place of `tall` where the screen is too stubby for a picture that runs off both sides.
 * `low` does the same for `wide`: on a phone held sideways the food is drawn at this size and moved by y.
 * `focus` moves the sharpest plane nearer (+) or further (-) than `at`, in units. `f` is how open the
 * lens is: the blur of something infinitely far away, as a share of the picture's height.
 */
export function shots({ macro }) {
  const { k, b, p, r, c: [cx, cy] } = PLACE;
  const oil = 1.3;
  const top = 0.17; // the model is a slab this thick
  return [
    // ---- before the cut: the kadhai
    { s: 0, at: [k, 0, oil + 0.60], az: 0, el: -4.2, dist: 3.96, focus: 0.8, f: 0.0045, size: [2.95, 2.2], wide: { w: 0.42, h: 0.68, x: 0, y: -0.27 }, low: { size: 0.86, y: -0.055 }, tall: { w: 0.80, h: 0.36, x: 0, y: -0.20 } },
    { s: 0.62, at: [k, 0, oil + 0.60], az: 1.5, el: 1.5, dist: 3.9, focus: 0.8, f: 0.006, size: [2.95, 2.2], wide: { w: 0.46, h: 0.76, x: 0.04, y: -0.16 }, tall: { w: 0.90, h: 0.4, x: 0, y: -0.04 } },
    { s: 1.42, at: [k + 0.05, -0.75, oil - 0.05], az: 7, el: 43, dist: 10.6, focus: 0.2, f: 0.012, size: [7.9, 6.6], wide: { w: 0.57, h: 1.04, bleed: 0.14, y: -0.03 }, low: { size: 0.96, y: -0.12 }, tall: { w: 1.02, h: 0.49, x: 0, y: 0.363 }, whole: { w: 0.72, h: 0.44, x: 0.04, y: 0.43 } },
    { s: 2.12, at: [k + 0.05, -0.65, oil - 0.02], az: 3, el: 45, dist: 9.9, focus: 0.2, f: 0.012, size: [7.4, 6.2], wide: { w: 0.57, h: 1.04, bleed: 0.13, y: -0.03 }, low: { size: 0.94, y: -0.13 }, tall: { w: 1.04, h: 0.5, x: 0, y: 0.363 }, whole: { w: 0.69, h: 0.42, x: 0.04, y: 0.44 } },
    { s: CUT, macro: 'a', hold: true },
    // ---- after the cut: the counter
    { s: CUT, macro: 'b', hold: true, cut: true },
    // each dish: arrive, rest beside its name, then lean in close before moving on
    { s: 3.72, at: [b, 0.1, 0.5], az: -7, el: 22.5, dist: 7.9, focus: 0.55, f: 0.0105, size: [4.25, 2.5], wide: { w: 0.61, h: 0.70, x: 0.34, y: -0.07 }, low: { size: 1.09, x: 0.05, y: 0 }, tall: { w: 1.25, h: 0.51, x: 0, y: 0.243 }, short: { w: 0.94, h: 0.42, y: 0.35 } },
    { s: 4.26, at: [b + 0.04, 0.1, 0.5], az: 3, el: 25, dist: 7.75, focus: 0.55, f: 0.0105, size: [4.15, 2.5], wide: { w: 0.61, h: 0.70, x: 0.34, y: -0.07 }, low: { size: 1.09, x: 0.05, y: 0 }, tall: { w: 1.25, h: 0.51, x: 0, y: 0.243 }, short: { w: 0.94, h: 0.42, y: 0.35 } },
    // the chole, glossy, over the rim of the bowl
    { s: 4.76, at: [b + 0.56, -0.62, 0.36], az: 15, el: 33, dist: 4.9, focus: 0.12, f: 0.028, size: [1.75, 1.2], wide: { w: 0.6, h: 0.86, x: 0.08, y: 0.0 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    { s: 5.24, pass: 1.5, at: [(b + p) / 2 + 0.15, 0.45, 0.5], az: 13, el: 27, dist: 9.4, focus: 0.4, f: 0.013, size: [7.4, 3.0], wide: { w: 0.78, h: 0.8, x: 0.12, y: 0 }, tall: { w: 1.1, h: 0.5, x: 0, y: 0.14 } },
    { s: 5.72, at: [p + 0.03, 0.1, 0.43], az: 2, el: 26.5, dist: 8.2, focus: 0.5, f: 0.0105, size: [4.25, 2.5], wide: { w: 0.58, h: 0.665, x: 0.34, y: -0.115 }, low: { size: 1.15, x: 0.05, y: 0.045 }, tall: { w: 1.22, h: 0.475, x: -0.045, y: 0.20 }, short: { w: 0.95, h: 0.40, y: 0.295 } },
    { s: 6.26, at: [p + 0.05, 0.1, 0.43], az: -4, el: 28, dist: 8.0, focus: 0.5, f: 0.0105, size: [4.15, 2.5], wide: { w: 0.58, h: 0.665, x: 0.34, y: -0.115 }, low: { size: 1.15, x: 0.05, y: 0.045 }, tall: { w: 1.20, h: 0.475, x: -0.045, y: 0.20 }, short: { w: 0.95, h: 0.40, y: 0.295 } },
    // low, along the crust of the puri
    { s: 6.76, at: [p - 0.08, 0.05, 0.42], az: -20, el: 17, dist: 5.2, focus: 0.25, f: 0.026, size: [2.2, 1.35], wide: { w: 0.6, h: 0.86, x: 0.04, y: -0.04 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    { s: 7.24, pass: 1.5, at: [(p + r) / 2, 0.45, 0.35], az: 4, el: 31, dist: 9.8, focus: 0.4, f: 0.013, size: [7.0, 3.0], wide: { w: 0.78, h: 0.84, x: 0.1, y: 0 }, tall: { w: 1.34, h: 0.58, x: 0.03, y: 0.12 } },
    // the 45 degree food angle, kept a little low: any higher and the noon sun would mirror in the gravy
    { s: 7.74, at: [r, 0.31, 0.36], az: -1, el: 33, dist: 8.4, focus: 0.35, f: 0.0095, size: [3.8, 2.8], wide: { w: 0.54, h: 0.70, x: 0.33, y: -0.02 }, low: { size: 1.08, x: 0.008, y: 0.02 }, tall: { w: 1.08, h: 0.48, x: 0, y: 0.23 }, short: { w: 0.80, h: 0.40, y: 0.31 } },
    { s: 8.24, at: [r, 0.29, 0.36], az: 2, el: 36, dist: 8.2, focus: 0.35, f: 0.0095, size: [3.7, 2.75], wide: { w: 0.54, h: 0.70, x: 0.33, y: -0.02 }, low: { size: 1.08, x: 0.008, y: 0.02 }, tall: { w: 1.08, h: 0.48, x: 0, y: 0.23 }, short: { w: 0.80, h: 0.40, y: 0.31 } },
    // where the chole meets the rice
    { s: 8.7, at: [r - 0.04, -0.32, 0.24], az: -12, el: 31, dist: 5.4, focus: 0.1, f: 0.026, size: [2.0, 1.35], wide: { w: 0.6, h: 0.86, x: 0.02, y: 0.02 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    // up and over: the last plate on the counter is the neighbourhood itself, whole, with its rim
    { s: 9.7, at: [cx - 0.3, cy - 0.3, top], az: -52, el: 41, dist: 23, focus: 0, f: 0.006, size: [14.8, 9.8], wide: { w: 0.90, h: 0.79, x: 0.03, y: 0.10 }, tall: { w: 1.0, h: 0.6, x: 0, y: 0.03, el: 54 } },
    // then down to the station
    { s: 10.25, at: [cx + 0.18, cy + 0.02, top + 0.10], az: -80, el: 29, dist: 5.6, focus: 0.05, f: 0.016, size: [3.5, 1.9], wide: { w: 0.78, h: 0.7, x: 0.12, y: 0.25 }, low: { size: 0.97, y: 0.085 }, tall: { w: 1.30, h: 0.42, x: 0, y: 0.33 }, short: { w: 1.1, y: 0.56 } },
    { s: 11.05, at: [cx + 0.02, cy, top + 0.09], az: -72, el: 23, dist: 4.2, focus: 0.03, f: 0.016, size: [2.5, 1.35], wide: { w: 0.78, h: 0.7, x: 0.12, y: 0.23 }, low: { size: 0.97, y: 0.085 }, tall: { w: 1.26, h: 0.42, x: 0, y: 0.33 }, short: { w: 1.1, y: 0.56 } },
    { s: 12.3, at: [cx + 1.2, cy + 0.5, top + 0.62], az: -70, el: 6.5, dist: 6.2, focus: 0, f: 0.010, size: [4.6, 2.6], wide: { w: 0.8, h: 0.62, x: 0, y: -0.44 }, tall: { w: 1.25, h: 0.42, x: 0, y: -0.10 }, hold: true },
  ].map((key) => {
    if (!key.macro) return { ...key, az: key.az * D, el: key.el * D, roll: 0 };
    return { focus: 0, f: 0.012, ...key, ...macro[key.macro] };
  });
}

/** A slim phone: both of its edges cut into the kadhai. On anything stubbier the pan is seen whole, it never just touches them. */
export const slim = (aspect) => aspect < 0.535;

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
    // the wider the window, the less of it the words take: the dish moves closer to them, and its name keeps clear of the opening hours
    if (f.x > 0.29) f.x -= Math.min(0.22, 0.28 * Math.max(0, aspect - 1.6));
    if (key.low) {
      const t = clamp((480 - height) / 80);
      f = { ...f, h: f.h * mix(1, key.low.size, t), x: f.x + (key.low.x ?? 0) * t, y: f.y + key.low.y * t };
    }
  }
  if (key.whole && aspect < 1) {
    f = slim(aspect) ? { ...f, y: f.y + 0.72 * (aspect - 0.5) } : { ...f, ...key.whole, w: key.whole.w - 0.06 * clamp((620 - height) / 70) };
  } else if (key.tall && aspect < 1) {
    // on a short phone the words need the same room as on a long one, so the picture makes way upwards
    const t = clamp((780 - height) / 230);
    const to = { w: f.w, h: f.h, y: f.y + 0.12, ...key.short };
    f = { ...f, w: mix(f.w, to.w, t), h: mix(f.h, to.h, t), y: mix(f.y, to.y, t) };
  }
  const [w, h] = key.size;
  const tan = Math.max(h / 2 / key.dist / f.h, w / 2 / key.dist / (f.w * aspect));
  if (f.bleed) f.x = 1 - (1 - 2 * f.bleed) * w / 2 / key.dist / (tan * aspect);
  return [...key.at, key.az, f.el ? f.el * D : key.el, Math.log(key.dist), Math.log(tan / seen), f.x, f.y * seen + 1 - seen, key.roll, Math.log(1 - key.focus / key.dist), key.f];
}
