const BASE_URL = 'https://data.bus-data.dft.gov.uk/api/v1';

// Both SIRI-VM and GTFS-RT take minLon,minLat,maxLon,maxLat (confirmed live 2026-11-30).
// DfT's R client documents minLat,maxLat,minLon,maxLon for GTFS-RT; that is wrong, but the
// alternative is kept so `npm run dump` can detect it if BODS ever changes
export const BBOX_ORDERS = {
  'minLon,minLat,maxLon,maxLat': (b) => [b.minLon, b.minLat, b.maxLon, b.maxLat],
  'minLat,maxLat,minLon,maxLon': (b) => [b.minLat, b.maxLat, b.minLon, b.maxLon],
};

export function bboxParam(bbox, order = 'minLon,minLat,maxLon,maxLat') {
  const toList = BBOX_ORDERS[order];
  if (!toList) throw new Error(`Unknown bbox order "${order}". Use one of: ${Object.keys(BBOX_ORDERS).join(' | ')}`);
  return toList(bbox).join(',');
}

// GET a BODS API path, returns the raw body as a buffer
export async function bodsGet(path, params, apiKey, { timeoutMs = 30000 } = {}) {
  if (!apiKey) throw new Error('BODS_API_KEY is not set. Copy .env.example to .env and add your key.');

  const url = new URL(`${BASE_URL}/${path}/`);
  for (const [key, value] of Object.entries(params)) if (value != null) url.searchParams.set(key, value);
  url.searchParams.set('api_key', apiKey);
  const safeUrl = url.toString().replace(/api_key=[^&]*/, 'api_key=***');

  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new Error(`BODS request failed (${err.message}): ${safeUrl}`);
  }
  const body = Buffer.from(await res.arrayBuffer());
  if (!res.ok) {
    throw new Error(`BODS ${res.status} ${res.statusText}: ${safeUrl}\n${body.toString('utf8', 0, 500)}`);
  }
  return { body, url: safeUrl };
}
