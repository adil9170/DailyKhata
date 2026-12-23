// What the first screen and the header say at different hours. All times are wall clock in Mumbai.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clock } from '../src/clock.js';
import { site } from '../src/content.js';
import { dawn, status, sunrise } from '../src/ui/now.js';

const at = (time) => new Date(`${time}Z`); // now.js keeps the Mumbai clock in the UTC fields
const from = clock(site.hours.open);

test('early birds get a countdown, everybody else the opening time', () => {
  assert.equal(status(at('2026-12-23T02:30')).wait, undefined);
  assert.deepEqual(status(at('2026-12-23T04:45')), { text: `Opens at ${from}`, wait: '1 h 15 min' });
  for (const h of ['06:00', '13:20', '18:30', '23:59']) assert.deepEqual(status(at(`2026-12-23T${h}`)), { text: `Open from ${from}` });
});

test('from noon on the next sunrise counts, also over New Year', () => {
  for (const h of ['00:10', '08:00', '11:59']) assert.equal(dawn(at(`2026-12-31T${h}`)), sunrise(at('2026-12-31T08:00')));
  for (const h of ['12:00', '18:30', '23:59']) assert.equal(dawn(at(`2026-12-31T${h}`)), sunrise(at('2027-01-01T08:00')));
});

test('the sunrise is the real one', () => {
  assert.equal(clock(sunrise(at('2026-12-23T08:00')), { full: true }), '7:08 AM');
  assert.equal(clock(sunrise(at('2026-06-21T08:00')), { full: true }), '6:02 AM');
});
