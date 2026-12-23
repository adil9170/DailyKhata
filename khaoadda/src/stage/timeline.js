// The day, measured in screens of scroll. Everything on the page (camera, light, copy,
// clock) reads from this file, so picture and words can never drift apart.

import { clamp, mix } from './track.js';

/** Where each chapter rests. Links and the clock jump to these. */
export const BEATS = { hero: 0, reveal: 1.94, bhature: 3.92, puri: 5.92, rice: 7.72, air: 10.56, find: 14.94, end: 16.2 };
/** The chapter nearest to a place in the story. */
export const chapter = (s) => Object.keys(BEATS).reduce((a, b) => (Math.abs(BEATS[b] - s) < Math.abs(BEATS[a] - s) ? b : a));

/** The first match cut: sun-coloured crust in the kadhai becomes the same crust on plate one. */
export const CUT = 2.95;
/** The second: straight up from the last plate, through the orange awning. Its cloth from below is its cloth from above. */
export const ROOF = 8.6;
export const LENGTH = 16.2;

/** Words: in from a to b, out from c to d. A chapter can speak more than once; each of these is one breath. */
export const COPY = {
  hero: [-1, -0.5, 0.30, 0.66],
  joke: [0.74, 0.90, 0.98, 1.10],
  joke1: [1.06, 1.22, 1.35, 1.49],
  reveal: [1.62, 1.88, 2.24, 2.54],
  chole: [3.44, 3.7, 8.02, 8.24],
  bhature: [3.52, 3.82, 4.16, 4.42],
  how: [4.44, 4.86, 4.94, 5.08],
  puri: [5.54, 5.82, 6.2, 6.46],
  rice: [7.36, 7.64, 8.0, 8.24],
  rise: [8.94, 9.2, 9.46, 9.7],
  place: [10.2, 10.46, 10.94, 11.2],
  people: [12.02, 12.28, 12.66, 12.92],
  adda: [13.16, 13.42, 13.86, 14.1],
  find: [14.36, 14.72, 15.18, 15.46],
  end: [15.66, 16.0, 99, 100],
  credit: [9.3, 9.6, 15.3, 15.56],
};

/** Hour of the day at each point of the scroll. */
export const HOURS = [
  [0, 6.0], [0.5, 6.15], [1.0, 6.45], [1.42, 6.65], [1.86, 6.75], [2.7, 6.95], [3.2, 7.45], [3.92, 8.1], [4.6, 9.0], [5.3, 10.1], [5.92, 10.9],
  [6.6, 11.9], [7.15, 12.75], [7.72, 13.3], [8.2, 14.0], [8.6, 14.8], [9.56, 15.9], [10.56, 16.6], [12.86, 17.1], [14.9, 17.5], [16.2, 18.4],
];

/** Haze: distance where it starts, density. On the counter the walls stand too close for any. */
export const HAZE = [[0, 3.6, 0.62], [0.55, 3.9, 0.5], [1.15, 14, 0.05], [2.9, 16, 0.04], [2.96, 60, 0.01], [8.6, 60, 0.01]];

/** Where things stand on the counter. The kadhai is around the corner: nothing of the day is in its picture yet. */
export const PLACE = { k: -60, b: 0, p: 18.4, r: 32 };

/** How dark the graduated filter in front of the lens is: from the left, from above, from below. Upright screens have their words elsewhere. */
export const FILTER = {
  wide: [[8.8, 0, 0, 0], [9.2, 0.46, 0.2, 0], [9.5, 0.46, 0.2, 0], [9.8, 0, 0, 0], [12.98, 0, 0, 0], [13.4, 0.78, 0, 0.12], [13.86, 0.78, 0, 0.12], [14.72, 0.90, 0, 0.2], [15.2, 0.90, 0, 0.2], [15.7, 0, 0.1, 0.5], [16.2, 0, 0.1, 0.62]],
  tall: [[8.8, 0, 0, 0], [9.2, 0, 0.62, 0], [9.5, 0, 0.62, 0], [9.8, 0, 0, 0], [12.98, 0, 0, 0], [13.4, 0, 0.7, 0], [13.86, 0, 0.7, 0], [14.6, 0, 0, 0.94], [15.2, 0, 0, 0.94], [15.7, 0, 0.1, 0.6], [16.2, 0, 0.1, 0.66]],
};

/** How far the drone has flown (see wadala/flight.js) at each point of the scroll. */
export const FLIGHT = [[8.6, 0], [9.16, 0.62], [9.76, 1.42], [10.26, 2.16], [11.01, 2.78], [11.56, 3.36], [11.98, 3.8], [12.56, 4.44], [13.2, 5.12], [13.86, 5.62], [14.5, 6.12], [15.3, 6.66], [16.2, 7.6]];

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
  const { k, b, p, r } = PLACE;
  const oil = 1.3;
  return [
    // ---- before the cut: the kadhai
    { s: 0, at: [k, 0, oil + 0.60], az: -6, el: -4.2, dist: 3.96, focus: 0.8, f: 0.0045, size: [2.95, 2.2], wide: { w: 0.42, h: 0.68, x: 0, y: -0.27 }, low: { size: 0.86, y: -0.055 }, tall: { w: 0.80, h: 0.36, x: 0, y: -0.20 } },
    { s: 0.62, at: [k, 0, oil + 0.60], az: 4, el: 4.5, dist: 3.9, focus: 0.8, f: 0.006, size: [2.95, 2.2], wide: { w: 0.46, h: 0.76, x: 0.12, y: -0.16 }, tall: { w: 0.90, h: 0.4, x: 0, y: -0.04 } },
    { s: 1.42, at: [k + 0.05, -0.75, oil - 0.05], az: 7, el: 43, dist: 10.6, focus: 0.2, f: 0.012, size: [7.9, 6.6], wide: { w: 0.57, h: 1.04, bleed: 0.14, y: -0.12 }, low: { size: 0.94, y: -0.17 }, tall: { w: 1.02, h: 0.49, x: 0, y: 0.26 }, whole: { w: 0.72, h: 0.44, x: 0.04, y: 0.34 } },
    { s: 2.12, at: [k + 0.05, -0.65, oil - 0.02], az: 3, el: 45, dist: 9.9, focus: 0.2, f: 0.012, size: [7.4, 6.2], wide: { w: 0.57, h: 1.04, bleed: 0.13, y: -0.12 }, low: { size: 0.92, y: -0.18 }, tall: { w: 1.04, h: 0.5, x: 0, y: 0.26 }, whole: { w: 0.69, h: 0.42, x: 0.04, y: 0.35 } },
    { s: CUT, macro: 'a', hold: true },
    // ---- after the cut: the counter
    { s: CUT, macro: 'b', hold: true, cut: true },
    // plate one, from as low as the bread is tall. The lens travels round it the whole time: name, wall and street slide behind it, each at its own pace
    { s: 3.46, at: [b - 0.05, 0.05, 0.58], az: -21, el: 15, dist: 8.4, focus: 0.5, f: 0.012, size: [4.3, 2.5], wide: { w: 0.66, h: 0.80, x: 0.30, y: -0.20 }, tall: { w: 1.36, h: 0.56, x: 0.02, y: 0.0 } },
    { s: 3.92, at: [b, 0.1, 0.52], az: -7, el: 12, dist: 10, focus: 0.5, f: 0.0105, size: [4.25, 2.5], wide: { w: 0.62, h: 0.76, x: 0.32, y: -0.255 }, tall: { w: 1.24, h: 0.5, x: 0, y: 0.03 } },
    { s: 4.36, at: [b + 0.06, 0.1, 0.52], az: 9, el: 14, dist: 9.6, focus: 0.5, f: 0.0105, size: [4.2, 2.5], wide: { w: 0.62, h: 0.76, x: 0.26, y: -0.2 }, tall: { w: 1.24, h: 0.5, x: 0, y: 0.03 } },
    // up over the rim of the bowl: the chole, glossy
    { s: 4.76, at: [b + 0.56, -0.62, 0.36], az: 21, el: 31, dist: 5.4, focus: 0.12, f: 0.028, size: [1.75, 1.2], wide: { w: 0.6, h: 0.86, x: 0.10, y: 0.0 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    // down again, and past the gap in the walls: the street
    { s: 5.20, pass: 1.3, at: [(b + p) / 2 - 0.9, 1.4, 0.95], az: 8, el: 5.5, dist: 10.8, focus: -1.4, f: 0.015, size: [6.4, 3.2], wide: { w: 0.72, h: 0.8, x: 0.04, y: -0.18 }, tall: { w: 1.4, h: 0.5, x: 0, y: 0.02 } },
    // plate two, at eye level
    { s: 5.56, at: [p - 0.06, 0.1, 0.5], az: -13, el: 10, dist: 10.8, focus: 0.5, f: 0.0105, size: [4.3, 2.5], wide: { w: 0.58, h: 0.70, x: 0.34, y: -0.24 }, tall: { w: 1.24, h: 0.5, x: 0, y: 0.03 } },
    { s: 5.92, at: [p, 0.1, 0.46], az: -3, el: 13.5, dist: 10, focus: 0.5, f: 0.0105, size: [4.25, 2.5], wide: { w: 0.60, h: 0.74, x: 0.32, y: -0.255 }, tall: { w: 1.22, h: 0.5, x: 0, y: 0.03 } },
    { s: 6.38, at: [p + 0.05, 0.1, 0.46], az: 12, el: 17, dist: 9.5, focus: 0.5, f: 0.0105, size: [4.15, 2.5], wide: { w: 0.62, h: 0.74, x: 0.26, y: -0.2 }, tall: { w: 1.22, h: 0.5, x: 0, y: 0.03 } },
    // low, along the crust
    { s: 6.72, at: [p + 0.25, -0.05, 0.46], az: 27, el: 20, dist: 5.4, focus: 0.2, f: 0.026, size: [2.2, 1.35], wide: { w: 0.6, h: 0.86, x: 0.08, y: -0.04 }, tall: { w: 1.02, h: 0.42, x: 0, y: 0.08 } },
    // the second gap, already on the way up
    { s: 7.10, pass: 1.4, at: [(p + r) / 2 + 0.6, 0.9, 0.5], az: 9, el: 27, dist: 11.6, focus: 0.2, f: 0.014, size: [6.2, 3.4], wide: { w: 0.74, h: 0.84, x: 0.06, y: -0.05 }, tall: { w: 1.4, h: 0.55, x: 0, y: 0.05 } },
    // plate three, straight from above: rice, chole and the border between them, on the red table
    { s: 7.50, at: [r - 0.02, 0.12, 0.2], az: -3, el: 66, dist: 12.2, focus: 0.3, f: 0.0095, size: [3.9, 3.6], wide: { w: 0.55, h: 0.86, x: 0.52, y: -0.08 }, tall: { w: 1.12, h: 0.52, x: 0, y: 0.05 } },
    { s: 7.72, at: [r, 0.1, 0.2], az: 0, el: 76, dist: 12.6, focus: 0.3, f: 0.0095, size: [3.8, 3.7], wide: { w: 0.54, h: 0.84, x: 0.48, y: -0.07 }, tall: { w: 1.10, h: 0.52, x: 0, y: 0.05 } },
    { s: 8.08, at: [r, 0.18, 0.2], az: 5, el: 82, dist: 12.4, focus: 0.3, f: 0.0095, size: [3.8, 3.7], wide: { w: 0.56, h: 0.88, x: 0.38, y: -0.03 }, tall: { w: 1.14, h: 0.54, x: 0, y: 0.04 } },
    // and up, through the roof
    { s: ROOF, at: [r - 0.6, 2.6, 0.2], az: 8, el: 86, dist: 44, focus: 0, f: 0.004, size: [9, 9], wide: { w: 0.6, h: 0.84, x: 0, y: 0 }, tall: { w: 1.0, h: 0.6, x: 0, y: 0 }, free: true },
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
