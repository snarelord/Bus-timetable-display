#!/usr/bin/env node
// Build (or refresh) the timetable index for the stop, then show what it says.
//
//   npm run gtfs                 use the saved index if under 24h old, else download/rebuild
//   npm run gtfs -- --rebuild    rebuild the index now (re-downloads only if the zip is over 24h old)

import { parseArgs } from 'node:util';
import { config } from '../src/config.js';
import { getIndex } from '../src/gtfs/feed.js';
import { isServiceActive, nextDepartures } from '../src/gtfs/timetable.js';
import { londonHHMM, londonYmd } from '../src/lib/london-time.js';

const { values: args } = parseArgs({ options: { rebuild: { type: 'boolean' } } });

try {
  const started = Date.now();
  const index = await getIndex({ rebuild: args.rebuild, log: (m) => console.log(`  ${m}`) });
  const interesting = new Set(config.lines.map((l) => l.toLowerCase()));
  const mark = (line) => (interesting.has(line.toLowerCase()) ? '*' : ' ');

  console.log(`\n${index.stop.name} (${index.stop.id}) @ ${index.stop.lat},${index.stop.lon}`);
  console.log(`  feed ${index.feedVersion}, valid to ${index.feedEnd}; index built ${index.builtAt}`);
  console.log(`  ${Object.keys(index.trips).length} trips, ${index.calls.length} scheduled departures, ready in ${((Date.now() - started) / 1000).toFixed(1)}s`);

  const today = londonYmd();
  const perLine = new Map();
  for (const call of index.calls) {
    const trip = index.trips[call.tripId];
    const key = `${trip.operator} ${trip.line}`;
    const entry = perLine.get(key) ?? { line: trip.line, times: new Set(), headsigns: new Set() };
    if (isServiceActive(index, trip.serviceId, today)) entry.times.add(call.dep); // a Set, so duplicate revisions count once
    entry.headsigns.add(trip.headsign);
    perLine.set(key, entry);
  }
  for (const e of perLine.values()) e.today = e.times.size;
  console.log(`\nLINES AT THIS STOP  (* = in BOARD_LINES; departures today, ${today})\n`);
  const sorted = [...perLine].sort(([, a], [, b]) => a.line.localeCompare(b.line, 'en', { numeric: true }));
  for (const [key, e] of sorted) {
    console.log(`${mark(e.line)} ${key.padEnd(10)} ${String(e.today).padStart(4)}  -> ${[...e.headsigns].join(' / ')}`);
  }

  console.log('\nNEXT 10 DEPARTURES  (all lines)\n');
  for (const d of nextDepartures(index, { limit: 10 })) {
    const mins = Math.round((d.at - Date.now()) / 60_000);
    console.log(`${mark(d.line)} ${londonHHMM(d.at)}  ${d.line.padEnd(4)} ${d.dest.padEnd(28)} ${String(mins).padStart(4)} min  ${d.operator}`);
  }
  console.log(`\n/departures will return (BOARD_LINES=${config.lines.join(',')}):`);
  console.log(
    JSON.stringify(nextDepartures(index, { lines: config.lines }).map((d) => ({ line: d.line, dest: d.dest, time: londonHHMM(d.at), live: false }))),
  );
  console.log();
} catch (err) {
  console.error(`\n${err.stack}\n`);
  process.exit(1);
}
