// Joins the page to the stage: scroll in, camera and words out.
import { Stage } from './stage/stage.js';
import { BEATS, CUT, LENGTH, chapter } from './stage/timeline.js';
import { clamp, smooth } from './stage/track.js';
import { LOGO } from './logo.js';
import { words } from './ui/copy.js';
import { dock } from './ui/dock.js';
import { rim } from './ui/rim.js';

const $ = (q) => document.querySelector(q);

export async function live() {
  const root = document.documentElement;
  const story = $('#story');
  const plate = $('#bhature .copy');
  const canvas = $('#stage');
  const track = $('.track');
  const sky = $('.sky');
  const crest = $('.crest');
  const logo = $('.logo');
  const note = $('.now');
  const bye = $('.end .copy');
  const pin = $('[data-pin]');
  const hint = $('[data-hint]');
  const bar = $('.dock');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const { small, insist } = window.opening; // decided in index.html

  const say = words();
  const point = { x: 0, y: 0, front: true };
  let unit = 700;
  let width = 0;
  let height = 0;
  let seen = 0; // height never covered by the browser's own bars: words and picture are laid out in it
  let gap = 0; // top of the words under the first plate
  let place = ''; // where the invitation to turn the plate stands in this window: 'under' it, 'beside' its name or in the 'corner'
  let tall = 0; // and how high it is
  let turned = false; // has the visitor found out that plates can be turned?
  let shown = 0; // how long the invitation to try has been on screen, in seconds
  let glide = null;

  const stage = new Stage(canvas, { small, insist: insist || import.meta.env.DEV, onFrame: frame });
  const head = rim(stage);
  // someone who only came to look at the hours should not pay for the whole day: the later scenes
  // start loading at the first touch, scroll or key, or when the visitor stays for a few seconds
  stage.interest = new Promise((ok) => {
    for (const e of ['scroll', 'pointerdown', 'pointermove', 'keydown', 'touchstart']) addEventListener(e, ok, { once: true, passive: true });
    setTimeout(ok, 6000);
  });

  // stand-in photographs show once they have arrived; one that never does stays invisible
  for (const i of document.querySelectorAll('.still img')) i.addEventListener('load', () => i.classList.add('in'), { once: true });

  // ------------------------------------------------------------ scroll <-> the day
  const lvh = () => { const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;height:100lvh;width:0'; document.body.append(p); const h = p.offsetHeight; p.remove(); return h || innerHeight; };
  // everything that hangs on the size of words
  function align() {
    crest.w = crest.offsetWidth;
    gap = plate.getBoundingClientRect().top;
    // the invitation keeps one place per window, or it would jump while the camera moves. Wide windows: on the line of the dock,
    // below the opening hours, if both fit. Upright ones: at the end of the line under the name, or between plate and name
    const line = plate.querySelector('.meta');
    const end = line.lastElementChild;
    tall = hint.offsetHeight;
    if (width > seen) place = note.getBoundingClientRect().right - bar.getBoundingClientRect().right > hint.offsetWidth + 48 ? 'corner' : '';
    else place = end.offsetLeft + end.offsetWidth + 40 + hint.offsetWidth < plate.offsetWidth ? 'beside' : 'under';
    hint.className = `hint ${place}`;
    hint.style.transform = place === 'beside' ? `translate3d(0, ${(gap + line.offsetTop + (line.offsetHeight - tall) / 2).toFixed(1)}px, 0)` : 'none';
    head.measure();
  }
  function measure(force) {
    const w = root.clientWidth;
    const h = lvh();
    const v = Math.min(h, story.offsetHeight);
    if (!force && w === width && Math.abs(h - height) < 2 && Math.abs(v - seen) < 2) return;
    const s = unit && width ? scrollY / unit : null;
    width = w; height = h; seen = v;
    unit = clamp(h * (w < h ? 0.84 : 0.8), 460, 900);
    track.style.height = `${Math.ceil(LENGTH * unit + h)}px`;
    stage.resize(w, h, v);
    align();
    if (s !== null) scrollTo({ top: s * unit, behavior: 'instant' });
  }
  measure(true);
  addEventListener('resize', () => measure());
  document.fonts?.ready.then(align); // on a slow line the words arrive in another typeface first

  stage.read = () => {
    if (glide) {
      const t = clamp((performance.now() - glide.t0) / glide.ms);
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      scrollTo({ top: (glide.a + (glide.b - glide.a) * e) * unit, behavior: 'instant' });
      if (t === 1) glide = null;
    }
    return scrollY / unit;
  };
  const stop = () => { glide = null; };
  addEventListener('wheel', stop, { passive: true });
  addEventListener('touchstart', stop, { passive: true });
  addEventListener('keydown', (e) => { if (!e.target.closest?.('[data-scrub]')) stop(); });

  const seek = (s) => { stop(); scrollTo({ top: s * unit, behavior: 'instant' }); };
  function go(id, { cut = false } = {}) {
    const s = BEATS[id] ?? 0;
    const far = Math.abs(scrollY / unit - s);
    if (cut || far > 2.6) {
      // too far to fly without rushing past dinner: blink, and be there
      canvas.classList.add('dip');
      setTimeout(() => { seek(s); stage.jump(s); canvas.classList.remove('dip'); }, cut ? 0 : 230);
      return;
    }
    glide = { t0: performance.now(), ms: 900 + far * 650, a: scrollY / unit, b: s };
  }
  const beatOf = (hash) => ({ top: 'hero', kadhai: 'reveal', evening: 'end' })[hash] ?? hash;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.matches('[data-menu], [data-go]')) return;
    const id = beatOf(a.hash.slice(1));
    if (!(id in BEATS)) return;
    e.preventDefault();
    go(id);
  });
  // keyboard users: focusing something in a later chapter takes you to that chapter
  document.addEventListener('focusin', (e) => {
    const beat = e.target.closest?.('[data-beat]');
    if (beat && !beat.classList.contains('on')) go(beat.dataset.beat);
  });
  addEventListener('hashchange', () => { const id = beatOf(location.hash.slice(1)); if (id in BEATS) go(id); });
  history.scrollRestoration = 'manual';
  const first = beatOf(location.hash.slice(1));
  if (first in BEATS && first !== 'hero') { seek(BEATS[first]); stage.jump(BEATS[first]); } else scrollTo(0, 0);

  const tell = dock({ hours: stage.hours, seek, go });

  // ------------------------------------------------------------ when the machine will not play along
  /** Start the page again at this very chapter: in 3D, or in photographs for as long as this tab is open. */
  const again = (pictures) => {
    if (pictures) try { sessionStorage.setItem('pictures', '1'); } catch { return; } // cannot be remembered: slow is better than round and round
    const { id } = $(`[data-beat="${chapter(stage.s)}"]`);
    history.replaceState(null, '', id === 'top' ? location.pathname + location.search : `#${id}`);
    location.reload();
  };
  stage.onSlow = () => again(true);
  // phones do this to pages in the background, for instance while someone is looking at the map
  let patience;
  stage.onLost = (lost) => {
    clearTimeout(patience);
    if (!lost) return again(false);
    const wait = () => { if (document.hidden) document.addEventListener('visibilitychange', wait, { once: true }); else patience = setTimeout(again, 2500, true); };
    return wait();
  };

  // ------------------------------------------------------------ hands
  let hold = null;
  canvas.addEventListener('pointerdown', (e) => {
    stage.touch(e.clientX, e.clientY);
    if (!canTurn(stage.s)) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    stage.spin.held = true;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('turning');
  });
  addEventListener('pointermove', (e) => {
    if (hold && e.pointerId === hold.id) {
      const dx = (e.clientX - hold.x) / width; const dy = (e.clientY - hold.y) / height;
      const dt = Math.max(8, performance.now() - hold.t) / 1000;
      const { spin } = stage;
      const give = 1 / (1 + (Math.abs(spin.az) / 0.62) ** 4); // firmer towards the ends
      spin.az -= dx * (coarse ? 2.3 : 2.7) * give;
      spin.vaz = clamp(spin.vaz * 0.6 - (dx / dt) * 0.4 * 1.6, -2.2, 2.2);
      if (!coarse) spin.el = clamp(spin.el + dy * 0.9, -0.16, 0.24);
      hold.x = e.clientX; hold.y = e.clientY; hold.t = performance.now();
      if (Math.abs(spin.az) > 0.12) turned = true;
    } else if (e.pointerType === 'mouse') {
      stage.look.tx = (e.clientX / width) * 2 - 1; stage.look.ty = (e.clientY / height) * 2 - 1;
      if (stage.s < 2.4) stage.touch(e.clientX, e.clientY);
    }
  }, { passive: true });
  const release = (e) => { if (hold && e.pointerId === hold.id) { hold = null; stage.spin.held = false; canvas.classList.remove('turning'); } };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  const canTurn = (s) => (s > 3.6 && s < 4.5) || (s > 5.6 && s < 6.5) || (s > 7.6 && s < 8.45) || (s > 10.1 && s < 11.2);

  // ------------------------------------------------------------ once per frame
  const was = {};
  let waited = false;
  const set = (key, value, apply) => { if (was[key] !== value) { was[key] = value; apply(value); } };
  function frame(dt = 0) {
    const { s, hour } = stage;
    say(s);
    tell(s, hour);
    set('turn', canTurn(s), (v) => canvas.classList.toggle('can-turn', v));
    head.step(stage.ready && s > 1.4 && stage.melt < 1, stage.melt);
    set('blocked', stage.ready && stage.blocked, (v) => {
      canvas.classList.toggle('dip', v);
      root.classList.toggle('wait', v);
      if (waited) { root.classList.add('met'); setTimeout(() => root.classList.remove('met'), 900); }
      waited = v;
    });
    set('past', s > CUT, (v) => sky.classList.toggle('counter', v));

    // a name tag on the orange shop
    const p = stage.ready && stage.sets.c ? smooth(10.12, 10.38, s) * (1 - smooth(11.12, 11.35, s)) : 0;
    if (p > 0) { stage.project(stage.sets.c.roof, point); pin.style.transform = `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0)`; }
    set('pin', p.toFixed(2), (v) => { pin.style.opacity = v; });

    const q = place && stage.ready && !turned ? smooth(3.8, 3.95, s) * (1 - smooth(4.2, 4.34, s)) : 0;
    if (q > 0 && place === 'under') {
      stage.front(point);
      const y = point.y + Math.min(36, (gap + 8 - point.y - tall) / 2); // in the middle of the gap, but never far from the plate
      hint.style.transform = `translate3d(${point.x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateX(-50%)`;
    }
    set('hint', q.toFixed(2), (v) => { hint.style.opacity = v; });
    // and to show what it means, the plate turns a little by itself, once
    if (q > 0.98 && Math.abs(stage.goal - s) < 0.01) { const before = shown; shown += dt; if (before < 0.9 && shown >= 0.9) stage.spin.vaz = -0.62; }

    // one mark at a time: the header clears before the big one comes down with the sun
    const clear = 1 - smooth(11.4, 11.54, s);
    set('logo', clear.toFixed(2), (v) => { logo.style.opacity = v; logo.style.visibility = v > 0 ? '' : 'hidden'; });
    // the first and the last screen say it themselves, in larger words
    set('note', (clear * smooth(0.62, 0.86, s)).toFixed(2), (v) => { note.style.opacity = v; });

    // the day ends where the logo says it does: the sun is the dot on its arc
    const e = smooth(11.52, 11.9, s);
    if (e > 0) {
      stage.sun(point);
      const k = crest.w / 2487;
      const { cx, cy, r } = LOGO.arc; const a = (LOGO.arc.to * Math.PI) / 180;
      const x = point.x - (cx + r * Math.cos(a) + 6) * k; const y = point.y - (cy - r * Math.sin(a) + 6) * k;
      crest.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      bye.style.transform = `translate3d(0, ${(y + 640 * k + Math.max(12, height * .022)).toFixed(1)}px, 0)`;
      crest.arc ??= crest.querySelector('.mark-arc');
      crest.arc.style.strokeDasharray = `${smooth(11.6, 12.26, s).toFixed(4)} 1`;
    }
    set('crest', e.toFixed(3), (v) => { crest.style.opacity = v; });
  }

  let covering;
  const cover = (on) => {
    clearTimeout(covering);
    if (on) covering = setTimeout(() => { stage.covered = true; }, 600); else stage.covered = false;
  };

  if (import.meta.env.DEV) {
    // test hook: settle everything at scroll position s and draw one frame
    window.stage = stage;
    window.go = (at, t = 7) => {
      const { pace } = stage; if (pace.ratio !== pace.max) stage.sharpen(pace.set(pace.max)); // a slow test machine has traded it away by now
      stage.frozen = true; stage.born = 0; stage.time = t; seek(at); stage.goal = at; stage.jump(at);
      for (let i = 0; i < 90; i++) { stage.goal = at; stage.step(0.05); }
      stage.time = t; stage.step(0.0001); stage.draw(); frame();
      return stage.stats();
    };
    // or scroll steadily to `to` in `secs`, the way a hand would, and draw where that leaves us
    window.run = async (to, secs) => {
      const from = stage.goal; const n = Math.round(secs * 60);
      for (let i = 1; i <= n; i++) { const g = from + ((to - from) * i) / n; stage.goal = g; stage.time += 1 / 60; stage.step(1 / 60); }
      seek(to);
      await new Promise((ok) => { requestAnimationFrame(() => { stage.draw(); frame(); requestAnimationFrame(ok); }); });
      return { ...stage.stats(), fall: stage.fall, drop: stage.drop };
    };
  }
  // resolves as soon as the first scene is on screen; the rest keeps arriving behind it
  await new Promise((ok, fail) => {
    stage.onReady = () => {
      canvas.classList.add('on');
      for (const i of document.querySelectorAll('.plates img')) i.loading = 'eager'; // the menu is one tap away: have it ready
      ok();
    };
    stage.load().catch((e) => { if (stage.ready) console.warn('A later scene did not load.', e); else fail(e); });
  });
  return { go, cover, stage };
}
