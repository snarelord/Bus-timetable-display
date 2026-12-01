// Dates are passed around as GTFS-style "YYYYMMDD" strings for the Europe/London calendar day
const TZ = 'Europe/London';
const ymdFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hhmmFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const offsetFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, timeZoneName: 'longOffset' });
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short' });

const parts = (ymd) => [Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8))];

export const londonYmd = (date = new Date()) => ymdFormat.format(date).replaceAll('-', '');
export const londonHHMM = (ms) => hhmmFormat.format(new Date(ms));
export const londonWeekday = (ms) => weekdayFormat.format(new Date(ms)); // "Wed"

export function addDays(ymd, days) {
  const [y, m, d] = parts(ymd);
  return new Date(Date.UTC(y, m, d + days)).toISOString().slice(0, 10).replaceAll('-', '');
}

// 0 = Monday ... 6 = Sunday (the column order of calendar.txt) 
export function weekdayIndex(ymd) {
  const [y, m, d] = parts(ymd);
  return (new Date(Date.UTC(y, m, d)).getUTCDay() + 6) % 7;
}

function londonOffsetMinutes(date) {
  const name = offsetFormat.formatToParts(date).find((p) => p.type === 'timeZoneName').value; // "GMT" or "GMT+01:00"
  const m = /GMT([+-])(\d\d):(\d\d)/.exec(name);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

export function serviceDayStartMs(ymd) {
  const [y, m, d] = parts(ymd);
  const noonUtc = Date.UTC(y, m, d, 12);
  return noonUtc - londonOffsetMinutes(new Date(noonUtc)) * 60_000 - 12 * 3_600_000;
}

// "25:10:00" -> seconds after the service-day start (may exceed 24h)
export function gtfsTimeToSeconds(time) {
  if (!time) return null;
  const [h, m, s] = time.split(':').map(Number);
  return h * 3600 + m * 60 + (s || 0);
}
