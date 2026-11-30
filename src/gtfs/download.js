import { createWriteStream, existsSync, statSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';

const gtfsUrl = (region) => `https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/${region}/`;

export async function ensureFeed({ region, dir, maxAgeMs, log = () => {} }) {
  const file = path.join(dir, `${region}.zip`);
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < maxAgeMs) return file;

  await mkdir(dir, { recursive: true });
  const tmp = `${file}.part`;
  const started = Date.now();
  log(`downloading ${gtfsUrl(region)} ...`);
  try {
    const res = await fetch(gtfsUrl(region), { signal: AbortSignal.timeout(15 * 60_000) });
    if (!res.ok) throw new Error(`GTFS download failed: HTTP ${res.status} ${res.statusText}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
    await (await yauzl.openPromise(tmp)).close(); // throws if it isn't a readable zip
    await rename(tmp, file);
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
  log(`downloaded ${(statSync(file).size / 1e6).toFixed(0)} MB in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  return file;
}
