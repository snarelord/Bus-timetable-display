import { addDays, londonYmd, serviceDayStartMs, weekdayIndex } from '../lib/london-time.js';

/**
 * Does this service run on this date? `isRunning(serviceId, ymd)` is live evidence that overrides
 * the timetable: on 2026-12-01 BODS marked every First Bristol service as not running, while its
 * buses were out on exactly those trips.
 */
export function isServiceActive(index, serviceId, ymd, isRunning) {
  if (isRunning?.(serviceId, ymd)) return true;
  const exception = index.calendarDates[serviceId]?.[ymd];
  if (exception === 1) return true;
  if (exception === 2) return false;
  const c = index.calendar[serviceId];
  return Boolean(c && ymd >= c.start && ymd <= c.end && c.days[weekdayIndex(ymd)] === 1);
}

const serviceStart = (index, d) => index.calendar[index.trips[d.tripId].serviceId]?.start ?? '';

/**
 * BODS can publish an operator's timetable twice when a new revision overlaps the old one
 * (seen 2026-11-30: every First Bristol trip existed in a copy starting 27 Nov and one starting 29 Nov).
 * Collapse departures with the same operator, line and time, keeping the newest revision.
 * The other copies' trip_ids are kept, since a live vehicle may report either one.
 */
function dedupe(index, departures) {
  const byKey = new Map();
  for (const d of departures) {
    const key = `${d.operator}|${d.line}|${d.at}`;
    const kept = byKey.get(key);
    if (!kept) byKey.set(key, { ...d, altTripIds: [] });
    else if (serviceStart(index, d) > serviceStart(index, kept)) byKey.set(key, { ...d, altTripIds: [...kept.altTripIds, kept.tripId] });
    else kept.altTripIds.push(d.tripId);
  }
  return [...byKey.values()];
}

/**
 * Next scheduled departures from the stop, soonest first.
 * Checks yesterday's service day too, because GTFS writes after-midnight runs as 24:xx or 25:xx.
 * `graceMs` keeps a departure listed briefly after its scheduled time.
 */
export function nextDepartures(index, { now = Date.now(), limit = 5, lines, graceMs = 60_000, horizonMs = 24 * 3_600_000, isRunning } = {}) {
  const wanted = lines?.length ? new Set(lines.map((l) => l.toLowerCase())) : null;
  const today = londonYmd(new Date(now));
  const out = [];
  for (const serviceDate of [addDays(today, -1), today, addDays(today, 1)]) {
    const dayStart = serviceDayStartMs(serviceDate);
    for (const call of index.calls) {
      const at = dayStart + call.dep * 1000;
      if (at < now - graceMs || at > now + horizonMs) continue;
      const trip = index.trips[call.tripId];
      if (wanted && !wanted.has(trip.line.toLowerCase())) continue;
      if (!isServiceActive(index, trip.serviceId, serviceDate, isRunning)) continue;
      out.push({ at, serviceDate, tripId: call.tripId, seq: call.seq, line: trip.line, dest: trip.headsign, operator: trip.operator });
    }
  }
  return dedupe(index, out).sort((a, b) => a.at - b.at).slice(0, limit);
}
