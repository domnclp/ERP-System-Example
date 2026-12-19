import { dayResult, fieldRegular, formatMinutes, isLeave, paidMinutes, savedDay, STATUS_LABEL, type SavedRow, type WorkDay } from "./attendance";
import { overtimeMinutes } from "./attendance-requests";
import type { cutoffDays } from "./cutoffs";
import { formatClock, formatDateWithWeekday } from "./dates";

type Day = ReturnType<typeof cutoffDays>["days"][number];
export type TimeRecordRow = { date: string; status: string; times: string[]; late: string; undertime: string; overtime: string };

/** The schedule line: the work schedule's two sessions, or "Flexible schedule" for field staff (ATT-12). */
export function scheduleLabel(work: WorkDay, flexible: boolean) {
  if (flexible) return "Flexible schedule";
  const am = (t: string) => formatClock(t).replace(/ (AM|PM)$/, "");
  const span = (from: string, to: string) =>
    formatClock(from).slice(-2) === formatClock(to).slice(-2) ? `${am(from)}–${formatClock(to)}` : `${formatClock(from)}–${formatClock(to)}`;
  return `${span(work.start, work.morningEnd)}, ${span(work.afternoonStart, work.end)}`;
}

// A day with nothing saved: the sheet's empty choice; an unworked regular holiday on a working day is a Holiday.
const emptyStatus = (day: Day) =>
  day.rest && day.kind !== "work" ? "Rest day" : day.holiday?.kind === "regular" ? "Holiday" : day.kind === "holiday" ? "Not worked" : "No entry yet";

// A saved day's late, undertime and overtime, as measured before any decision.
function measured(d: SavedRow, work: WorkDay) {
  const { before, sessions: t, overtimeIn, overtimeOut } = savedDay(d);
  const r = dayResult(before, work);
  return { before, sessions: t, late: r.lateMinutes, undertime: r.undertimeMinutes, overtime: overtimeMinutes(d.status, overtimeIn, overtimeOut, work, t.nextDay, t.fieldDay) };
}

/**
 * One row per date of the cutoff, in date order (ATT-12). The times are as saved;
 * late, undertime and overtime are as measured, before any decision. A flexible
 * schedule's page has one time in and one time out; a schedule's has all four.
 */
export function timeRecordRows(days: Day[], saved: SavedRow[], work: WorkDay, flexible: boolean): TimeRecordRow[] {
  const byDate = new Map(saved.map((d) => [d.work_date, d]));
  const minutes = (n: number) => (n ? formatMinutes(n) : "");
  return days.map((day) => {
    const d = byDate.get(day.date);
    const date = formatDateWithWeekday(day.date, { year: false });
    if (!d) return { date, status: emptyStatus(day), times: Array(flexible ? 2 : 4).fill(""), late: "", undertime: "", overtime: "" };
    const { sessions: t, late, undertime, overtime } = measured(d, work);
    const clock = (time: string) => (time ? formatClock(time) : "");
    const out = (time: string) => clock(time) + (time && time === t.afternoonOut && t.nextDay ? " (next day)" : "");
    // A flexible page shows the morning's time in and the afternoon's time out as saved; a half day's own session.
    const half = d.status === "half_day";
    const times = flexible
      ? [clock(t.morningIn || (half ? t.afternoonIn : "")), out(t.afternoonOut || (half ? t.morningOut : ""))]
      : [clock(t.morningIn), clock(t.morningOut), clock(t.afternoonIn), out(t.afternoonOut)];
    return { date, status: STATUS_LABEL[d.status], times, late: minutes(late), undertime: minutes(undertime), overtime: minutes(overtime) };
  });
}

/** What one date shows on the time records sheet: the regular minutes worked, or a mark ("" on a rest day or a special day not worked). */
export type SheetDay = { minutes: number } | { mark: "A" | "L" | "H" | "–" | "" };
export type SheetTotals = { hours: number; late: number; undertime: number; overtime: number };
export type SheetRow = SheetTotals & { name: string; days: SheetDay[] };

/**
 * One employee's row on the time records sheet (ATT-12), in minutes. A day's hours are
 * the paid hours less late and undertime, without overtime, all as measured
 * before any decision. A Present day missing a time shows its paid hours, as
 * payroll pays it. Every leave is "L": other employees see the sheet.
 */
export function sheetRow(name: string, days: Day[], saved: SavedRow[], work: WorkDay): SheetRow {
  const byDate = new Map(saved.map((d) => [d.work_date, d]));
  const total: SheetTotals = { hours: 0, late: 0, undertime: 0, overtime: 0 };
  const cells = days.map((day): SheetDay => {
    const d = byDate.get(day.date);
    if (!d) {
      const status = emptyStatus(day);
      return { mark: status === "Holiday" ? "H" : status === "No entry yet" ? "–" : "" };
    }
    if (d.status === "absent") return { mark: "A" };
    if (d.status === "holiday") return { mark: "H" };
    if (d.status === "rest_day") return { mark: "" };
    if (isLeave(d.status)) return { mark: "L" };
    const { before, late, undertime, overtime } = measured(d, work);
    const field = fieldRegular(before, work);
    const minutes = field
      ? field.own.minutes + field.next.minutes
      : Math.max(0, Math.floor(paidMinutes(work) / (d.status === "half_day" ? 2 : 1)) - late - undertime);
    total.hours += minutes;
    total.late += late;
    total.undertime += undertime;
    total.overtime += overtime;
    return { minutes };
  });
  return { name, days: cells, ...total };
}

/** A department's last row: the minutes per date, and the four totals. */
export function sheetTotals(rows: SheetRow[]): SheetTotals & { days: number[] } {
  const add = (of: (r: SheetRow) => number) => rows.reduce((n, r) => n + of(r), 0);
  return {
    days: (rows[0]?.days ?? []).map((_, i) => add((r) => { const d = r.days[i]; return "minutes" in d ? d.minutes : 0; })),
    hours: add((r) => r.hours), late: add((r) => r.late), undertime: add((r) => r.undertime), overtime: add((r) => r.overtime),
  };
}

/** Minutes as hours:minutes ("0:44", "1197:54"). */
export const hoursMinutes = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
/** Hours worked: whole hours alone ("8"), else hours:minutes ("7:06"). */
export const hoursWorked = (n: number) => (n % 60 ? hoursMinutes(n) : String(n / 60));

export type SheetDepartment = { name: string; rows: SheetRow[] };

/** The sheet's tables: one per department in name order, each in the order given, then "No department". */
export function sheetDepartments(people: { department: string | null; row: SheetRow }[]): SheetDepartment[] {
  const byName = Map.groupBy(people, (p) => p.department);
  return [...byName.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([name, of]) => ({ name: name ?? "No department", rows: of.map((p) => p.row) }));
}

/** Part of a department's table on one page: rows from `start`, its total row only where the department ends. */
export type SheetPart = { department: SheetDepartment; start: number; rows: SheetRow[]; last: boolean };

/**
 * Shares the departments over the pages. A table starts with at least two
 * employees under its heading (or the only one), and its total row always has
 * an employee above it on the same page. `room` is the height for tables on the
 * first page and on the others, in the same unit as the row heights.
 */
export function sheetPages(departments: SheetDepartment[], room: { first: number; other: number }, height: { head: number; row: number; total: number }): SheetPart[][] {
  const pages: SheetPart[][] = [[]];
  let left = room.first;
  for (const department of departments) {
    const all = department.rows;
    for (let start = 0; start < all.length; ) {
      const rest = all.length - start;
      const fit = Math.floor((left - height.head) / height.row);
      const last = left >= height.head + rest * height.row + height.total;
      const take = last ? rest : Math.min(fit, rest - 1);
      const page = pages[pages.length - 1];
      // An empty page takes what fits, so this always moves on.
      if (!last && take < (start ? 1 : 2) && page.length) {
        pages.push([]);
        left = room.other;
        continue;
      }
      const rows = all.slice(start, start + Math.max(1, take));
      page.push({ department, start, rows, last });
      start += rows.length;
      left -= height.head + rows.length * height.row + (last ? height.total : 0);
      if (!last) {
        pages.push([]);
        left = room.other;
      }
    }
  }
  return pages;
}
