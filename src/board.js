import { londonHHMM, londonWeekday, londonYmd } from './lib/london-time.js';

/**
 * The JSON the ESP32 and the web page get:
 *   [{ line, dest, time: "HH:MM", live: false, day?: "Wed" }]
 * `day` is only there when a departure isn't today (late at night, or a day with no buses), so
 * tomorrow's first buses can't be mistaken for a board that has stopped updating.
 */
export function toBoard(departures, now = Date.now()) {
  const today = londonYmd(new Date(now));
  return departures.map((d) => {
    const item = { line: d.line, dest: d.dest, time: londonHHMM(d.at), live: false };
    if (londonYmd(new Date(d.at)) !== today) item.day = londonWeekday(d.at);
    return item;
  });
}
