import { addDays, londonYmd } from '../lib/london-time.js';

// BODS keeps vehicles in the feed for hours after their last report; only trust recent ones.
const FRESH_S = 5 * 60;

/**
 * Which timetable services live buses show are actually running, per service date.
 * Used to overrule the timetable when it says a service isn't running but its buses are out.
 * With no live buses (Christmas Day, a strike) nothing is overruled.
 */
export class RunningServices {
  #seen = new Map(); // "YYYYMMDD" -> Set of service ids

  /** Record a GTFS-RT snapshot. Returns how many vehicles were fresh enough to use. */
  update(index, vehicles, nowMs = Date.now()) {
    const today = londonYmd(new Date(nowMs));
    let fresh = 0;
    for (const v of vehicles) {
      if (!v.tripId || !v.timestamp || nowMs / 1000 - v.timestamp > FRESH_S) continue;
      fresh += 1;
      const serviceId = index.trips[v.tripId]?.serviceId ?? index.serviceOfTrip?.[v.tripId];
      if (!serviceId) continue;
      const day = v.startDate || today; // a bus just after midnight may still be on yesterday's timetable
      if (!this.#seen.has(day)) this.#seen.set(day, new Set());
      this.#seen.get(day).add(serviceId);
    }
    const oldest = addDays(today, -1);
    for (const day of this.#seen.keys()) if (day < oldest) this.#seen.delete(day);
    return fresh;
  }

  has(serviceId, ymd) {
    return this.#seen.get(ymd)?.has(serviceId) ?? false;
  }

  servicesOn(ymd) {
    return [...(this.#seen.get(ymd) ?? [])];
  }

  clear() {
    this.#seen.clear();
  }
}
