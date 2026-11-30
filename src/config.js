import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const env = process.env;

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
  bodsApiKey: env.BODS_API_KEY || null,
  bbox: parseBbox(env.BBOX ?? '-2.6176,51.4290,-2.5744,51.4560'),
  // Confirmed lon-first on 2026-11-30 `npm run dump` re checks it on every run
  gtfsRtBboxOrder: env.GTFSRT_BBOX_ORDER ?? 'minLon,minLat,maxLon,maxLat',
  stop: {
    atco: env.STOP_ATCO ?? '0100BRA10068',
    lat: Number(env.STOP_LAT ?? 51.4425),
    lon: Number(env.STOP_LON ?? -2.596),
  },
  lines: (env.LINES ?? '24,75,76,A1,m1').split(',').map((s) => s.trim()).filter(Boolean),
  port: Number(env.PORT ?? 3000),
};
