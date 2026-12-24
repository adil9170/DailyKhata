// Joins the page to the stage: scroll in, camera and words out.
import { Stage } from './stage/stage.js';
import { BEATS, CUT, LENGTH, chapter, scroll, story as at } from './stage/timeline.js';
import { clamp, mix, smooth } from './stage/track.js';
import { words } from './ui/copy.js';
import { dock } from './ui/dock.js';
import { rim } from './ui/rim.js';

const $ = (q) => document.querySelector(q);

const BASE = 0.6845; // from the top of a headline's line to the foot of its letters, in em: half of (line height .86 + ascent 1.143 - descent .634)

export async function live() {
  const root = document.documentElement;
  const story = $('#story');
  const plate = $('#bhature .copy');
  const chole = $('.chole');
  const canvas = $('#stage');
  const track = $('.track');
  const sky = $('.sky');
  const note = $('.now');
  const title = $('#title');
  const hint = $('[data-hint]');
  const bar = $('.dock');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const { small, insist } = window.opening; // decided in index.html

  let unit = 700;
  const say = words(() => unit);
  let width = 0;
  let height = 0;
  let seen = 0; // height never covered by the browser's own bars: words and picture are laid out in it
  let place = ''; // where the invitation to turn the plate stands in this window: 'beside' the facts under its name or in the 'corner'
  let turned = false; // has the visitor found out that plates can be turned?
  let hush = 14.36; // from here on the chapters say the opening time themselves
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

  // where a scene is not there yet, the photograph of the nearest moment stands in. It shows once it has arrived; one that never does stays invisible
  const shots = [...document.querySelectorAll('.shot')].map((el) => ({ el, s: +el.dataset.at }));
  for (const i of document.querySelectorAll('.still img')) i.addEventListener('load', () => i.classList.add('in'), { once: true });

  // ------------------------------------------------------------ scroll <-> the day
  const here = () => at(scrollY / unit);
  const pull = (y) => scrollTo({ top: y * unit, behavior: 'instant' });
  const put = (s) => pull(scroll(s));
  const lvh = () => { const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;height:100lvh;width:0'; document.body.append(p); const h = p.offsetHeight; p.remove(); return h || innerHeight; };
  // everything that hangs on the size of words
  function align() {
    say.measure();
    // Where the words are, in px from the top of the page. offsetTop does not see that some of them are on the move
    const c = chole.getBoundingClientRect(); const top = (q) => { let n = $(q); let y = 0; while (n && n !== root) { y += n.offsetTop; n = n.offsetParent; } return y; };
    const lines = [...title.querySelectorAll('.ln')]; const last = lines.at(-1).getBoundingClientRect(); const size = parseFloat(getComputedStyle(title).fontSize);
    stage.fit({
      left: c.left, right: c.right, bottom: c.bottom, head: $('.top').offsetHeight + 4, words: c.top, em: size, base: last.top + (0.12 + BASE) * size, lead: top('.hero .lead'), joke: top('.joke'), deck: top('.reveal .copy'), dish: Math.min(...['bhature', 'puri', 'rice'].map((id) => top(`#${id} .copy`))),
      place: top('.air .place') + $('.air .place').offsetHeight, find: top('.find .copy'), bye: top('.end .copy') + $('.end .copy').offsetHeight, facts: top('.end .facts'),
    });
    // the headline is built a second time in the scene, letter for letter. The box of a line does not move with its letters
    const em = parseFloat(getComputedStyle(title).fontSize);
    stage.lines([...title.querySelectorAll('.ln')].map((l) => { const r = l.getBoundingClientRect(); return { x: r.left + 0.14 * em, base: r.top + (0.12 + BASE) * em, em }; }));
    hush = $('.find .go-row .fact').offsetWidth ? 14.36 : 15.84;
    // the invitation keeps one place per window, or it would jump while the camera moves. Wide windows: on the line of the dock,
    // below the opening hours, if both fit. Upright ones: at the end of the last line under the name
    const line = plate.querySelector('.meta');
    if (width > seen) place = note.getBoundingClientRect().right - bar.getBoundingClientRect().right > hint.offsetWidth + 48 ? 'corner' : '';
    else place = 'beside';
    hint.className = `hint ${place}`;
    hint.style.transform = place === 'beside' ? `translate3d(0, ${(plate.getBoundingClientRect().top + line.offsetTop + (line.offsetHeight - hint.offsetHeight) / 2).toFixed(1)}px, 0)` : 'none';
    head.measure();
  }
  function measure(force) {
    const w = root.clientWidth;
    const h = lvh();
    const v = Math.min(h, story.offsetHeight);
    if (!force && w === width && Math.abs(h - height) < 2 && Math.abs(v - seen) < 2) return;
    const s = unit && width ? stage.goal : null; // as last drawn: the browser has already cut the page's position to the new window
    width = w; height = h; seen = v;
    unit = clamp(h * (w < h ? 0.84 : 0.8), 460, 900);
    track.style.height = `${Math.ceil(scroll(LENGTH) * unit + h)}px`;
    stage.resize(w, h, v);
    align();
    if (s !== null) put(s);
  }
  measure(true);
  addEventListener('resize', () => measure());
  document.fonts?.ready.then(align); // on a slow line the words arrive in another typeface first
  $('[data-sunrise]').addEventListener('said', align);

  stage.read = () => {
    if (glide) {
      const t = clamp((performance.now() - glide.t0) / glide.ms);
      pull(mix(glide.a, glide.b, smooth(0, 1, t)));
      if (t === 1) glide = null;
    }
    return here();
  };
  const stop = () => { glide = null; };
  // a mouse wheel turns in steps. The picture follows those more softly, so that they become one movement; a trackpad and a finger are steady by themselves
  let turn = 0;
  addEventListener('wheel', (e) => {
    stop();
    const step = e.deltaMode ? 100 : Math.abs(e.deltaY); const pause = e.timeStamp - turn; turn = e.timeStamp;
    if (step < 40) stage.soft = false; else if (pause > 24) stage.soft = true; // a flick across a trackpad also comes in large steps, but far closer together
  }, { passive: true });
  addEventListener('touchstart', () => { stop(); stage.soft = false; }, { passive: true });
  addEventListener('keydown', (e) => { if (!e.target.closest?.('[data-scrub]')) stop(); });

  const seek = (s) => { stop(); put(s); };
  function go(id, { cut = false } = {}) {
    const s = BEATS[id] ?? 0;
    const far = Math.abs(here() - s);
    if (cut || far > 2.6) {
      // too far to fly without rushing past dinner: blink, and be there
      canvas.classList.add('dip');
      setTimeout(() => { seek(s); stage.jump(s); canvas.classList.remove('dip'); }, cut ? 0 : 230);
      return;
    }
    const a = scrollY / unit; const b = scroll(s); // along the page, so that the lens keeps its pace
    glide = { t0: performance.now(), ms: 1000 + Math.abs(b - a) * 520, a, b };
  }
  const beatOf = (hash) => ({ top: 'hero', kadhai: 'reveal', wadala: 'air', evening: 'end' })[hash] ?? hash;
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
  const canTurn = (s) => (s > 3.5 && s < 4.5) || (s > 5.6 && s < 6.5) || (s > 7.5 && s < 8.25);

  // ------------------------------------------------------------ once per frame
  const was = {};
  let waited = false;
  const set = (key, value, apply) => { if (was[key] !== value) { was[key] = value; apply(value); } };
  function frame(dt = 0) {
    const { s, hour } = stage;
    say(s);
    tell(s, hour);
    set('turn', canTurn(s), (v) => canvas.classList.toggle('can-turn', v));
    head.step();
    set('blocked', stage.ready && stage.blocked, (v) => {
      canvas.classList.toggle('dip', v);
      root.classList.toggle('wait', v);
      if (waited) { root.classList.add('met'); setTimeout(() => root.classList.remove('met'), 900); }
      waited = v;
    });
    if (was.blocked) set('near', shots.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a)), (v) => { for (const b of shots) b.el.classList.toggle('near', b === v); });
    set('past', s > CUT, (v) => sky.classList.toggle('counter', v));

    const q = place && stage.ready && !turned ? smooth(3.8, 3.95, s) * (1 - smooth(4.2, 4.34, s)) : 0;
    set('hint', q.toFixed(2), (v) => { hint.style.opacity = v; });
    // and to show what it means, the plate turns a little by itself, once
    if (q > 0.98 && Math.abs(stage.goal - s) < 0.01) { const before = shown; shown += dt; if (before < 0.9 && shown >= 0.9) stage.spin.vaz = -0.62; }

    // once the picture has faded in, the letters in the scene take over
    if (stage.dawn && !stage.told && stage.time - stage.born > 1.7) stage.told = stage.time;
    set('told', !!stage.told, (v) => { title.style.opacity = v ? 0 : ''; });
    set('note', (smooth(0.62, 0.86, s) * (1 - smooth(hush - 0.24, hush, s))).toFixed(2), (v) => { note.style.opacity = v; }); // the opening time is on screen once: the first and the last chapters say it in larger letters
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
      stage.frozen = true; stage.born = 0; stage.time = t; if (stage.dawn) stage.told = -9; seek(at); stage.goal = at; stage.jump(at);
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
