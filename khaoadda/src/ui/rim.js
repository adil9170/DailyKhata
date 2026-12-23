// Words that stay while the picture behind them changes from light to dark. Each has a double in cream,
// and an edge that runs through both at the same place: dark on one side, cream on the other (stage/tone.js says where).
import { tone } from '../stage/tone.js';

const N = 32; // columns across each word

export function rim(stage) {
  const words = [...document.querySelectorAll('.top > *, .chole')].map((el) => {
    const ink = el.firstElementChild;
    const twin = ink.cloneNode(true);
    twin.classList.add('twin');
    twin.setAttribute('aria-hidden', 'true');
    el.append(twin);
    const big = el.matches('.chole');
    // the words can change with the time of day, and the small sun moves along its arc
    if (!big) new MutationObserver(() => { twin.innerHTML = ink.innerHTML; }).observe(ink, { childList: true, characterData: true, subtree: true });
    return { el, ink, twin, big, xs: new Float32Array(N + 1), state: null };
  });

  const measure = () => {
    for (const w of words) {
      const r = w.el.getBoundingClientRect(); const more = w.big ? r.height * 0.24 : 8;
      Object.assign(w, { x: r.x, y: r.y, w: r.width, h: r.height, top: r.y - more, end: r.bottom + more });
      for (let i = 0; i <= N; i++) w.xs[i] = r.x - more + ((r.width + 2 * more) * i) / N;
      w.state = null;
    }
  };

  const step = () => {
    for (const w of words) {
      const t = stage.ready ? tone(stage, w) : null;
      const state = t ? `${t.fade.toFixed(3)}${t.cream}` : '';
      if (w.state === state) continue;
      w.state = state;
      w.ink.style.clipPath = t?.fade === 1 ? t.ink : '';
      w.twin.style.visibility = t ? 'inherit' : 'hidden';
      if (t) { w.twin.style.clipPath = t.cream; w.twin.style.opacity = t.fade; }
    }
  };
  return { measure, step };
}
