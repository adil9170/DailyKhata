// The resolution control against models of real machines: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pace } from '../src/stage/pace.js';

const LOAD = [0.6, 0.8, 1.6, 1.7, 1.3, 1.1, 0.9]; // how much work the seven chapters are, compared with each other
let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/**
 * A visitor scrolls for two seconds, reads for five, seven chapters long, then stays for a while.
 * chip(ratio, load) and cpu are ms of work for one picture; the display shows it at its next tick.
 */
function visit({ max = 2, size = [390, 844], hz = 60, idle = hz, chip, cpu = 3, jitter = 0 }) {
  const pace = new Pace(max);
  pace.fit(...size);
  const log = [];
  let t = 0;
  while (t < 70000) {
    const at = Math.min(6, Math.floor(t / 7000));
    const calm = t % 7000 > 2000 || t > 49000;
    const tick = 1000 / (calm ? idle : hz);
    const work = Math.max(cpu, chip(pace.ratio, LOAD[at]) * (0.94 + random() * 0.12));
    const ms = Math.ceil(work / tick - 0.001) * tick;
    t += ms;
    const what = pace.tick(ms + (random() - 0.5) * jitter, calm);
    log.push({ t, ms, ratio: pace.ratio, at });
    if (what === 0) return { log, gone: t };
  }
  const late = log.filter((l) => l.t > 8000);
  const rate = 1000 / (late.reduce((a, l) => a + l.ms, 0) / late.length);
  const ratios = late.map((l) => l.ratio);
  const turns = log.reduce((n, l, i) => n + (i && l.ratio !== log[i - 1].ratio ? 1 : 0), 0);
  const soft = log.reduce((a, l) => a + (l.ratio < max * 0.95 ? l.ms : 0), 0) / t;
  return { log, rate, turns, soft, low: Math.min(...ratios), high: Math.max(...ratios), end: pace.ratio, mean: ratios.reduce((a, b) => a + b, 0) / ratios.length };
}
const show = (name, r) => process.env.SHOW && console.log(name.padEnd(34), r.gone ? `pictures after ${(r.gone / 1000).toFixed(1)} s` : `${r.rate.toFixed(0)} a second, ratio ${r.low.toFixed(2)}-${r.high.toFixed(2)} (mean ${r.mean.toFixed(2)}), ${r.turns} changes, soft ${(r.soft * 100).toFixed(0)} % of the time`);
const dots = (k) => (ratio, load) => k * load * ratio * ratio; // all the work is in the dots

test('fast machines are left alone, at 60 and at 120', () => {
  for (const hz of [60, 120]) {
    const r = visit({ hz, chip: dots(0.9) }); show(`fast, ${hz} Hz`, r);
    assert.equal(r.turns, 0); assert.ok(r.rate > hz * 0.98);
  }
});
test('uneven clocks are not mistaken for a slow machine', () => {
  const r = visit({ chip: dots(0.9), jitter: 9 }); show('fast, uneven clock', r);
  assert.ok(r.soft < 0.03 && r.end === 2);
});
test('a middling phone gets its 60 back and keeps most of its dots', () => {
  const r = visit({ chip: dots(4.2) }); show('middling phone', r);
  assert.ok(r.rate > 54); assert.ok(r.mean > 1.2);
});
test('a good phone with a fast display reaches for more than 60', () => {
  const r = visit({ hz: 120, chip: dots(1.9) }); show('good phone, 120 Hz', r);
  assert.ok(r.rate > 100); assert.ok(r.mean > 1.3);
});
test('a display that idles at 60 does not cost anyone a sharp picture', () => {
  const r = visit({ hz: 120, idle: 60, chip: dots(0.8) }); show('120 Hz, idles at 60', r);
  assert.ok(r.soft < 0.04); assert.equal(r.end, 2);
});
test('nor does a battery saver', () => {
  const r = visit({ hz: 30, chip: dots(1.5) }); show('battery saver', r);
  assert.ok(r.soft < 0.04); assert.equal(r.end, 2);
});
test('nor a slow processor, which fewer dots cannot help', () => {
  const r = visit({ chip: dots(1), cpu: 38 }); show('slow processor', r);
  assert.ok(r.soft < 0.06); assert.equal(r.end, 2);
});
test('a weak phone ends up as light as it can be', () => {
  const r = visit({ chip: dots(13) }); show('weak phone', r);
  assert.ok(!r.gone); assert.ok(r.rate > 38);
});
test('an old computer with a large screen goes below one dot per point', () => {
  const r = visit({ max: 1, size: [1920, 1000], chip: dots(17) }); show('old computer', r);
  assert.ok(r.rate > 50); assert.ok(r.low < 0.9);
});
test('a machine that cannot do it at all is given photographs, soon', () => {
  for (const [name, o] of [['hopeless chip', { chip: dots(130) }], ['hopeless processor', { chip: dots(1), cpu: 95 }], ['one a second', { chip: dots(1), cpu: 700 }]]) {
    const r = visit(o); show(name, r);
    assert.ok(r.gone > 4000 && r.gone < 14000, `${name}: ${r.gone}`);
  }
});
