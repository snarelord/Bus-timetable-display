import { firstField, openZip, readCsv } from './zip-csv.js';
import { gtfsTimeToSeconds } from '../lib/london-time.js';

export const INDEX_VERSION = 2;

/**
 * Reduce a regional GTFS zip to what one stop needs:
 *   calls     every scheduled departure from our stop (trip, stop_sequence, seconds into service day)
 *   trips     those trips' line, headsign, service_id and full stop list (for live ETAs later)
 *   stops     name + position of every stop on those trips
 *   calendar / calendarDates   only for the services those trips use
 * Today's services are picked at query time, so the index stays valid past midnight.
 */
export async function buildIndex(zipPath, stopId, { log = () => {} } = {}) {
  const zip = await openZip(zipPath);
  try {
    return await build(zip, stopId, log);
  } finally {
    zip.close();
  }
}

async function build(zip, stopId, log) {
  const timer = stepTimer(log);

  // Pass 1 over stop_times: every call at our stop. A looping route may call twice.
  const callsByTrip = new Map();
  for await (const r of readCsv(zip, 'stop_times.txt', { prefilter: (line) => line.includes(stopId) })) {
    if (r.stop_id !== stopId) continue;
    const calls = callsByTrip.get(r.trip_id) ?? [];
    calls.push({
      seq: Number(r.stop_sequence),
      dep: gtfsTimeToSeconds(r.departure_time || r.arrival_time),
      pickup: r.pickup_type !== '1',
    });
    callsByTrip.set(r.trip_id, calls);
  }
  if (callsByTrip.size === 0) throw new Error(`No trips call at stop ${stopId}. Is it in this region's GTFS feed?`);
  timer(`pass 1: ${callsByTrip.size} trips call at ${stopId}`);

  // Pass 2 over stop_times: the full stop list of just those trips.
  const stopsByTrip = new Map();
  for await (const r of readCsv(zip, 'stop_times.txt', { prefilter: (line) => callsByTrip.has(firstField(line)) })) {
    const list = stopsByTrip.get(r.trip_id) ?? [];
    list.push([Number(r.stop_sequence), r.stop_id, gtfsTimeToSeconds(r.arrival_time), gtfsTimeToSeconds(r.departure_time)]);
    stopsByTrip.set(r.trip_id, list);
  }
  timer(`pass 2: ${[...stopsByTrip.values()].reduce((n, s) => n + s.length, 0)} stop times on those trips`);

  const tripRows = new Map();
  for await (const r of readCsv(zip, 'trips.txt')) if (callsByTrip.has(r.trip_id)) tripRows.set(r.trip_id, r);
  const routeIds = new Set([...tripRows.values()].map((t) => t.route_id));
  const serviceIds = new Set([...tripRows.values()].map((t) => t.service_id));

  // Every trip on those routes, both directions -> its service. A live bus on any of them tells
  // us that service is running, even on a day the timetable wrongly says it isn't.
  const serviceOfTrip = {};
  for await (const r of readCsv(zip, 'trips.txt')) if (routeIds.has(r.route_id)) serviceOfTrip[r.trip_id] = r.service_id;
  const stopIds = new Set([stopId, ...[...stopsByTrip.values()].flatMap((list) => list.map((s) => s[1]))]);

  const routes = new Map();
  for await (const r of readCsv(zip, 'routes.txt')) if (routeIds.has(r.route_id)) routes.set(r.route_id, r);
  const agencies = new Map();
  for await (const r of readCsv(zip, 'agency.txt')) agencies.set(r.agency_id, r);

  const stops = {};
  for await (const r of readCsv(zip, 'stops.txt')) {
    if (stopIds.has(r.stop_id)) stops[r.stop_id] = [r.stop_name, Number(r.stop_lat), Number(r.stop_lon)];
  }

  const calendar = {};
  for await (const r of readCsv(zip, 'calendar.txt')) {
    if (!serviceIds.has(r.service_id)) continue;
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => Number(r[d]));
    calendar[r.service_id] = { days, start: r.start_date, end: r.end_date };
  }
  const calendarDates = {};
  for await (const r of readCsv(zip, 'calendar_dates.txt')) {
    if (!serviceIds.has(r.service_id)) continue;
    (calendarDates[r.service_id] ??= {})[r.date] = Number(r.exception_type); // 1 = added, 2 = removed
  }
  const feedInfo = (await Array.fromAsync(readCsv(zip, 'feed_info.txt')))[0] ?? {};
  timer(`trips, routes, stops and calendars read`);

  // Assemble. Drop calls where nobody can board: no pickup, or the trip terminates here.
  const trips = {};
  const calls = [];
  let skipped = 0;
  for (const [tripId, tripCalls] of callsByTrip) {
    const t = tripRows.get(tripId);
    const route = routes.get(t?.route_id);
    const stopList = stopsByTrip.get(tripId)?.sort((a, b) => a[0] - b[0]);
    if (!t || !route || !stopList) {
      skipped++;
      continue;
    }
    const lastSeq = stopList.at(-1)[0];
    const departing = tripCalls.filter((c) => c.pickup && c.seq !== lastSeq && c.dep != null);
    if (departing.length === 0) continue;
    trips[tripId] = {
      line: route.route_short_name,
      operator: agencies.get(route.agency_id)?.agency_noc ?? route.agency_id, // NOC = SIRI OperatorRef, e.g. FBRI
      headsign: t.trip_headsign || stops[stopList.at(-1)[1]]?.[0] || '',
      directionId: t.direction_id,
      serviceId: t.service_id,
      journeyCode: t.vehicle_journey_code,
      stops: stopList,
    };
    for (const c of departing) calls.push({ tripId, seq: c.seq, dep: c.dep });
  }
  calls.sort((a, b) => a.dep - b.dep);
  if (skipped) log(`warning: ${skipped} trips at the stop had no trips.txt/routes.txt/stop list entry`);

  const [name, lat, lon] = stops[stopId] ?? [];
  return {
    version: INDEX_VERSION,
    builtAt: new Date().toISOString(),
    feedVersion: feedInfo.feed_version ?? null,
    feedEnd: feedInfo.feed_end_date ?? null,
    stop: { id: stopId, name, lat, lon },
    calls,
    trips,
    stops,
    calendar,
    calendarDates,
    serviceOfTrip,
  };
}

function stepTimer(log) {
  let last = Date.now();
  return (message) => {
    log(`${message} (${((Date.now() - last) / 1000).toFixed(1)}s)`);
    last = Date.now();
  };
}
