import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config.js';
import { getIndex, isFresh } from './gtfs/feed.js';
import { nextDepartures } from './gtfs/timetable.js';
import { londonHHMM } from './lib/london-time.js';

const BOARD_SIZE = 5;
const CACHE_MS = 30_000;
const REFRESH_CHECK_MS = 60 * 60_000;

// First run downloads the GTFS zip (~450 MB) and builds the index; later starts load it from disk.
let index = await getIndex();
let cache = { at: 0, body: [] };

// The index is rebuilt once it is a day old. A failed refresh keeps the old index and is retried
// at the next check. A slow BODS download can outlast the check interval, so never run two at once
let refreshing = false;
setInterval(async () => {
  if (refreshing || isFresh(index)) return;
  refreshing = true;
  try {
    index = await getIndex();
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

app.get('/health', (_req, res) => res.json({ ok: true, stop: index.stop.name, indexBuilt: index.builtAt }));

// Timetable only for now; live tracking (steps 3-4) will replace `time` with `mins` for tracked buses.
app.get('/departures', (_req, res) => {
  if (Date.now() - cache.at > CACHE_MS) {
    const departures = nextDepartures(index, { lines: config.lines, limit: BOARD_SIZE });
    cache = {
      at: Date.now(),
      body: departures.map((d) => ({ line: d.line, dest: d.dest, time: londonHHMM(d.at), live: false })),
    };
  }
  res.json(cache.body);
});

app.listen(config.port, () => console.log(`bus proxy for ${index.stop.name} on http://localhost:${config.port}`));
