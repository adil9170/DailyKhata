// What time is it at the counter? The opening time and today's real sunrise, both for Mumbai.
import { clock } from '../clock.js';
import { site } from '../content.js';

const H = 3600e3;
const { open, closedOn } = site.hours;

/** A Date whose UTC fields read as the wall clock in Mumbai (India has no daylight saving). */
export function mumbai() {
  const fake = import.meta.env.DEV && new URLSearchParams(location.search).get('now'); // e.g. ?now=2026-12-23T08:10
  return new Date(fake ? Date.parse(`${fake}Z`) : Date.now() + 5.5 * H);
}

const span = (min) => {
  const h = Math.floor(min / 60);
  const m = Math.ceil((min % 60) - 1e-6);
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
};

/** Early birds get a countdown. After that the line only says what is always true: when the day starts. */
export function status(d = mumbai()) {
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  const shut = (day) => closedOn?.includes(day % 7);
  const today = d.getUTCDay();
  if (shut(today)) {
    let k = 1;
    while (k < 7 && shut(today + k)) k++;
    const name = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][(today + k) % 7];
    return { text: `Opens ${k === 1 ? 'tomorrow' : name} at ${clock(open)}` };
  }
  const wait = (open - h) * 60;
  return wait > 0 && wait <= 180 ? { text: `Opens at ${clock(open)}`, wait: span(wait) } : { text: `Open from ${clock(open)}` };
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

/** This morning's sunrise, and from noon on the next one: the one to look forward to. */
export const dawn = (d = mumbai()) => sunrise(d.getUTCHours() < 12 ? d : new Date(+d + 24 * H));

export function keepTime() {
  const now = document.querySelector('[data-now]');
  const lead = document.querySelector('[data-sunrise]');
  const say = (el, html) => { if (el.innerHTML !== html) { el.innerHTML = html; el.dispatchEvent(new Event('said')); } };
  const phrases = (...p) => p.map((l) => `<span class="own">${l}</span>`).join(' ');
  let told = '';
  const tick = () => {
    const d = mumbai();
    const { text, wait } = status(d);
    const up = dawn(d);
    const ours = clock(open, { half: false });
    const sun = clock(up, { full: true, half: false });
    say(now, wait ? `${text}<span class="more">, in ${wait}</span>` : text);
    // today's real sunrise, and from noon on the next one. For a few days in June it is as early as we are
    const day = d.getUTCHours() < 12 ? 'Today' : 'Tomorrow';
    const line = [`${day} the sun comes up at ${sun}.`, Math.round(up * 60) > Math.round(open * 60) ? `Ours is up at ${ours}.` : 'So does ours.'];
    if (told !== line.join()) { told = line.join(); say(lead, phrases(...line)); }
  };
  tick();
  setInterval(tick, 15000);
}
