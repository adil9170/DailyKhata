// Words move with the camera: both are functions of the same scroll position. Each group of words comes line by line from
// behind an edge, and while it is there it travels a little, as something does that stands closer to the lens than the food.
import { COPY, TIGHT } from '../stage/timeline.js';
import { clamp } from '../stage/track.js';

const outCubic = (t) => 1 - (1 - t) ** 3;
const inCubic = (t) => t ** 3;
const DEPTH = { joke: 0.07, joke1: 0.07, bhature: 0.05, how: 0.09, puri: 0.05, rice: 0.05, reveal: 0.05, rise: 0.12, place: 0.09, people: 0.09, adda: 0.09, find: 0.045 };

/**
 * Sets paragraphs line by line, exactly where the browser has broken them, so that every line can move on its own.
 * All are written first and read afterwards: so the browser lays the page out once, and not once more for every paragraph.
 */
function lay(list) {
  for (const p of list) p.textContent = (p.said ??= p.textContent.replace(/\s+/g, ' ').trim());
  const r = document.createRange();
  const all = list.map((p) => {
    const { said } = p; const node = p.firstChild; const rows = []; let top = -1e9; let from = 0;
    for (const m of said.matchAll(/\S+/g)) {
      r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); const y = r.getBoundingClientRect().top;
      if (y > top + 4) { if (m.index) rows.push(said.slice(from, m.index)); from = m.index; top = y; }
    }
    return [...rows, said.slice(from)];
  });
  list.forEach((p, i) => p.replaceChildren(...all[i].flatMap((row) => { const a = document.createElement('span'); const b = document.createElement('span'); a.className = 'ln'; b.textContent = row; a.append(b); return [a, ' ']; })));
}

export function words(unit) {
  let blocks = [];
  /** Finds the lines anew: after a change of width, of typeface, or of what the page says. */
  const measure = () => {
    lay([...document.querySelectorAll('[data-say] .story, .story[data-say]')]);
    const tight = matchMedia('(max-aspect-ratio: 1/1), (max-height: 480px)').matches; // a phone, upright or on its side: no room for words to travel
    blocks = [...document.querySelectorAll('[data-say]')].map((el) => {
      const items = [...el.children].flatMap((n) => {
        const own = n.matches('.ln') ? [n] : [...n.querySelectorAll('.ln')];
        return own.length ? own.map((l) => ({ n: l.firstElementChild, masked: true, twin: l.matches('.twin'), head: n.matches('h1, h2') || !!el.closest('h2') })) : [{ n, masked: false }];
      });
      const key = el.dataset.say; const range = (tight && TIGHT[key]) || COPY[key]; const flat = !(key in DEPTH) || tight; if (flat) el.style.translate = ''; // the device may just have been turned
      return { el, beat: el.closest('[data-beat]'), key, range, items, depth: flat ? 0 : DEPTH[key], rest: (range[1] + range[2]) / 2, on: null };
    });
  };

  const say = (s) => {
    const live = new Set(); const lift = Math.min(28, unit() * 0.036);
    for (const b of blocks) {
      const [a, z, c, d] = b.range; const on = s > a && s < d;
      if (on !== b.on) { b.on = on; b.el.classList.toggle('on', on); }
      if (!on) continue;
      if (b.beat) live.add(b.beat);
      if (b.depth) b.el.style.translate = `0 ${(-clamp(s - b.rest, -1, 1) * b.depth * unit()).toFixed(1)}px`;
      const n = b.items.filter((i) => !i.twin).length;
      b.items.forEach((line, i) => {
        const k = n > 1 && !line.twin ? i / (n - 1) : 0;
        const t0 = outCubic(clamp((s - a - (z - a) * 0.5 * k) / ((z - a) * 0.5)));
        // last in, first out: the details go first, a headline stays longest and leaves in one piece
        const t1 = inCubic(clamp((s - c - (d - c) * 0.3 * (line.head ? 1 : 1 - k)) / ((d - c) * 0.7)));
        const key = Math.round((t0 - t1) * 2000);
        if (key === line.key) return;
        line.key = key;
        const y = 1 - t0 - t1;
        if (line.masked) line.n.style.transform = y ? `translate3d(0, ${(y * 122).toFixed(2)}%, 0)` : 'none';
        else {
          line.n.style.opacity = (t0 * (1 - t1)).toFixed(3);
          line.n.style.transform = y ? `translate3d(0, ${(y * lift).toFixed(2)}px, 0)` : 'none';
        }
      });
    }
    for (const el of (say.beats ??= [...document.querySelectorAll('[data-beat]')])) { const on = live.has(el); if (on !== el.on) { el.on = on; el.classList.toggle('on', on); } }
  };
  say.measure = measure;
  return say;
}
