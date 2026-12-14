// Who a cutoff is about (glossary: Expected to attend, No entry yet; ATT-6).
// Every screen and payroll ask here, so their counts agree. Pure: no database.

// separatedOn: the last day of work. Omitted, a separated employee is never expected.
export type Member = { status: string; hireDate: string | null; separatedOn?: string | null };

/** A date that has passed: before today in Manila. Today and later are No entry yet (ATT-6). */
export const passed = (date: string, today: string) => date < today;

/** Hired on or before the date; no hire date counts as hired. */
export const hiredBy = (p: Pick<Member, "hireDate">, date: string) => !p.hireDate || p.hireDate <= date;

/** Separated, and the date is on or before their last day of work (decision 20). */
const stillWorking = (p: Member, date: string) => p.status === "separated" && !!p.separatedOn && date <= p.separatedOn;

/** Expected to attend on a date: active, on leave, or separated up to the last day of work; hired by then. */
export const expectedOn = (p: Member, date: string) =>
  (p.status === "active" || p.status === "on_leave" || stillWorking(p, date)) && hiredBy(p, date);

/** Expected to attend in a cutoff: active or on leave, hired by the period end. */
export const expectedInCutoff = (p: Member, period: { end: string }) => expectedOn(p, period.end);

/** An empty day (ATT-6): a working day that has passed with nothing entered, for an employee active (or separated, up to the last day of work) and hired by then. */
export const isEmptyDay = (p: Member, day: { date: string; kind: string }, entered: boolean, today: string) =>
  day.kind === "work" && !entered && passed(day.date, today) && (p.status === "active" || stillWorking(p, day.date)) && hiredBy(p, day.date);

/** Bale that counts: anything not rejected. */
export const keptBale = <B extends { decision?: string | null }>(bale: B[]) => bale.filter((b) => b.decision !== "rejected");

/**
 * On the Attendance page: everyone not separated, and a separated employee while
 * the cutoff reaches their last day of work or they have saved days or bale that wasn't rejected.
 */
export const onAttendanceList = (
  p: { status: string; separatedOn?: string | null },
  days: unknown[],
  bale: { decision?: string | null }[],
  period: { start: string },
) => p.status !== "separated" || (!!p.separatedOn && p.separatedOn >= period.start) || days.length > 0 || keptBale(bale).length > 0;
