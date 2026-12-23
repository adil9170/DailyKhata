// What time is it at the counter? Opening status and today's real sunrise, both for Mumbai.
import { clock } from '../clock.js';
import { site } from '../content.js';

const H = 3600e3;
const { open, close, closedOn } = site.hours;

/** A Date whose UTC fields read as the wall clock in Mumbai (India has no daylight saving). */
export function mumbai() {
  const fake = import.meta.env.DEV && new URLSearchParams(location.search).get('now'); // e.g. ?now=2026-12-23T08:10
  return new Date(fake ? Date.parse(`${fake}Z`) : Date.now() + 5.5 * H);
}

const span = (min) => {
  const h = Math.floor(min / 60);
  const m = Math.ceil(min % 60);
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
};

export function status(d = mumbai()) {
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  const shut = (day) => closedOn?.includes(day % 7);
  const today = d.getUTCDay();
  if (!shut(today) && h >= open && h < close) {
    const left = (close - h) * 60;
    return left <= 45 ? { open: true, text: 'Open now', more: `, closes in ${span(left)}`, brief: `, till ${clock(close)}` } : { open: true, text: `Open now, till ${clock(close)}` };
  }
  if (!shut(today) && h < open) {
    const wait = (open - h) * 60;
    return wait <= 180 ? { open: false, text: `Opens at ${clock(open)}`, more: `, in ${span(wait)}` } : { open: false, text: `Opens at ${clock(open)}` };
  }
  if (shut(today) || shut(today + 1)) {
    let k = 1;
    while (k < 7 && shut(today + k)) k++;
    const name = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][(today + k) % 7];
    return { open: false, text: `Opens ${k === 1 ? 'tomorrow' : name} at ${clock(open)}` };
  }
  return { open: false, text: `Opens at ${clock(open)}` };
}

/** Sunrise in hours, Indian time (NOAA solar equations, good to about a minute). */
export function sunrise(d = mumbai(), { lat, lng } = site.geo) {
  const R = Math.PI / 180;
  const day = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const g = ((2 * Math.PI) / 365) * (day - 1 + (6 - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * R) / (Math.cos(lat * R) * Math.cos(dec)) - Math.tan(lat * R) * Math.tan(dec)) / R;
  return (720 - 4 * (lng + ha) - eq + 330) / 60;
}

export function keepTime() {
  const root = document.documentElement;
  const now = document.querySelector('[data-now]');
  const text = now.querySelector('span');
  const sun = document.querySelector('[data-sunrise]');
  sun.innerHTML = `Today the sun <br class="tall"/>is up at ${clock(sunrise(), { full: true, half: false })}`;
  let last = '';
  const tick = () => {
    const s = status();
    root.classList.toggle('open', s.open);
    // the exact countdown needs room: a narrow header shows the short form
    const html = s.text + (s.more ? `<span class="more">${s.more}</span>` : '') + (s.brief ? `<span class="brief">${s.brief}</span>` : '');
    if (html !== last) { last = html; text.innerHTML = html; }
  };
  tick();
  setInterval(tick, 15000);
}
