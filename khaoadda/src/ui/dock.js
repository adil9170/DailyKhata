// The dock's clock: the arc from the logo, with the sun on it. It tells the time of day in
// the story, and dragging the sun travels through the page.
import { BEATS, LENGTH, chapter } from '../stage/timeline.js';
import { clamp } from '../stage/track.js';
import { LOGO } from '../logo.js';
import { clock } from '../clock.js';

const D = Math.PI / 180;
const NAMES = { hero: 'Sunrise', reveal: 'The kadhai', bhature: 'Chole Bhature', puri: 'Chole Puri', rice: 'Chole Rice', air: 'Wadala', find: 'Find us', end: 'Sunset' };

export function dock({ hours, seek, go }) {
  const el = document.querySelector('.clock');
  const sun = el.querySelector('.sun');
  const past = el.querySelector('.past');
  const time = el.querySelector('[data-time]');
  const name = el.querySelector('[data-name]');
  const beads = [...el.querySelectorAll('.bead')].map((n) => ({ n, p: +n.dataset.p, done: false }));
  const range = el.querySelector('[data-scrub]');
  const small = document.querySelectorAll('.logo .mark-sun');
  const { cx, cy, r, from, to } = LOGO.arc;
  let held = false;
  let aim = 0; // where the hand has moved the sun
  let last = -1;
  let dot = -1; // where the small suns in the logos stand
  let rest = 0; // pictures since the sun last moved

  const list = Object.keys(BEATS);
  const toScroll = (p) => { // hours run at their own pace, so invert the curve
    let lo = 0; let hi = LENGTH;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (hours.at(mid)[0] < 6 + p * 12) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };

  const hold = (on) => { held = on; el.classList.toggle('held', on); };
  // Moving the slider makes the browser lay out the page again. Nobody sees it, so it follows when the sun comes to rest, or a hand comes near.
  const follow = () => { if (!held && state.p !== undefined) range.value = state.p * 1000; };
  range.addEventListener('pointerdown', () => { follow(); aim = state.s; hold(true); });
  range.addEventListener('focus', follow);
  for (const e of ['pointerup', 'pointercancel', 'blur']) range.addEventListener(e, () => hold(false));
  range.addEventListener('input', () => { aim = toScroll(range.value / 1000); seek(aim); });
  // let go of the sun and the day settles on the nearest chapter, never on an empty moment in between
  range.addEventListener('change', () => { hold(false); go(chapter(toScroll(range.value / 1000))); });
  range.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, PageDown: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: -1 }[e.key];
    const i = list.indexOf(chapter(state.s));
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : step ? clamp(i + step, 0, list.length - 1) : null;
    if (next === null) return;
    e.preventDefault();
    go(list[next]);
  });

  const state = { s: 0 };
  return (s, hour) => {
    state.s = s;
    const p = clamp((hour - 6) / 12);
    const key = Math.round(p * 1500);
    if (key === last) { if (++rest === 6) follow(); return; }
    last = key; rest = 0; state.p = p;
    const a = (149.25 - p * 118.5) * D;
    const x = 74 + 52 * Math.cos(a); const y = 74.8 - 52 * Math.sin(a);
    sun.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    for (const b of beads) { const done = p >= b.p - 0.004; if (done !== b.done) { b.done = done; b.n.classList.toggle('done', done); } }
    past.style.strokeDasharray = `${p.toFixed(4)} 2`; // 2: longer than the arc, or a dot would show at its far end
    past.style.strokeOpacity = clamp(p * 13 - 1).toFixed(2); // not before it is clear of the sun, or it hangs there like a drip
    const step = Math.round(p * 180); // a quarter of a pixel each
    if (step !== dot) { dot = step; const b = (from + (to - from) * (step / 180)) * D; for (const n of small) { n.setAttribute('cx', (cx + r * Math.cos(b)).toFixed(1)); n.setAttribute('cy', (cy - r * Math.sin(b)).toFixed(1)); } }
    // the story's own time of day; once the lamps are on it is simply sunset, so that nobody reads an hour there as closing time
    const late = hour > 17.55;
    const text = late ? NAMES.end : clock(Math.round(hour * 12) / 12, { full: true });
    if (time.textContent !== text) { time.textContent = text; range.setAttribute('aria-valuetext', late ? text : `${text}, ${NAMES[chapter(s)]}`); }
    const here = NAMES[chapter(held ? aim : s)]; // the chapter it will settle on when let go
    if (name.textContent !== here) name.textContent = here;
  };
}
