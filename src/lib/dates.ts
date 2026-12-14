// Dates as admins read them, month first ("Jan 1, 2026"), in Manila time
// (Super Admin, 2026-10-27). September is "Sept".
//
// Calendar dates ("2026-01-01", no time) are read as UTC so the day never
// shifts with the server's time zone; timestamps are shown in Manila.

const MANILA = "Asia/Manila";

const fmt = (options: Intl.DateTimeFormatOptions, timeZone = "UTC") => {
  const f = new Intl.DateTimeFormat("en-US", { ...options, timeZone });
  return (d: Date) => f.format(d).replace(/\bSep\b/, "Sept");
};
const monthDay = fmt({ month: "short", day: "numeric" });
const monthDayYear = fmt({ month: "short", day: "numeric", year: "numeric" });
const fullMonthDay = fmt({ month: "long", day: "numeric" });
const fullMonthDayYear = fmt({ month: "long", day: "numeric", year: "numeric" });
const withWeekday = fmt({ weekday: "short", month: "short", day: "numeric", year: "numeric" });
const withWeekdayNoYear = fmt({ weekday: "short", month: "short", day: "numeric" });
const weekday = fmt({ weekday: "long" });
const monthYear = fmt({ month: "long", year: "numeric" });
const shortMonth = fmt({ month: "short" });
const stampDay = fmt({ month: "short", day: "numeric", year: "numeric" }, MANILA);
const stamp = fmt({ month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }, MANILA);
const stampTime = fmt({ hour: "numeric", minute: "2-digit" }, MANILA);

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

// Today's date in Manila as YYYY-MM-DD, whatever the server's time zone.
export function todayInManila(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: MANILA }).format(now);
}

// A YYYY-MM month from the address, or today's month, with its first and last day.
export function pickMonth(asked: unknown, today: string) {
  const month = typeof asked === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7);
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return { month, from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

// A YYYY-MM month moved by some months.
export const shiftMonth = (month: string, by: number) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 7);

/** "2026-01-01" → "Jan 1, 2026" */
export const formatDate = (iso: string) => monthDayYear(utc(iso));

/** "2026-11-05" → "Thu, Nov 5, 2026", or "Thu, Nov 5" without the year. */
export const formatDateWithWeekday = (iso: string, { year = true } = {}) => (year ? withWeekday : withWeekdayNoYear)(utc(iso));

// A run of dates, naming the month and year once where both dates share them.
function period(start: string, end: string, md: (d: Date) => string, year: boolean) {
  const s = utc(start);
  const e = utc(end);
  const y = year ? `, ${e.getUTCFullYear()}` : "";
  if (s.getUTCFullYear() !== e.getUTCFullYear()) return year ? `${md(s)}, ${s.getUTCFullYear()} – ${md(e)}${y}` : `${md(s)} – ${md(e)}`;
  if (s.getUTCMonth() !== e.getUTCMonth()) return `${md(s)} – ${md(e)}${y}`;
  if (s.getUTCDate() === e.getUTCDate()) return `${md(s)}${y}`;
  return `${md(s)}–${e.getUTCDate()}${y}`;
}

/** A cutoff's dates: "Oct 16–31, 2026", or "Oct 28 – Nov 3, 2026" across two months. */
export const formatPeriod = (start: string, end: string) => period(start, end, monthDay, true);

/** The cutoff pages write months in full: "October 16–31, 2026", "October 28 – November 3, 2026". */
export const formatLongPeriod = (start: string, end: string, { year = true } = {}) => period(start, end, fullMonthDay, year);

/** "2026-10-27" → "October 27" */
export const formatFullDayMonth = (iso: string) => fullMonthDay(utc(iso));

/** "2026-11-15" → "Nov 15" */
export const formatDayMonth = (iso: string) => monthDay(utc(iso));

/** "2026-10-15" → "October 15, 2026" */
export const formatLongDate = (iso: string) => fullMonthDayYear(utc(iso));

/** "2026-10-15" → "Oct 15, 2026", as date fields show it. */
export const formatFieldDate = formatDate;

/** "2026-10-15" → "October 2026" */
export const formatMonthYear = (iso: string) => monthYear(utc(iso));

/** "2026-09-01" → "Sept" */
export const formatShortMonth = (iso: string) => shortMonth(utc(iso));

/** "2026-11-15" → "Sunday" */
export const formatWeekday = (iso: string) => weekday(utc(iso));

/** A run of days without the year: "Oct 16", "Oct 16–17", or "Oct 30 – Nov 2". */
export const formatDayRange = (start: string, end: string) => period(start, end, monthDay, false);

/** A timestamp's day in Manila: "Oct 24, 2026" */
export const formatStampDate = (timestamp: string) => stampDay(new Date(timestamp));

/** A timestamp's time in Manila: "3:39 PM" */
export const formatStampTime = (timestamp: string) => stampTime(new Date(timestamp));

/** A timestamp in Manila: "Oct 24, 2026, 3:39 PM" */
export const formatStamp = (timestamp: string | Date) => stamp(typeof timestamp === "string" ? new Date(timestamp) : timestamp);

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Clock times. The database stores "HH:MM" (24-hour); fields show "8:16 AM".
export function formatClock(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// What someone types into a time field → "HH:MM", or null when it isn't a time.
// Takes "8:16 am", "8:16AM", "5pm", "5 pm", "17:00" and "8:16" (24-hour without AM/PM).
export function parseClock(text: string): string | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?$/i.exec(text.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  const half = m[3]?.toLowerCase();
  if (min > 59) return null;
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half === "p" ? 12 : 0);
  } else if (h > 23 || m[2] === undefined) {
    // A bare "5" could be 5 AM or 5 PM, so it needs AM/PM or minutes.
    return null;
  }
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
