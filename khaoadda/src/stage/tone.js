// Which of its two colours a word of the page wears. Dark where the picture behind it is light, cream where it is dark:
// the header, and the "Chole" that stays, change over exactly along the edge that passes behind them, letter by letter.
import { BACK, PAINT, TABLE, WALL } from './set.js';
import { CUT, PARTED, ROOF } from './timeline.js';
import { clamp, smooth } from './track.js';
import { late } from '../wadala/flight.js';

/** Direction of the line of sight through a point of the page, straight from the matrices of whichever camera is filming. */
function sight({ eye, width, height }, px, py, d) {
  const { elements: P } = eye.projectionMatrix; const { elements: M } = eye.matrixWorld;
  const x = ((px / width) * 2 - 1 + P[8]) / P[0]; const y = (1 - (py / height) * 2 + P[9]) / P[5];
  d[0] = M[0] * x + M[4] * y - M[8]; d[1] = M[1] * x + M[5] * y - M[9]; d[2] = M[2] * x + M[6] * y - M[10];
  return d;
}
const d = [0, 0, 0];

/** On the counter: is it the red table, the red wall or, for the big word, the orange wall? */
function deep(stage, px, py, big) {
  sight(stage, px, py, d); const c = stage.eye.position;
  if (d[2] < -1e-4) {
    const t = -c.z / d[2]; const x = c.x + d[0] * t; const y = c.y + d[1] * t; const red = x > TABLE[0] && x < TABLE[1];
    if (y < (red ? TABLE[3] : BACK)) return red;
  }
  if (d[1] <= 0) return false;
  const x = c.x + (d[0] * (WALL - c.y)) / d[1];
  return (x > PAINT.r.x[0] && x < PAINT.r.x[1]) || (big && x > PAINT.p.x[0] && x < PAINT.p.x[1]);
}

const point = (w, x, y) => `${(x - w.x).toFixed(1)}px ${(y - w.y).toFixed(1)}px`;
const all = (w) => [w.x - 9, w.top, w.x + w.w + 9, w.end];
const box = (w, [x0, y0, x1, y1]) => `polygon(${[point(w, x0, y0), point(w, x1, y0), point(w, x1, y1), point(w, x0, y1)].join()})`;

/** Upright strips: every stretch between two edges, each edge found at the top and at the bottom of the word. */
function strips(w, test) {
  const { xs, top, end } = w; const n = xs.length; const mid = (top + end) / 2; const on = []; for (let i = 0; i < n; i++) on.push(test(xs[i], mid));
  if (!on.some(Boolean)) return null; if (on.every(Boolean)) return { cream: box(w, all(w)), ink: 'polygon(0 0)' };
  const edge = (i, y) => { // between column i and i + 1, looking a little further to both sides because walls lean with the lens
    let a = xs[Math.max(0, i - 2)]; let b = xs[Math.min(n - 1, i + 3)]; const from = on[i]; if (test(a, y) !== from) return a; if (test(b, y) === from) return b;
    for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (test(m, y) === from) a = m; else b = m; } return (a + b) / 2;
  };
  const parts = [[], []]; let was = [xs[0], xs[0]];
  for (let i = 0; i < n; i++) if (i === n - 1 || on[i] !== on[i + 1]) { const at = i === n - 1 ? [xs[i], xs[i]] : [edge(i, top), edge(i, end)]; parts[+on[i]].push([was, at]); was = at; }
  const path = (list) => { // several pieces in one outline: out along a line without width, and back
    if (!list.length) return 'polygon(0 0)'; const home = point(w, list[0][0][0], top);
    return `polygon(${list.flatMap(([a, b]) => [point(w, a[0], top), point(w, b[0], top), point(w, b[1], end), point(w, a[1], end), point(w, a[0], top)]).concat(home).join()})`;
  };
  return { cream: path(parts[1]), ink: path(parts[0]) };
}

/** Everything below a line (or above it), the line given column by column. */
function below(w, line, turn) {
  const { xs, top, end } = w; const n = xs.length; let any = false; let every = true;
  for (const y of line) { any ||= turn ? y > top : y < end; every &&= turn ? y >= end : y <= top; }
  if (!any) return null; if (every) return { cream: box(w, all(w)), ink: 'polygon(0 0)' };
  const edge = [...xs].map((x, i) => point(w, x, clamp(line[i], top, end))); const side = (y) => [point(w, xs[n - 1], y), point(w, xs[0], y)];
  const [lower, upper] = [`polygon(${[...edge, ...side(end)].join()})`, `polygon(${[...edge, ...side(top)].join()})`];
  return turn ? { cream: upper, ink: lower } : { cream: lower, ink: upper };
}

/** → null: all dark. Otherwise the outline of the cream part, that of the dark one, and how far the change has got. */
export function tone(stage, w) {
  const { s, melt, height, world } = stage; let r = null; let fade = 1;
  if (stage.up) {
    const k = smooth(0.15, 0.20, late(stage.u)); // the sun is down: the sky is dark too
    if (k > 0) return { ...{ cream: box(w, all(w)), ink: 'polygon(0 0)' }, fade: k };
    const { elements: P } = stage.eye.projectionMatrix; const { elements: M } = stage.eye.matrixWorld;
    if (M[6] < 0.05) r = { cream: box(w, all(w)), ink: 'polygon(0 0)' }; // straight down
    else r = below(w, [...w.xs].map((px) => { const x = ((px / stage.width) * 2 - 1 + P[8]) / P[0]; const y = (M[10] - 0.07 - M[2] * x) / M[6]; return ((1 + P[9] - y * P[5]) / 2) * height; }));
  } else if (s < CUT || melt < 1) {
    fade = smooth(0.76, 0.86, s) * clamp((0.5 - melt) / 0.2); if (!fade) return null; // the kitchen is dark; under the dissolve the dark word already waits behind the cream one
    const loaf = s > 2.3 ? stage.loaf() : null; if (!loaf) return { cream: box(w, all(w)), ink: 'polygon(0 0)', fade };
    r = below(w, [...w.xs].map((x) => { if (loaf(x, w.top)) return w.top; let a = w.top; let b = w.end; if (!loaf(x, b)) return b; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (loaf(x, m)) b = m; else a = m; } return b; }), true);
  } else {
    r = strips(w, (x, y) => deep(stage, x, y, w.big && s < PARTED[1])); if (w.big && s < PARTED[1]) fade = 1 - smooth(...PARTED, s);
  }
  if (!r) return null;
  if (Math.abs(s - ROOF) < 0.4 && stage.cloth?.visible) { const u = stage.cloth.material.uniforms; fade *= 1 - smooth(-0.16, 0.16, u.uEdge.value - 1 + ((w.top + w.end) / height)) * u.uShow.value; }
  return fade > 0 ? { ...r, fade } : null;
}
