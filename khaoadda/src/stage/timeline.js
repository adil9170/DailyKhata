// The day, measured in screens of scroll. Everything on the page (camera, light, copy,
// clock) reads from this file, so picture and words can never drift apart.

import { clamp, mix, smooth } from './track.js';

/** Where each chapter rests. Links and the clock jump to these. */
export const BEATS = { hero: 0, reveal: 1.94, bhature: 3.92, puri: 5.92, rice: 7.72, air: 10.56, find: 14.94, end: 16.2 };
/** The chapter nearest to a place in the story. */
export const chapter = (s) => Object.keys(BEATS).reduce((a, b) => (Math.abs(BEATS[b] - s) < Math.abs(BEATS[a] - s) ? b : a));

/** The moments that also exist as photographs (tools/stills.mjs), for screens without the live stage. */
export const SHOTS = { hero: 0, dark: 1.0, reveal: BEATS.reveal, bhature: BEATS.bhature, bowl: 4.86, puri: BEATS.puri, rice: 7.8, market: 9.33, yard: 10.7, road: 12.45, corner: 13.64, find: BEATS.find, end: BEATS.end };

/** The first match cut: sun-coloured crust in the kadhai becomes the same crust on plate one. */
export const CUT = 2.95;
/** The second: straight up from the last plate, through the orange awning. Its cloth from below is its cloth from above. */
export const ROOF = 8.6;
export const LENGTH = 16.2;

/**
 * How much of the page a step of the story takes, in screens: [place in the story, screens per step], straight lines in between.
 * Where the lens only breathes it is one. Where it travels it is more, or everything it passes would be a blur: wall, street and houses are there
 * to be seen going by, each at its own pace. Measured on pictures taken every 12 px: for someone who scrolls 600 px a second, nothing large moves
 * faster than about three widths of the picture a second, or six on an upright phone.
 */
const PACE = [
  [0, 1], [0.76, 1], [0.95, 1.35], [1.3, 1.35], [1.5, 1], // the joke wants its pause
  [3.0, 1], [3.1, 1.25], [3.25, 1.25], [3.4, 1],
  [4.7, 1], [4.9, 2.2], [5.02, 4.6], [5.16, 5.2], [5.3, 4.2], [5.45, 2.6], [5.6, 1], // from the bowl to the second plate, past the street
  [6.62, 1], [6.8, 2.2], [6.95, 2.6], [7.05, 2.4], [7.2, 1.8], [7.35, 1.6], [7.5, 1], // to the third
  [8.16, 1], [8.34, 2.4], [8.4, 3.8], [8.5, 3.2], [8.56, 1.6], [8.7, 1.2], [8.9, 1], // the hem of the awning crosses the picture
  [11.3, 1], [11.6, 1.3], [12.1, 1.25], [12.4, 1.75], [12.65, 2.15], [13.02, 2.4], [13.2, 1.6], [13.45, 1], // down between the houses
  [LENGTH, 1],
];
const ROAD = [0]; for (let i = 1; i < PACE.length; i++) ROAD[i] = ROAD[i - 1] + ((PACE[i][0] - PACE[i - 1][0]) * (PACE[i][1] + PACE[i - 1][1])) / 2;
const leg = (list, x) => { let i = 1; while (i < list.length - 1 && x > list[i]) i++; const [[a, p], [b, q]] = [PACE[i - 1], PACE[i]]; return { a, p, k: (q - p) / (b - a), y: ROAD[i - 1] }; };
const PLACES = PACE.map(([s]) => s);
/** How far down the page a place in the story is, in screens. */
export const scroll = (s) => { if (s <= 0) return s; const { a, p, k, y } = leg(PLACES, s); return y + (s - a) * (p + (k * (s - a)) / 2); };
/** And back. */
export const story = (y) => { if (y <= 0) return y; const { a, p, k, y: from } = leg(ROAD, y); return a + (2 * (y - from)) / (p + Math.sqrt(p * p + 2 * k * (y - from))); };

/** Words: in from a to b, out from c to d. A chapter can speak more than once; each of these is one breath. */
export const COPY = {
  hero: [-1, -0.5, 0.30, 0.66],
  joke: [0.74, 0.89, 1.00, 1.10],
  joke1: [1.10, 1.25, 1.38, 1.50],
  reveal: [1.62, 1.88, 2.24, 2.54],
  chole: [3.44, 3.7, 8.02, 8.24],
  bhature: [3.52, 3.82, 4.16, 4.42],
  how: [4.46, 4.74, 4.97, 5.07],
  puri: [5.54, 5.82, 6.2, 6.46],
  rice: [7.33, 7.61, 7.96, 8.17], // gone before the big word comes down on them
  rise: [8.94, 9.2, 9.46, 9.7],
  place: [10.2, 10.46, 10.94, 11.2],
  people: [12.02, 12.28, 12.66, 12.92],
  adda: [13.16, 13.42, 13.86, 14.1],
  find: [14.36, 14.72, 15.18, 15.46],
  end: [15.84, 16.14, 99, 100],
  credit: [9.8, 10.0, 15.3, 15.56],
};
/** On a phone, upright or on its side, some leave earlier: before the golden oil slides under orange words, and before the address needs the room where the small print stands. */
export const TIGHT = { reveal: [1.62, 1.88, 2.16, 2.40], credit: [9.8, 10.0, 14.1, 14.34] };

/** Hour of the day at each point of the scroll. */
export const HOURS = [
  [0, 6.0], [0.5, 6.15], [1.0, 6.45], [1.42, 6.65], [1.86, 6.75], [2.7, 6.95], [3.2, 7.45], [3.92, 8.1], [4.6, 9.0], [5.3, 10.1], [5.92, 10.9],
  [6.6, 11.9], [7.15, 12.75], [7.72, 13.3], [8.2, 14.0], [8.6, 14.8], [9.56, 15.9], [10.56, 16.6], [12.86, 17.1], [13.3, 17.4], [13.86, 18.05], [14.9, 18.3], [16.2, 18.7],
];

/** "Chole" stays while its partners come and go. It wears their colour only as long as they stand together; on the way from one to the next it is dark, and can be read in front of anything. */
export const alone = (s) => Math.max(smooth(4.34, 4.48, s) * (1 - smooth(5.45, 5.54, s)), smooth(PARTED[0], PARTED[1], s));
/** From here on the orange wall no longer stands behind the word but passes by. */
export const PARTED = [6.5, 6.64];

/** Haze: distance where it starts, density. On the counter the walls stand too close for any. */
export const HAZE = [[0, 3.6, 0.62], [0.55, 3.9, 0.5], [1.15, 14, 0.05], [2.9, 16, 0.04], [2.96, 60, 0.01], [8.6, 60, 0.01]];

/** Where things stand on the counter. The kadhai is around the corner: nothing of the day is in its picture yet. */
export const PLACE = { k: -60, b: 0, p: 18.4, r: 35.4 };

/** How dark the graduated filter in front of the lens is: from the left, from above, from below. Upright screens have their words elsewhere. */
export const FILTER = {
  wide: [[8.8, 0, 0, 0], [9.16, 0.46, 0.5, 0], [9.5, 0.46, 0.5, 0], [9.78, 0, 0.52, 0], [9.96, 0, 0.46, 0], [10.08, 0, 0, 0], [12.98, 0, 0, 0], [13.4, 0.78, 0, 0.12], [13.86, 0.78, 0, 0.12], [14.72, 0.90, 0, 0.2], [15.2, 0.90, 0, 0.2], [15.7, 0, 0.5, 0.5], [16.2, 0, 0.6, 0.62]],
  tall: [[8.8, 0, 0, 0], [9.16, 0, 0.7, 0], [9.5, 0, 0.7, 0], [9.78, 0, 0.56, 0], [9.96, 0, 0.46, 0], [10.08, 0, 0, 0], [12.98, 0, 0, 0], [13.4, 0, 0.8, 0], [13.86, 0, 0.8, 0], [14.6, 0, 0, 0.94], [15.2, 0, 0, 0.94], [15.7, 0, 0.54, 0.6], [16.2, 0, 0.66, 0.66]],
};

/** How far the drone has flown (see wadala/flight.js) at each point of the scroll. */
export const FLIGHT = [[8.6, 0], [9.16, 0.62], [9.76, 1.42], [10.26, 2.16], [11.01, 2.78], [11.56, 3.36], [11.98, 3.8], [12.56, 4.44], [13.2, 5.12], [13.86, 5.62], [14.5, 6.1], [15.3, 6.64], [16.2, 7.6]];

const D = Math.PI / 180;
/** Where the giant words begin and end, as a share of the page. */
export const EDGE = 0.036;

/**
 * Camera keys. `at` is what we look at; az/el/dist place the camera around it (az 0 = in front).
 * `size` is the width and height, in units, that must stay in view. Each layout then has its own
 * frame: w/h = share of the screen that box may fill, x/y = where its centre sits (-1..1).
 * One set of keys therefore composes itself for any screen, from a phone to an ultrawide.
 * `bleed` instead of x: this share of the box runs off the right edge, however wide the screen is.
 * `from` instead of x: the plate begins at this share of the width, right after the words, and may run off the other side.
 * `pass` marks a key the camera flies through on its way: it is at its fastest there, not slowing down for it.
 * `el` or `az` inside a frame looks from there on that kind of screen instead.
 * `on` names the round thing an upright screen composes with: it stands right above the words, wherever they begin on this very phone,
 * and leaves the name behind it enough room under the header. `gap` is the air between the two, in px.
 * The three dishes: the name on the wall has as much air above it, up to the header, as the plate has below it, down to its words.
 * `whole` takes the place of `tall` where there is no room for a pan that runs off both sides.
 * `low` does the same for `wide`: on a phone held sideways the food is drawn at this size and moved by y.
 * `focus` moves the sharpest plane nearer (+) or further (-) than `at`, in units. `f` is how open the
 * lens is: the blur of something infinitely far away, as a share of the picture's height.
 */
export function shots({ macro }) {
  const { k, b, p, r } = PLACE;
  const oil = 1.3;
  return [
    // ---- before the cut: the kadhai
    { s: 0, at: [k, 0, oil + 0.60], az: -6, el: -4.2, dist: 3.96, focus: 0.8, f: 0.0045, size: [2.95, 2.2], wide: { w: 0.42, h: 0.68, x: 0, y: -0.27 }, low: { size: 0.86, y: -0.055 }, on: 'sun', tall: { w: 0.80, h: 0.36, x: 0, y: -0.20 } },
    { s: 0.62, at: [k, 0, oil + 0.60], az: 4, el: 4.5, dist: 3.9, focus: 0.8, f: 0.006, size: [2.95, 2.2], wide: { w: 0.46, h: 0.76, x: 0.12, y: -0.16 }, tall: { w: 0.90, h: 0.4, x: 0, y: -0.04 } },
    { s: 1.42, at: [k + 0.05, -0.75, oil - 0.05], az: 7, el: 43, dist: 10.6, focus: 0.2, f: 0.012, size: [7.9, 6.6], wide: { w: 0.57, h: 1.04, bleed: 0.20, y: -0.12 }, low: { size: 0.94, y: -0.17 }, on: 'pan', tall: { w: 1.02, h: 0.49, x: 0, y: 0.26 }, whole: { w: 0.72, h: 0.44, x: 0.04, y: 0.34 } },
    { s: 2.12, at: [k + 0.05, -0.65, oil - 0.02], az: 3, el: 45, dist: 9.9, focus: 0.2, f: 0.012, size: [7.4, 6.2], wide: { w: 0.57, h: 1.04, bleed: 0.13, y: -0.12 }, low: { size: 0.92, y: -0.18 }, on: 'pan', tall: { w: 1.04, h: 0.5, x: 0, y: 0.26 }, whole: { w: 0.69, h: 0.42, x: 0.04, y: 0.35 } },
    { s: CUT, macro: 'a', hold: true },
    // ---- after the cut: the counter
    { s: CUT, macro: 'b', hold: true, cut: true },
    // plate one, from as low as the bread is tall. The lens travels round it the whole time: name, wall and street slide behind it, each at its own pace
    { s: 3.46, at: [b - 0.05, 0.05, 0.58], az: -21, el: 15, dist: 8.4, focus: 0.5, f: 0.012, size: [4.3, 2.5], wide: { w: 0.66, h: 0.80, x: 0.30, y: -0.20 }, on: 'b', tall: { w: 1.36, h: 0.56, x: 0.02, gap: 6 } },
    { s: 3.92, at: [b, 0.1, 0.52], az: -7, el: 12, dist: 10, focus: 0.5, f: 0.0105, size: [4.25, 2.5], wide: { w: 0.62, h: 0.76, x: 0.32, y: -0.255 }, low: { size: 0.95, y: 0.02 }, on: 'b', tall: { w: 1.24, h: 0.5, x: 0, gap: 14 } },
    { s: 4.36, at: [b + 0.06, 0.1, 0.52], az: 9, el: 14, dist: 9.6, focus: 0.5, f: 0.0105, size: [4.2, 2.5], wide: { w: 0.62, h: 0.76, x: 0.26, y: -0.2 }, on: 'b', tall: { w: 1.24, h: 0.5, x: 0, gap: 10 } },
    // up over the rim of the bowl: the chole, glossy
    { s: 4.76, at: [b + 0.56, -0.62, 0.36], az: 21, el: 31, dist: 5.4, focus: 0.12, f: 0.028, size: [1.75, 1.2], wide: { w: 0.6, h: 0.86, from: 0.285, y: 0.0 }, on: 'b', tall: { w: 1.02, h: 0.42, x: 0, gap: 0, near: true, over: true } },
    // it stays there for as long as it takes to read five words, and never quite stops
    { s: 4.99, at: [b + 0.60, -0.60, 0.36], az: 27, el: 28, dist: 5.3, focus: 0.12, f: 0.028, size: [1.75, 1.2], wide: { w: 0.6, h: 0.86, from: 0.285, y: 0.0 }, on: 'b', tall: { w: 1.02, h: 0.42, x: 0, gap: 0, near: true, over: true } },
    // down again, and past the gap in the walls: the street
    { s: 5.20, pass: 1.3, at: [(b + p) / 2 - 0.9, 1.4, 0.95], az: 8, el: 5.5, dist: 10.8, focus: -1.4, f: 0.015, size: [6.4, 3.2], wide: { w: 0.72, h: 0.8, x: 0.04, y: -0.18 }, tall: { w: 1.4, h: 0.5, x: 0, y: 0.02 } },
    // plate two, at eye level
    { s: 5.56, at: [p - 0.06, 0.1, 0.5], az: -13, el: 10, dist: 10.8, focus: 0.5, f: 0.0105, size: [4.3, 2.5], wide: { w: 0.58, h: 0.70, x: 0.34, y: -0.24 }, on: 'p', tall: { w: 1.24, h: 0.5, x: 0, gap: 10 } },
    { s: 5.92, at: [p, 0.1, 0.46], az: -3, el: 13.5, dist: 10, focus: 0.5, f: 0.0105, size: [4.25, 2.5], wide: { w: 0.60, h: 0.74, x: 0.32, y: -0.255 }, low: { size: 0.95, y: 0.02 }, on: 'p', tall: { w: 1.22, h: 0.5, x: 0, gap: 14 } },
    { s: 6.38, at: [p + 0.05, 0.1, 0.46], az: 12, el: 17, dist: 9.5, focus: 0.5, f: 0.0105, size: [4.15, 2.5], wide: { w: 0.62, h: 0.74, x: 0.26, y: -0.2 }, on: 'p', tall: { w: 1.22, h: 0.5, x: 0, gap: 10 } },
    // low, along the crust
    { s: 6.72, at: [p + 0.25, -0.05, 0.46], az: 27, el: 20, dist: 5.4, focus: 0.2, f: 0.026, size: [2.2, 1.35], wide: { w: 0.6, h: 0.86, x: 0.08, y: -0.04 }, on: 'p', tall: { w: 1.02, h: 0.42, x: 0, gap: 0, near: true } },
    // the second gap, already on the way up
    { s: 7.10, pass: 1.4, at: [(p + r) / 2 + 0.6, 0.9, 0.5], az: 9, el: 27, dist: 11.6, focus: 0.2, f: 0.014, size: [6.2, 3.4], wide: { w: 0.74, h: 0.84, x: 0.06, y: -0.05 }, tall: { w: 1.4, h: 0.55, x: 0, y: 0.05 } },
    // plate three, straight from above: rice, chole and the border between them, on the red table. Its name is a whole screen long: one degree of roll
    // lifts the far end by a finger, so the lens rolls just enough to be alive, and the name stays between the words above and below it
    { s: 7.50, at: [r - 0.02, 0.12, 0.2], az: -3, el: 66, dist: 12.2, focus: 0.3, f: 0.0095, size: [3.9, 3.6], wide: { w: 0.55, h: 0.85, x: 0.53, y: -0.08, az: -0.8 }, on: 'r', tall: { w: 1.08, h: 0.47, x: 0, gap: 30 } },
    { s: 7.72, at: [r, 0.1, 0.2], az: 0, el: 76, dist: 12.6, focus: 0.3, f: 0.0095, size: [3.8, 3.7], wide: { w: 0.54, h: 0.84, x: 0.48, y: -0.07 }, on: 'r', tall: { w: 1.06, h: 0.46, x: 0, gap: 34 } },
    { s: 8.08, at: [r, 0.18, 0.2], az: 5, el: 82, dist: 12.4, focus: 0.3, f: 0.0095, size: [3.8, 3.7], wide: { w: 0.545, h: 0.85, x: 0.465, y: -0.068, az: 0.6 }, on: 'r', tall: { w: 1.06, h: 0.46, x: 0, gap: 30, az: 1.6 } }, // upright, the name must not turn into the header
    // and up, through the roof
    { s: ROOF, at: [r - 0.6, 2.6, 0.2], az: 8, el: 86, dist: 44, focus: 0, f: 0.004, size: [9, 9], wide: { w: 0.6, h: 0.84, x: 0, y: 0 }, tall: { w: 1.0, h: 0.6, x: 0, y: 0 }, free: true },
  ].map((key) => {
    if (!key.macro) return { ...key, az: key.az * D, el: key.el * D, roll: 0 };
    return { focus: 0, f: 0.012, ...key, ...macro[key.macro] };
  });
}

/** The plates as the camera has to deal with them: middle, height of the rim's lower edge, radius. `food`: how high it stands on them, from the front rim up. `name`: how tall the word behind them is, in lines. */
export const ROUND = {
  b: { at: [PLACE.b, 0, 0.07, 1.504], food: 1.56, name: 0.548 }, p: { at: [PLACE.p, 0, 0.07, 1.504], food: 1.44, name: 0.68 }, r: { at: [PLACE.r, 0, 0.13, 1.4], food: 0, name: 0.272 },
};
/** The lowest, the highest and the leftmost point of such a disc in the picture, as tangents from the line of sight. */
export function brim([cx, cy, cz, r], at, az, el, dist) {
  const ca = Math.cos(az); const sa = Math.sin(az); const ce = Math.cos(el); const se = Math.sin(el); let lo = 9; let hi = -9; let left = 9;
  for (let i = 0; i < 60; i++) {
    const t = (i / 30) * Math.PI; const x = cx + r * Math.cos(t) - at[0]; const y = cy + r * Math.sin(t) - at[1]; const z = cz - at[2];
    const far = dist - (sa * ce * x - ca * ce * y + se * z); const q = (se * (y * ca - x * sa) + ce * z) / far; lo = Math.min(lo, q); hi = Math.max(hi, q); left = Math.min(left, (ca * x + sa * y) / far);
  }
  return [lo, hi, left];
}
/** How much of the name the food may cover on an upright screen. Where there is little height the name gives way, not the food. */
export const hidden = (room, width, flat) => { const t = clamp((0.74 - (room.words - room.head) / width) / 0.2); return flat ? mix(0.22, 0.48, t) : mix(0.38, 0.54, t); };
/** Is there room for a pan that runs off both sides of the screen? On anything stubbier it is seen whole, it never just touches them. */
export function slim(aspect, height, room) {
  if (!room?.pan) return aspect < 0.535;
  const { at, el, dist, size, tall } = shots({ macro: {} }).find((k) => k.whole && k.s > 2); const tan = Math.max(size[1] / 2 / dist / tall.h, size[0] / 2 / dist / (tall.w * aspect)); const [lo, hi] = brim(room.pan, at, 0, el, dist);
  return ((hi - lo) / tan) * (height / 2) < room.deck - 16 - room.shout + 10;
}

/**
 * Turn a key into numbers for one screen. The words sit beside the food when it is wide, below when it is tall.
 * aspect and height describe what the visitor can see; `seen` is its share of the canvas, which on a phone
 * also reaches behind the browser's own bars. Words and picture are both composed for the visible part.
 * `room`: where the page keeps its words, in px from the top (live.js), and the pan and the word behind it.
 */
export function frame(key, aspect, height, seen = 1, room = null) {
  let f = (aspect < 1 ? key.tall : key.wide) ?? { w: 1, h: 1, x: 0, y: 0 }; const held = room && (aspect < 1 || key.on === 'sun') ? key.on : null; let el = f.el ? f.el * D : key.el; const az = f.az ? f.az * D : key.az;
  const cut = key.whole && aspect < 1 && slim(aspect, height, room);
  // the dock is a fixed strip: the shorter the window, the more of it is gone, so the food moves up and makes do with less
  if (key.wide && aspect >= 1) {
    const lift = Math.max(-0.05, Math.min(0.21, 96 / height - 0.1185));
    f = { ...f, h: f.h * (1 - lift), y: f.y + lift };
    // the wider the window, the less of it the words take: the dish moves closer to them, and its name keeps clear of the opening hours
    if (f.x > 0.29) f.x -= Math.min(0.22, 0.28 * Math.max(0, aspect - 1.6));
    if (key.low) {
      const t = clamp((480 - height) / 80);
      f = { ...f, h: f.h * mix(1, key.low.size, t), x: f.x + (key.low.x ?? 0) * t, y: f.y + key.low.y * t };
    }
  }
  if (key.whole && aspect < 1 && !cut) f = { ...f, ...key.whole };
  else if (key.tall && aspect < 1 && !held) f = { ...f, y: f.y + 0.12 * clamp((780 - height) / 230) }; // on a short phone the words need the same room as on a long one, so the picture makes way upwards
  const [w, h] = key.size; const half = height / 2; const line = aspect * height * (1 - 2 * EDGE);
  let tan = Math.max(h / 2 / key.dist / f.h, w / 2 / key.dist / (f.w * aspect));
  /** Puts the point q (a tangent from the line of sight) on this line of the page. */
  const pin = (q, px) => { f = { ...f, y: 1 - px / half - q / tan }; };
  if (held === 'sun') {
    // it stands in the water right above the words and rises into the last line of its own name
    const top = room.base - 0.12 * room.em; tan = Math.max(tan, (0.361 * half) / ((aspect < 1 ? room.lead - 15 : height - 102) - top)); pin(0.183, top);
  } else if (held === 'pan') {
    const [lo, hi] = brim(room.pan, key.at, az, el, key.dist); const [a, b] = key.s < 2 ? [room.head, room.joke - 12] : [room.shout, room.deck - 16];
    tan = Math.max(tan, ((hi - lo) * half) / (b - a + (cut ? 10 : 0))); pin((lo + hi) / 2, (a + b) / 2);
  } else if (held) {
    // the less there is between header and words, the lower the lens: the name behind the food then reaches less far down, and more of it is seen
    const { at, food, name } = ROUND[held]; const t = clamp((1.18 - (room.words - room.head) / (aspect * height)) / 0.40); const gap = f.gap * mix(1, 0.7, t) * Math.max(1, (aspect * height) / 480);
    if (food && !f.near) el -= 3 * t * D;
    const [lo, hi] = brim(at, key.at, az, el, key.dist); const floor = room.words - gap;
    if (!f.near) tan = Math.max(tan, ((food ? food / key.dist : hi - lo) * half) / (floor - room.head - (1 - hidden(room, aspect * height, !food)) * name * line));
    pin(lo, floor);
    // from this close the name behind is out of the picture. The taller the screen, the more steeply the lens looks down, so that not even its feet come back in
    if (f.near && f.over) for (let i = 0; i < 16 && (1 - f.y - brim([at[0] + 1.7, room.letters, 0, 0], key.at, az, el, key.dist)[0] / tan) * half > -10; i++) { el += D; pin(brim(at, key.at, az, el, key.dist)[0], floor); }
  }
  if (aspect >= 1 && key.on in ROUND) {
    const { at } = ROUND[key.on];
    if (f.from) f = { ...f, x: 2 * f.from - 1 - brim(at, key.at, az, el, key.dist)[2] / (tan * aspect) };
    // in a very low window the letters behind the food must not come down into the words
    else if (height <= 480 && room?.letters && at[2] < 0.13) { const [foot] = brim([at[0], room.letters, 0, 0], key.at, az, el, key.dist); const down = (1 - f.y - foot / tan) * half - (room.dish - 9); if (down > 0) f = { ...f, y: f.y + down / half }; }
  }
  if (f.bleed) f.x = 1 - (1 - 2 * f.bleed) * w / 2 / key.dist / (tan * aspect);
  return [...key.at, az, el, Math.log(key.dist), Math.log(tan / seen), f.x, f.y * seen + 1 - seen, key.roll, Math.log(1 - key.focus / key.dist), key.f];
}
