// The dock's clock: the arc from the logo, with the sun on it. It tells the time of day in
// the story, and dragging the sun travels through the page.
import { BEATS, LENGTH } from '../stage/timeline.js';
import { clamp } from '../stage/track.js';
import { LOGO } from '../logo.js';
import { clock } from '../clock.js';

const D = Math.PI / 180;
const NAMES = { hero: 'Sunrise', reveal: 'The kadhai', bhature: 'Chole Bhature', puri: 'Chole Puri', rice: 'Chole Rice', find: 'Find us', end: 'Sunset' };

export function dock({ hours, seek, go }) {
  const el = document.querySelector('.clock');
  const sun = el.querySelector('.sun');
  const past = el.querySelector('.past');
  const time = el.querySelector('[data-time]');
  const range = el.querySelector('[data-scrub]');
  const small = document.querySelector('.logo .mark-sun');
  const { cx, cy, r, from, to } = LOGO.arc;
  let held = false;
  let last = -1;

  const list = Object.entries(BEATS);
  const at = (s) => list.reduce((best, b) => (Math.abs(b[1] - s) < Math.abs(best[1] - s) ? b : best))[0];
  const toScroll = (p) => { // hours run at their own pace, so invert the curve
    let lo = 0; let hi = LENGTH;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (hours.at(mid)[0] < 6 + p * 12) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };

  range.addEventListener('pointerdown', () => { held = true; });
  for (const e of ['pointerup', 'pointercancel', 'blur', 'change']) range.addEventListener(e, () => { held = false; });
  range.addEventListener('input', () => seek(toScroll(range.value / 1000)));
  range.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, PageDown: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: -1 }[e.key];
    const i = list.findIndex(([id]) => id === at(state.s));
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : step ? clamp(i + step, 0, list.length - 1) : null;
    if (next === null) return;
    e.preventDefault();
    go(list[next][0]);
  });

  const state = { s: 0 };
  return (s, hour) => {
    state.s = s;
    const p = clamp((hour - 6) / 12);
    const key = Math.round(p * 1500);
    if (key === last) return;
    last = key;
    const a = (149.25 - p * 118.5) * D;
    const x = 74 + 52 * Math.cos(a); const y = 74.8 - 52 * Math.sin(a);
    sun.style.transform = `translate(${(x - 29.3).toFixed(2)}px, ${(y - 48.2).toFixed(2)}px)`;
    past.style.strokeDasharray = `${p.toFixed(4)} 1`;
    const b = (from + (to - from) * p) * D;
    small.setAttribute('cx', (cx + r * Math.cos(b)).toFixed(1)); small.setAttribute('cy', (cy - r * Math.sin(b)).toFixed(1));
    const text = clock(Math.round(hour * 12) / 12, { full: true });
    if (time.textContent !== text) { time.textContent = text; range.setAttribute('aria-valuetext', `${text}, ${NAMES[at(s)]}`); }
    if (!held) range.value = p * 1000;
  };
}
