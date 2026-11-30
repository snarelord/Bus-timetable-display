import { test } from 'node:test';
import assert from 'node:assert/strict';
import { londonHHMM, serviceDayStartMs, weekdayIndex } from '../src/lib/london-time.js';
import { nextDepartures } from '../src/gtfs/timetable.js';
import { parseCsvLine } from '../src/gtfs/zip-csv.js';

const at = (iso) => Date.parse(iso);

test('service day starts at local midnight, and at noon-minus-12h on clock-change days', () => {
  assert.equal(serviceDayStartMs('20261130'), at('2026-11-30T00:00:00Z')); // GMT
  assert.equal(serviceDayStartMs('20260701'), at('2026-06-30T23:00:00Z')); // BST midnight
  // Clocks go forward
  assert.equal(londonHHMM(serviceDayStartMs('20260329') + 8 * 3600_000), '08:00');
  // Clocks go back
  assert.equal(londonHHMM(serviceDayStartMs('20261025') + 8 * 3600_000), '08:00');
});

test('weekdayIndex is Monday-first like calendar.txt', () => {
  assert.equal(weekdayIndex('20261130'), 0); // Monday
  assert.equal(weekdayIndex('20261206'), 6); // Sunday
});

test('parseCsvLine handles quoted commas and escaped quotes', () => {
  assert.deepEqual(parseCsvLine('89,49359,"Gloucester - Victoria, London",1,""'), ['89', '49359', 'Gloucester - Victoria, London', '1', '']);
  assert.deepEqual(parseCsvLine('a,"say ""hi""",c'), ['a', 'say "hi"', 'c']);
});

// A tiny index: line 24 runs Mon-Fri, published twice (old and new revision);
// line 76 has an after-midnight run written as 24:30:00 on Monday's service day.
const index = {
  calls: [
    { tripId: 'old-24', seq: 5, dep: 18 * 3600 },
    { tripId: 'new-24', seq: 5, dep: 18 * 3600 },
    { tripId: 'late-76', seq: 9, dep: 24.5 * 3600 },
  ],
  trips: {
    'old-24': { line: '24', operator: 'FBRI', headsign: 'Southmead Hospital', serviceId: 'old' },
    'new-24': { line: '24', operator: 'FBRI', headsign: 'Southmead Hospital', serviceId: 'new' },
    'late-76': { line: '76', operator: 'FBRI', headsign: 'Henbury', serviceId: 'mon' },
  },
  calendar: {
    old: { days: [1, 1, 1, 1, 1, 0, 0], start: '20261127', end: '20270827' },
    new: { days: [1, 1, 1, 1, 1, 0, 0], start: '20261129', end: '20270829' },
    mon: { days: [1, 0, 0, 0, 0, 0, 0], start: '20261127', end: '20270827' },
  },
  calendarDates: { new: { 20261201: 2 } }, // the new revision is cancelled on Tue 1 Dec
};

test('duplicate revisions collapse to one departure, keeping the newer trip', () => {
  const deps = nextDepartures(index, { now: at('2026-11-30T17:00:00Z') });
  const line24 = deps.filter((d) => d.line === '24');
  assert.equal(line24.length, 1);
  assert.equal(line24[0].tripId, 'new-24');
  assert.deepEqual(line24[0].altTripIds, ['old-24']);
});

test('calendar_dates removals apply per revision', () => {
  const deps = nextDepartures(index, { now: at('2026-12-01T17:00:00Z'), lines: ['24'] });
  assert.equal(deps[0].tripId, 'old-24'); // new revision removed that day, old one still runs
});

test("a 24:30 run belongs to the previous day's service and shows after midnight", () => {
  const deps = nextDepartures(index, { now: at('2026-12-01T00:10:00Z'), lines: ['76'] }); // Tue 00:10
  assert.equal(deps.length, 1);
  assert.equal(londonHHMM(deps[0].at), '00:30');
  assert.equal(deps[0].serviceDate, '20261130');
});

test('line filter is case-insensitive and nothing is returned for Saturdays', () => {
  assert.equal(nextDepartures(index, { now: at('2026-11-30T17:00:00Z'), lines: ['M1'] }).length, 0);
  assert.equal(nextDepartures(index, { now: at('2026-12-05T12:00:00Z'), lines: ['24'] }).length, 0);
});
