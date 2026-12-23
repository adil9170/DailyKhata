// Words move with the camera: both are functions of the same scroll position.
import { COPY } from '../stage/timeline.js';
import { clamp } from '../stage/track.js';

const outCubic = (t) => 1 - (1 - t) ** 3;
const inCubic = (t) => t ** 3;

export function words() {
  const blocks = [...document.querySelectorAll('[data-beat]')].map((el) => {
    const masked = [...el.querySelectorAll('.copy .ln > span')].map((n) => ({ n, masked: true }));
    const rest = [...el.querySelectorAll('.copy > :not(h1, h2), .facts > *, .foot > *')].map((n) => ({ n, masked: false }));
    const scrim = el.querySelector('.scrim');
    return { el, range: COPY[el.dataset.beat], lines: [...masked, ...rest], scrim, on: null };
  });

  return (s) => {
    for (const b of blocks) {
      const [a, z, c, d] = b.range;
      const on = s > a && s < d;
      if (on !== b.on) { b.on = on; b.el.classList.toggle('on', on); }
      if (!on) continue;
      if (b.scrim) b.scrim.style.opacity = (outCubic(clamp((s - a) / (z - a))) * (1 - clamp((s - c) / (d - c)))).toFixed(3);
      const n = b.lines.length;
      b.lines.forEach((line, i) => {
        const k = n > 1 ? i / (n - 1) : 0;
        const t0 = outCubic(clamp((s - a - (z - a) * 0.4 * k) / ((z - a) * 0.6)));
        // last in, first out: the details go first, the headline stays longest and leaves in one piece
        const t1 = inCubic(clamp((s - c - (d - c) * 0.3 * (line.masked ? 1 : 1 - k)) / ((d - c) * 0.7)));
        const key = Math.round((t0 - t1) * 2000);
        if (key === line.key) return;
        line.key = key;
        const y = 1 - t0 - t1;
        if (line.masked) line.n.style.transform = y ? `translate3d(0, ${(y * 118).toFixed(2)}%, 0)` : 'none';
        else {
          line.n.style.opacity = (t0 * (1 - t1)).toFixed(3);
          line.n.style.transform = y ? `translate3d(0, ${(y * 28).toFixed(2)}px, 0)` : 'none';
        }
      });
    }
  };
}
