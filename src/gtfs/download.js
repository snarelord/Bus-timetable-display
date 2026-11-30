import { createWriteStream, existsSync, statSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';

const gtfsUrl = (region) => `https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/${region}/`;
const mb = (bytes) => `${(bytes / 1e6).toFixed(0)} MB`;

// BODS speed varies a lot...
const STALL_MS = 3 * 60_000;
const MAX_MS = 4 * 3_600_000;
const PROGRESS_EVERY_MS = 60_000;

export async function ensureFeed({ region, dir, maxAgeMs, log = () => {}, url = gtfsUrl(region), stallMs = STALL_MS }) {
  const file = path.join(dir, `${region}.zip`);
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < maxAgeMs) return file;

  await mkdir(dir, { recursive: true });
  const tmp = `${file}.part`;
  const started = Date.now();
  const controller = new AbortController();
  const fail = (message) => () => controller.abort(new Error(`GTFS download ${message}`));
  const maxTimer = setTimeout(fail(`took over ${MAX_MS / 3_600_000} h`), MAX_MS);
  let stallTimer;
  const resetStall = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(fail(`stalled: no data for ${stallMs / 1000} s`), stallMs);
  };

  let bytes = 0;
  let lastLog = Date.now();
  const progress = new Transform({
    transform(chunk, _encoding, done) {
      bytes += chunk.length;
      resetStall();
      if (Date.now() - lastLog >= PROGRESS_EVERY_MS) {
        log(`  ${mb(bytes)} so far (${mb((bytes / (Date.now() - started)) * 1000)}/s)`);
        lastLog = Date.now();
      }
      done(null, chunk);
    },
  });

  log(`downloading ${url} ...`);
  try {
    resetStall();
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`GTFS download failed: HTTP ${res.status} ${res.statusText}`);
    await pipeline(Readable.fromWeb(res.body), progress, createWriteStream(tmp));
    try {
      (await yauzl.openPromise(tmp)).close();
    } catch {
      throw new Error(`GTFS download ended early: got ${mb(bytes)}, which is not a complete zip (BODS closed the connection). Try again later.`);
    }
    await rename(tmp, file);
  } catch (err) {
    await rm(tmp, { force: true });
    throw controller.signal.aborted ? controller.signal.reason : err;
  } finally {
    clearTimeout(maxTimer);
    clearTimeout(stallTimer);
  }
  log(`downloaded ${mb(bytes)} in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  return file;
}
