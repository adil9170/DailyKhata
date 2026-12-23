// Holds the display's own refresh rate by trading resolution, never motion. The words are HTML and
// stay sharp either way. Taking dots away is always a question ("does this help?"), because there are
// two reasons for few pictures a second: a busy graphics chip, and a phone that is told to save power
// or whose display idles at 60. The second is no reason to show anyone a soft picture.
import { clamp } from './track.js';

const COUNT = 45; // judge after so many pictures ...
const SPAN = 900; // ... or after so many milliseconds, if they come slowly
const ENOUGH = 17; // 60 a second is good on any display; faster ones raise the bar themselves
const SLOW = 62; // ms a picture with everything given up: from here on photographs are the better show

export class Pace {
  constructor(max) {
    this.max = max;
    this.ratio = max;
    this.floor = Math.min(1, max);
    this.best = ENOUGH; // the display's own interval, as far as it has shown it
    this.settled = 0; // slower than that, but not because of the dots: this is simply how fast it goes here
    this.asked = null; // how it was before the last change
    this.known = false; // yes, fewer dots do help this machine
    this.good = 0; // judgements in a row without a complaint, and with the page at rest
    this.wait = 2; // so many of them before trying a sharper picture
    this.bad = 0;
    this.times = [];
    this.sum = 0;
    this.moved = false;
  }

  /** How few dots per point will do: about 1280 x 720 on a large screen, never less than one on a phone. */
  fit(width, height) { this.floor = Math.min(this.max, clamp(Math.sqrt(9e5 / (width * height)), 0.62, 1)); }

  /** Takes the time since the last picture. Returns a new ratio, 0 when nothing helps, or null: carry on. */
  tick(ms, calm = true) {
    this.times.push(ms);
    this.sum += ms;
    if (!calm) this.moved = true;
    if (this.times.length < COUNT && this.sum < SPAN) return null;
    const t = this.times.sort((a, b) => a - b);
    this.best = Math.min(this.best, Math.max(t[t.length >> 1], 6.9));
    const n = t.length - Math.ceil(t.length / 20); // one hiccup is not a habit
    let sum = 0;
    for (let i = 0; i < n; i++) sum += t[i];
    const { moved } = this;
    this.times = []; this.sum = 0; this.moved = false;
    return this.judge(sum / n, moved);
  }

  judge(average, moved) {
    const { asked, ratio, floor, max } = this;
    const late = average > Math.max(this.best * 1.28, 9.5, this.settled * 1.28);
    this.asked = null;

    if (average > SLOW && (ratio <= floor || !late)) { if (++this.bad > 4 && !moved) return 0; } else this.bad = 0;

    // the answer to the last question, which only counts if the view has stayed the same
    if (asked && !moved && !asked.moved) {
      const more = ratio > asked.ratio;
      const helps = (more ? asked.average / average : average / asked.average) < 0.92;
      if (!helps && late) { this.settled = average; return this.set(max); } // the dots are not the reason: have them all back
      if (helps) this.known = true;
      if (helps && more && late) { this.wait = Math.min(this.wait * 2, 32); return this.set(asked.ratio); } // one step too many
    }
    if (!late) {
      if (moved || ratio >= max || ++this.good < this.wait) return null;
      return this.ask(Math.min(max, ratio * 1.16), average, moved);
    }
    this.good = 0;
    // on the move smoothness comes first; at rest nobody misses a few pictures, but everybody sees a soft one
    if (!moved && !this.known && ratio < max) return this.ask(max, average, moved);
    if (ratio <= floor) return null;
    return this.ask(Math.max(floor, ratio * clamp(Math.sqrt(this.best / average) * 0.96, 0.6, 0.9)), average, moved);
  }

  ask(ratio, average, moved) { this.asked = { average, moved, ratio: this.ratio }; return this.set(ratio); }

  set(ratio) { this.ratio = ratio; this.good = 0; return ratio; }
}
