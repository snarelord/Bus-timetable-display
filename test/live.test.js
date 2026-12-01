import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toBoard } from '../src/board.js';
import { nextDepartures } from '../src/gtfs/timetable.js';
import { RunningServices } from '../src/live/running-services.js';

const at = (iso) => Date.parse(iso);
const secs = (iso) => Math.floor(at(iso) / 1000);

// What happened on 2026-12-01: line 75 runs Mon-Fri, but the feed removed Tuesday 1 Dec.
// Its trip in the other direction isn't in `trips` (it doesn't call at our stop) but is in `serviceOfTrip`.
const index = {
  calls: [
    { tripId: 'to-cribbs-0820', seq: 4, dep: 8 * 3600 + 20 * 60 },
    { tripId: 'to-cribbs-0353', seq: 4, dep: 3 * 3600 + 53 * 60 },
  ],
  trips: {
    'to-cribbs-0820': { line: '75', operator: 'FBRI', headsign: 'Cribbs Causeway', serviceId: 'wk' },
    'to-cribbs-0353': { line: '75', operator: 'FBRI', headsign: 'Cribbs Causeway', serviceId: 'wk' },
  },
  serviceOfTrip: { 'to-hengrove-0800': 'wk' },
  calendar: { wk: { days: [1, 1, 1, 1, 1, 0, 0], start: '20261127', end: '20270827' } },
  calendarDates: { wk: { 20261201: 2 } },
};
const morning = at('2026-12-01T08:11:00Z');
const bus = (tripId, startDate, ageS = 10) => ({ tripId, startDate, timestamp: secs('2026-12-01T08:11:00Z') - ageS });

test('without live data, a removed day shows tomorrow\'s first buses', () => {
  const [first] = nextDepartures(index, { now: morning, lines: ['75'] });
  assert.equal(first.serviceDate, '20261202');
});

test('a live bus on the service (either direction) brings today\'s timetable back', () => {
  const running = new RunningServices();
  running.update(index, [bus('to-hengrove-0800', '20261201')], morning);
  const [first] = nextDepartures(index, { now: morning, lines: ['75'], isRunning: (s, d) => running.has(s, d) });
  assert.equal(first.serviceDate, '20261201');
  assert.equal(first.tripId, 'to-cribbs-0820');
});

test('stale vehicles are ignored', () => {
  const running = new RunningServices();
  assert.equal(running.update(index, [bus('to-hengrove-0800', '20261201', 600)], morning), 0);
  assert.equal(running.has('wk', '20261201'), false);
});

test('the bus counts for its own service date, and old dates are forgotten', () => {
  const running = new RunningServices();
  running.update(index, [bus('to-cribbs-0820', '20261130')], morning); // still on yesterday's timetable
  assert.equal(running.has('wk', '20261130'), true);
  assert.equal(running.has('wk', '20261201'), false);
  running.update(index, [], at('2026-12-03T08:00:00Z'));
  assert.equal(running.has('wk', '20261130'), false);
});

test('no live buses at all (Christmas, a strike): nothing is overruled', () => {
  const running = new RunningServices();
  running.update(index, [], morning);
  const [first] = nextDepartures(index, { now: morning, lines: ['75'], isRunning: (s, d) => running.has(s, d) });
  assert.equal(first.serviceDate, '20261202');
});

test('the board labels departures that are not today with the day', () => {
  const deps = nextDepartures(index, { now: morning, lines: ['75'] });
  const [first] = toBoard(deps, morning);
  assert.deepEqual(first, { line: '75', dest: 'Cribbs Causeway', time: '03:53', live: false, day: 'Wed' });
  const running = new RunningServices();
  running.update(index, [bus('to-hengrove-0800', '20261201')], morning);
  const [today] = toBoard(nextDepartures(index, { now: morning, lines: ['75'], isRunning: (s, d) => running.has(s, d) }), morning);
  assert.equal(today.day, undefined);
  assert.equal(today.time, '08:20');
});
