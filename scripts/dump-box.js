#!/usr/bin/env node
// One-off exploration: snapshot every vehicle in the bounding box and show how
// BODS LineRef maps to the public number (PublishedLineName) and to GTFS route_id / trip_id.
//
//   npm run dump                              fetch live, save raw feeds to data/dumps/<time>/
//   npm run dump -- --from data/dumps/<time>  re-print a saved dump without calling BODS
//
// SIRI-VM carries LineRef + PublishedLineName; GTFS-RT carries trip_id + route_id.
// Neither has all of them, so fetch both and join per vehicle.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { config } from '../src/config.js';
import { fetchSiriVm, parseSiriVm } from '../src/bods/siri-vm.js';
import { fetchGtfsRt, parseGtfsRt } from '../src/bods/gtfs-rt.js';
import { BBOX_ORDERS } from '../src/bods/request.js';
import { haversine, inBbox } from '../src/lib/geo.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { values: args } = parseArgs({ options: { from: { type: 'string' } } });

try {
  report(args.from ? await loadDump(path.resolve(args.from)) : await fetchAndSaveDump());
} catch (err) {
  console.error(`\n${err.message}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------- fetching

async function fetchAndSaveDump() {
  const { bbox, stop, bodsApiKey } = config;
  const fetchedAt = new Date();
  const [siri, gtfs] = await Promise.all([
    fetchSiriVm(bbox, bodsApiKey),
    fetchGtfsRtProbingBboxOrder(bbox, bodsApiKey),
  ]);

  const dir = path.join(ROOT, 'data', 'dumps', fetchedAt.toISOString().slice(0, 19).replaceAll(':', '-'));
  await mkdir(dir, { recursive: true });
  const meta = {
    fetchedAt: fetchedAt.toISOString(),
    bbox,
    stop,
    siriVm: { url: siri.url, responseTimestamp: siri.responseTimestamp },
    gtfsRt: { url: gtfs.url ?? null, bboxOrder: gtfs.order, attempts: gtfs.attempts },
  };
  await writeFile(path.join(dir, 'siri-vm.xml'), siri.raw);
  if (gtfs.raw) await writeFile(path.join(dir, 'gtfs-rt.pb'), gtfs.raw);
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));

  const dumpData = { dir, meta, siriVehicles: siri.vehicles, gtfsVehicles: gtfs.vehicles };
  await writeFile(path.join(dir, 'joined.json'), JSON.stringify(joinFeeds(dumpData).rows, null, 2));
  return dumpData;
}

// Try the configured boundingBox order first. Accept it if the feed comes back with
// vehicles that are (almost) all inside our box; a wrongly ordered box comes back
// empty, errors, or covers half the country.
async function fetchGtfsRtProbingBboxOrder(bbox, apiKey) {
  const orders = [config.gtfsRtBboxOrder, ...Object.keys(BBOX_ORDERS).filter((o) => o !== config.gtfsRtBboxOrder)];
  const attempts = [];
  for (const order of orders) {
    try {
      const res = await fetchGtfsRt(bbox, apiKey, { bboxOrder: order });
      const inside = res.vehicles.filter((v) => inBbox(v, bbox)).length;
      attempts.push({ order, returned: res.vehicles.length, inside });
      if (inside > 0 && inside / res.vehicles.length >= 0.8) return { ...res, order, attempts };
    } catch (err) {
      attempts.push({ order, error: err.message.split('\n')[0] });
    }
  }
  return { vehicles: [], raw: null, order: null, attempts };
}

async function loadDump(dir) {
  const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'));
  const siriVehicles = parseSiriVm(await readFile(path.join(dir, 'siri-vm.xml'))).vehicles;
  const gtfsPath = path.join(dir, 'gtfs-rt.pb');
  const gtfsVehicles = existsSync(gtfsPath) ? parseGtfsRt(await readFile(gtfsPath)).vehicles : [];
  return { dir, meta, siriVehicles, gtfsVehicles, replay: true };
}

// ---------------------------------------------------------------- joining

// Match each SIRI-VM vehicle to a GTFS-RT vehicle: by vehicle id first, else by
// position (both feeds come from the same AVL source, so positions line up).
function joinFeeds({ siriVehicles, gtfsVehicles }) {
  const byId = new Map();
  for (const g of gtfsVehicles) for (const key of [g.vehicleId, g.vehicleLabel]) if (key) byId.set(String(key), g);

  const used = new Set();
  const rows = siriVehicles.map((s) => {
    const idKeys = [s.vehicleRef, ...['-', ':', '_'].map((sep) => `${s.operatorRef}${sep}${s.vehicleRef}`)];
    let gtfs = idKeys.map((k) => byId.get(k)).find((g) => g && !used.has(g));
    let match = gtfs ? 'id' : null;
    if (!gtfs) {
      let bestDistance = 30; // metres
      for (const g of gtfsVehicles) {
        if (used.has(g)) continue;
        const d = haversine(s.lat, s.lon, g.lat, g.lon);
        if (d < bestDistance) [gtfs, bestDistance, match] = [g, d, 'pos'];
      }
    }
    if (gtfs) used.add(gtfs);
    return { ...s, match, gtfsVehicleId: gtfs?.vehicleId, routeId: gtfs?.routeId, tripId: gtfs?.tripId };
  });
  return { rows, gtfsOnly: gtfsVehicles.filter((g) => !used.has(g)) };
}

// ---------------------------------------------------------------- report

function report(dump) {
  const { meta } = dump;
  const { bbox, stop } = meta;
  const { rows, gtfsOnly } = joinFeeds(dump);
  const linesOfInterest = new Set(config.lines.map((l) => l.toLowerCase()));
  const interesting = (r) =>
    linesOfInterest.has(r.publishedLineName?.toLowerCase()) || linesOfInterest.has(r.lineRef?.toLowerCase());
  for (const r of rows) r.distance = haversine(stop.lat, stop.lon, r.lat, r.lon);
  rows.sort((a, b) => a.distance - b.distance);

  const count = (match) => rows.filter((r) => r.match === match).length;
  const gtfsInside = dump.gtfsVehicles.filter((v) => inBbox(v, bbox)).length;

  console.log(`\nBODS bounding-box dump, ${londonTime(meta.fetchedAt, true)}${dump.replay ? ' (replayed)' : ''}`);
  console.log(`  box      ${Object.values(bbox).join(',')}  (minLon,minLat,maxLon,maxLat)`);
  console.log(`  stop     ${stop.atco} @ ${stop.lat},${stop.lon}`);
  console.log(`  SIRI-VM  ${rows.length} vehicles`);
  console.log(`  GTFS-RT  ${dump.gtfsVehicles.length} vehicles (${gtfsInside} inside box)`);
  console.log(`  joined   ${count('id')} by vehicle id, ${count('pos')} by position, ${count(null)} SIRI-only, ${gtfsOnly.length} GTFS-RT-only`);
  const relDir = path.relative(process.cwd(), dump.dir);
  console.log(`  raw      ${relDir.startsWith('..') ? dump.dir : relDir}`);
  reportGtfsRtProbe(meta.gtfsRt);

  if (rows.length === 0) {
    console.log('\nNo vehicles in the box right now. Try again during the day.\n');
    return;
  }

  console.log('\nVEHICLES  (nearest the stop first; * = line of interest, match "pos" = joined by position, a best guess)\n');
  printTable(rows, [
    { label: ' ', get: (r) => (interesting(r) ? '*' : '') },
    { label: 'dist', get: (r) => `${Math.round(r.distance)}m`, right: true },
    { label: 'op', get: (r) => r.operatorRef },
    { label: 'LineRef', get: (r) => r.lineRef },
    { label: 'Published', get: (r) => r.publishedLineName },
    { label: 'dir', get: (r) => r.directionRef },
    { label: 'origDep', get: (r) => londonTime(r.originAimedDepartureTime) },
    { label: 'destination', get: (r) => r.destinationName?.slice(0, 22) },
    { label: 'vehicle', get: (r) => r.vehicleRef },
    { label: 'match', get: (r) => r.match ?? '-' },
    { label: 'route_id', get: (r) => r.routeId },
    { label: 'trip_id', get: (r) => r.tripId },
  ]);

  // One row per distinct operator + LineRef + PublishedLineName combination.
  const lineMap = new Map();
  for (const r of rows) {
    const key = [r.operatorRef, r.lineRef, r.publishedLineName].join('|');
    const entry = lineMap.get(key) ?? { ...r, routeIds: new Set(), vehicles: 0 };
    if (r.routeId) entry.routeIds.add(r.routeId);
    entry.vehicles += 1;
    lineMap.set(key, entry);
  }
  const lines = [...lineMap.values()].sort(
    (a, b) => interesting(b) - interesting(a) || String(a.publishedLineName).localeCompare(String(b.publishedLineName), 'en', { numeric: true }),
  );
  console.log('\nLINE MAP  (LineRef -> PublishedLineName -> GTFS route_id)\n');
  printTable(lines, [
    { label: ' ', get: (r) => (interesting(r) ? '*' : '') },
    { label: 'op', get: (r) => r.operatorRef },
    { label: 'LineRef', get: (r) => r.lineRef },
    { label: 'Published', get: (r) => r.publishedLineName },
    { label: 'route_id(s)', get: (r) => [...r.routeIds].join(' ') || '-' },
    { label: 'vehicles', get: (r) => r.vehicles, right: true },
    { label: '', get: (r) => (r.lineRef !== r.publishedLineName ? '<- LineRef differs' : '') },
  ]);

  const seen = new Set(rows.flatMap((r) => [r.lineRef, r.publishedLineName]).filter(Boolean).map((l) => l.toLowerCase()));
  const missing = config.lines.filter((l) => !seen.has(l.toLowerCase()));
  if (missing.length) {
    console.log(`\nLines of interest not in this snapshot: ${missing.join(', ')}`);
    console.log('(They may just not be inside the box right now. Run it again at a busier time.)');
  }
  if (gtfsOnly.length) {
    console.log(`\nGTFS-RT vehicles with no SIRI-VM match: ${gtfsOnly.map((g) => `${g.vehicleId ?? '?'} (route ${g.routeId ?? '?'})`).join(', ')}`);
  }
  console.log();
}

function reportGtfsRtProbe(gtfsRt) {
  if (!gtfsRt?.attempts) return;
  for (const a of gtfsRt.attempts) {
    const outcome = a.error ? `error: ${a.error}` : `${a.returned} returned, ${a.inside} inside box`;
    console.log(`  GTFS-RT boundingBox=${a.order}: ${outcome}`);
  }
  if (gtfsRt.bboxOrder && gtfsRt.bboxOrder !== config.gtfsRtBboxOrder) {
    console.log(`  -> set GTFSRT_BBOX_ORDER=${gtfsRt.bboxOrder} in .env`);
  } else if (!gtfsRt.bboxOrder) {
    console.log('  -> no GTFS-RT bbox order returned vehicles inside the box, so no trip_ids this run');
  }
}

// ---------------------------------------------------------------- helpers

function londonTime(iso, withDate = false) {
  if (!iso) return '';
  const opts = { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' };
  if (withDate) Object.assign(opts, { year: 'numeric', month: '2-digit', day: '2-digit', second: '2-digit' });
  return new Intl.DateTimeFormat('en-GB', opts).format(new Date(iso));
}

function printTable(rows, columns) {
  const cells = rows.map((r) => columns.map((c) => String(c.get(r) ?? '')));
  const widths = columns.map((c, i) => Math.max(c.label.length, ...cells.map((row) => row[i].length)));
  const line = (row) => row.map((v, i) => (columns[i].right ? v.padStart(widths[i]) : v.padEnd(widths[i]))).join('  ').trimEnd();
  console.log(line(columns.map((c) => c.label)));
  for (const row of cells) console.log(line(row));
}
