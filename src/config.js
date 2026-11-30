import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

// A blank value in .env (e.g. `BBOX=`) counts as unset, so the default applies.
const get = (name, fallback) => process.env[name]?.trim() || fallback;

// BBOX is always written minLon,minLat,maxLon,maxLat (the SIRI-VM order)
function parseBbox(value) {
  const nums = value.split(',').map(Number);
  const [minLon, minLat, maxLon, maxLat] = nums;
  const looksLikeEngland = minLat > 49 && maxLat < 56 && minLon > -7 && maxLon < 2;
  if (nums.length !== 4 || nums.some(Number.isNaN) || minLon >= maxLon || minLat >= maxLat || !looksLikeEngland) {
    throw new Error(`BBOX must be minLon,minLat,maxLon,maxLat around an English location, got "${value}"`);
  }
  return { minLon, minLat, maxLon, maxLat };
}

export const config = {
  bodsApiKey: get('BODS_API_KEY', null),
  bbox: parseBbox(get('BBOX', '-2.6176,51.4290,-2.5744,51.4560')),
  // Confirmed lon-first on 2026-11-30 `npm run dump` re checks it on every run
  gtfsRtBboxOrder: get('GTFSRT_BBOX_ORDER', 'minLon,minLat,maxLon,maxLat'),
  stop: {
    atco: get('STOP_ATCO', '0100BRA10068'),
    // Position from GTFS stops.txt; the server uses the GTFS index's own copy.
    lat: Number(get('STOP_LAT', 51.44352)),
    lon: Number(get('STOP_LON', -2.59438)),
  },
  lines: get('BOARD_LINES', '24,74,75,76,m1').split(',').map((s) => s.trim()).filter(Boolean),
  gtfsRegion: get('GTFS_REGION', 'south_west'),
  dataDir: fileURLToPath(new URL('../data/', import.meta.url)),
  port: Number(get('PORT', 3000)),
};
