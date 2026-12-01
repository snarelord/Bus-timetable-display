import { fetchGtfsRt } from '../bods/gtfs-rt.js';

/**
 * Poll BODS GTFS-RT for the bounding box every `intervalMs` and hand each snapshot to `onVehicles`.
 * Failures are logged once per distinct error and retried at the next interval.
 * Returns a status object that stays up to date, for /health.
 */
export function startLivePoller({ apiKey, bbox, bboxOrder, intervalMs, onVehicles, log = console.log }) {
  const status = { lastOkAt: null, vehicles: 0, error: null };
  let busy = false;

  async function poll() {
    if (busy) return;
    busy = true;
    try {
      const { vehicles } = await fetchGtfsRt(bbox, apiKey, { bboxOrder });
      Object.assign(status, { lastOkAt: new Date().toISOString(), vehicles: vehicles.length, error: null });
      onVehicles(vehicles);
    } catch (err) {
      const message = err.message.split('\n')[0];
      if (status.error !== message) log(`live poll failed: ${message}`);
      status.error = message;
    } finally {
      busy = false;
    }
  }

  poll();
  setInterval(poll, intervalMs);
  return status;
}
