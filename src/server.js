import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config.js';
import { toBoard } from './board.js';
import { getIndex, isFresh } from './gtfs/feed.js';
import { isServiceActive, nextDepartures } from './gtfs/timetable.js';
import { londonYmd } from './lib/london-time.js';
import { startLivePoller } from './live/poller.js';
import { RunningServices } from './live/running-services.js';

const BOARD_SIZE = 5;
const CACHE_MS = 30_000;
const REFRESH_CHECK_MS = 60 * 60_000;
const LIVE_POLL_MS = 30_000;

// First run downloads the GTFS zip (~450 MB) and builds the index; later starts load it from disk.
let index = await getIndex();
let cache = { at: 0, body: [] };

// Live buses overrule the timetable when it says a service isn't running but its buses are out.
const running = new RunningServices();
const isRunning = (serviceId, ymd) => running.has(serviceId, ymd);
const reported = new Set();

// Services running today that the timetable says aren't (logged once each).
function corrections(ymd = londonYmd()) {
  return running.servicesOn(ymd).filter((s) => !isServiceActive(index, s, ymd));
}
function logNewCorrections() {
  const ymd = londonYmd();
  let found = 0;
  for (const serviceId of corrections(ymd)) {
    if (reported.has(`${ymd}|${serviceId}`)) continue;
    reported.add(`${ymd}|${serviceId}`);
    found += 1;
    const lines = [...new Set(Object.values(index.trips).filter((t) => t.serviceId === serviceId).map((t) => t.line))];
    console.log(`timetable says service ${serviceId} (lines ${lines.join(', ') || '?'}) isn't running on ${ymd}, but its buses are: treating it as running`);
  }
  return found;
}

const live = config.bodsApiKey
  ? startLivePoller({
      apiKey: config.bodsApiKey,
      bbox: config.bbox,
      bboxOrder: config.gtfsRtBboxOrder,
      intervalMs: LIVE_POLL_MS,
      onVehicles(vehicles) {
        running.update(index, vehicles);
        if (logNewCorrections()) cache.at = 0; // don't keep serving a list from before the correction
      },
    })
  : (console.log('BODS_API_KEY not set: live data off, timetable only'), null);

// The index is rebuilt once it is a day old. A failed refresh keeps the old index and is retried
// at the next check. A slow BODS download can outlast the check interval, so never run two at once.
let refreshing = false;
setInterval(async () => {
  if (refreshing || isFresh(index)) return;
  refreshing = true;
  try {
    index = await getIndex();
    running.clear(); // service ids can change between feed versions; the next poll refills it
    cache.at = 0;
  } catch (err) {
    console.error(`GTFS refresh failed: ${err.message}`);
  } finally {
    refreshing = false;
  }
}, REFRESH_CHECK_MS);

const app = express();

// A browser view of the same data at http://<server>:3000/
app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));

app.get('/health', (_req, res) =>
  res.json({
    ok: true,
    stop: index.stop.name,
    indexBuilt: index.builtAt,
    feedVersion: index.feedVersion,
    live: live ? { ...live, servicesSeenToday: running.servicesOn(londonYmd()).length, correctedToday: corrections() } : 'off',
  }),
);

// Timetable departures (corrected by live data); live ETAs (`mins`) come with steps 3-4.
app.get('/departures', (_req, res) => {
  if (Date.now() - cache.at > CACHE_MS) {
    const departures = nextDepartures(index, { lines: config.lines, limit: BOARD_SIZE, isRunning });
    cache = { at: Date.now(), body: toBoard(departures) };
  }
  res.json(cache.body);
});

app.listen(config.port, () => console.log(`bus proxy for ${index.stop.name} on http://localhost:${config.port}`));
