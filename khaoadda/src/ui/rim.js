// The black pan slides in under the header. Its ink turns cream exactly where the iron is, along the rim, letter by letter.
import { clamp } from '../stage/track.js';

const N = 32; // columns across each word

export function rim(stage) {
  const root = document.querySelector('.top');
  const words = [...root.children].map((el) => {
    const ink = el.firstElementChild;
    const twin = ink.cloneNode(true);
    twin.classList.add('twin');
    twin.setAttribute('aria-hidden', 'true');
    el.append(twin);
    // the words can change with the time of day, and the small sun moves along its arc
    new MutationObserver(() => { twin.innerHTML = ink.innerHTML; }).observe(ink, { childList: true, characterData: true, subtree: true });
    return { el, ink, twin, xs: new Float32Array(N + 1), from: new Float32Array(N + 1), to: new Float32Array(N + 1), state: '' };
  });

  const measure = () => {
    for (const w of words) {
      const r = w.el.getBoundingClientRect();
      Object.assign(w, { x: r.x, y: r.y, w: r.width, h: r.height, top: r.y - 8, end: r.bottom + 8 });
      for (let i = 0; i <= N; i++) w.xs[i] = r.x - 4 + ((r.width + 8) * i) / N;
      w.state = '';
    }
  };

  const paint = (w, state, ink, twin, fade = 1) => {
    if (w.state === state) return;
    w.state = state;
    w.ink.style.clipPath = ink; w.twin.style.clipPath = twin;
    w.twin.style.visibility = twin === null ? 'hidden' : 'visible';
    w.twin.style.opacity = fade;
  };

  const step = (on, melt) => {
    for (const w of words) {
      if (!on || !stage.iron(w)) { paint(w, 'off', '', null); continue; }
      const p = (x, y) => `${(x - w.x).toFixed(1)}px ${(y - w.y).toFixed(1)}px`;
      const upper = []; const lower = [];
      for (let i = 0; i <= N; i++) { upper.push(p(w.xs[i], w.from[i])); lower.push(p(w.xs[i], w.to[i])); }
      const [x0, x1] = [w.xs[0], w.xs[N]];
      const cream = `polygon(${[...upper, ...[...lower].reverse()].join()})`;
      // under the dissolve the dark word already waits behind the cream one
      const dark = melt > 0 ? '' : `polygon(${[p(x0, w.top), p(x1, w.top), ...[...upper].reverse(), ...lower, p(x1, w.end), p(x0, w.end)].join()})`;
      const fade = clamp((0.5 - melt) / 0.2); // it changes over quickly, while the picture behind it turns from dark to light
      paint(w, cream + fade, dark, cream, fade);
    }
  };
  return { measure, step };
}
