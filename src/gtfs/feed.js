import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { ensureFeed } from './download.js';
import { buildIndex, INDEX_VERSION } from './build-index.js';

const DAY_MS = 24 * 3_600_000;
const GTFS_DIR = path.join(config.dataDir, 'gtfs');
const INDEX_FILE = path.join(GTFS_DIR, 'index.json');

async function loadIndex() {
  try {
    const index = JSON.parse(await readFile(INDEX_FILE, 'utf8'));
    return index.version === INDEX_VERSION && index.stop.id === config.stop.atco ? index : null;
  } catch {
    return null;
  }
}

export const isFresh = (index) => Boolean(index) && Date.now() - Date.parse(index.builtAt) < DAY_MS;

export async function getIndex({ rebuild = false, log = console.log } = {}) {
  const existing = await loadIndex();
  if (!rebuild && isFresh(existing)) return existing;
  try {
    const zip = await ensureFeed({ region: config.gtfsRegion, dir: GTFS_DIR, maxAgeMs: DAY_MS, log });
    const index = await buildIndex(zip, config.stop.atco, { log });
    await mkdir(GTFS_DIR, { recursive: true });
    await writeFile(`${INDEX_FILE}.tmp`, JSON.stringify(index));
    await rename(`${INDEX_FILE}.tmp`, INDEX_FILE);
    return index;
  } catch (err) {
    if (!existing) throw err;
    log(`GTFS refresh failed, still using index built ${existing.builtAt}: ${err.message}`);
    return existing;
  }
}
