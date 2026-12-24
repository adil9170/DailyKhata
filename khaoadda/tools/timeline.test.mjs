// The map between the page and the story: node --test tools/
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEATS, COPY, LENGTH, scroll, story } from '../src/stage/timeline.js';

const steps = Array.from({ length: LENGTH * 100 + 1 }, (_, i) => i / 100);

test('scrolling down always moves the day forward, and every place can be found again', () => {
  let last = -1;
  for (const s of steps) {
    const y = scroll(s);
    assert.ok(y > last, `the page stands still at ${s}`);
    assert.ok(Math.abs(story(y) - s) < 1e-9, `${s} is not where it was`);
    last = y;
  }
});

test('the pace never changes abruptly', () => {
  const pace = steps.slice(1).map((s, i) => (scroll(s) - scroll(steps[i])) * 100);
  for (let i = 1; i < pace.length; i++) assert.ok(Math.abs(pace[i] - pace[i - 1]) < 0.3, `at ${steps[i]} it goes from ${pace[i - 1].toFixed(2)} to ${pace[i].toFixed(2)}`);
});

test('beyond both ends of the page nothing breaks', () => {
  // iPhones let the page be pulled past its edges
  assert.equal(story(-0.2), -0.2);
  assert.ok(Math.abs(story(scroll(LENGTH) + 0.2) - LENGTH - 0.2) < 1e-9);
});

test('every chapter rests where all of its words are up', () => {
  const said = { reveal: 'reveal', bhature: 'bhature', puri: 'puri', rice: 'rice', air: 'place', find: 'find', end: 'end' };
  for (const [beat, words] of Object.entries(said)) { const [, up, away] = COPY[words]; assert.ok(BEATS[beat] >= up && BEATS[beat] <= away, beat); }
});
