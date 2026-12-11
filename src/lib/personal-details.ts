import { formatDate } from "./dates";

// The form has one Civil status list with Solo parent in it. The database keeps
// the solo parent flag apart, and a solo parent has no other civil status (REC-7).
export const SOLO_PARENT_CHOICE = "solo_parent";
export const civilStatusChoice = (d: { civil_status: string | null; solo_parent: boolean } | null) => (d?.solo_parent ? SOLO_PARENT_CHOICE : (d?.civil_status ?? ""));
export const splitCivilStatus = (choice: string) => (choice === SOLO_PARENT_CHOICE ? { soloParent: true, civilStatus: null } : { soloParent: false, civilStatus: choice || null });

// A missing or expired solo parent ID is a warning, never a refusal: the law
// gives the leave either way (REC-7, PAY-27).
export function soloParentWarning(d: { soloParent: boolean; idNo: string | null; idExpires: string | null }, today: string): string | null {
  if (!d.soloParent) return null;
  if (!d.idNo) return "There's no solo parent ID on record. Ask for it.";
  if (d.idExpires && d.idExpires < today) return `The solo parent ID expired on ${formatDate(d.idExpires)}. Ask for the renewed one.`;
  return null;
}

// Solo parent leave as of today (PAY-27, RA 11861): 7 working days a year for a
// solo parent with 6 months since the hire date. taken is this year's days.
// The database enforces it (statutory_leave_check); this only shows it.
export function soloParentLeave(d: { soloParent: boolean } | null, hireDate: string | null, taken: string[], today: string) {
  const qualifies = !!d?.soloParent && !!hireDate && sixMonthsAfter(hireDate) <= today;
  const allowed = qualifies ? 7 : 0;
  return { qualifies, allowed, used: taken.length, left: Math.max(allowed - taken.length, 0) };
}

// Confidential leave this year (PAY-27, RA 9262 Sec. 43): 10 working days for a
// woman, plus the year's extra days from protection orders. taken is this
// year's days. The database enforces it (statutory_leave_check).
export function confidentialLeave(d: { sex: string | null } | null, extraDays: number, taken: string[]) {
  const qualifies = d?.sex === "female";
  const allowed = qualifies ? 10 + extraDays : 0;
  return { qualifies, allowed, used: taken.length, left: Math.max(allowed - taken.length, 0) };
}

// As Postgres's date + interval '6 months': the same day, or the month's last.
function sixMonthsAfter(iso: string) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m + 5, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}

// Paternity leave as of today (PAY-27): 7 working days for the latest delivery
// on or before today, the first 4 deliveries only, for a married man. Days used
// count from that delivery. The database enforces it (statutory_leave_check);
// this only shows it on the Leave table.
export function paternityLeave(
  d: { sex: string | null; civilStatus: string | null } | null,
  deliveries: string[],
  taken: string[],
  today: string,
) {
  const before = deliveries.filter((x) => x <= today).sort();
  const latest = before.at(-1);
  const qualifies = d?.sex === "male" && d.civilStatus === "married" && !!latest && before.length <= 4;
  const allowed = qualifies ? 7 : 0;
  const used = latest ? taken.filter((t) => t >= latest).length : 0;
  return { qualifies, allowed, used, left: Math.max(allowed - used, 0) };
}

// The statutory leave kinds someone can have (PAY-27): paternity leave for a
// married man, solo parent leave for a solo parent, special leave for women,
// Confidential leave and maternity leave for a woman, the maternity leave
// allocation once a delivery is recorded that her own maternity leave doesn't
// cover (deliveries counts those). Waiting on the hire date, a delivery
// or days left doesn't remove a kind. statutory_leave_open filters the sheet's
// picker the same way.
export function statutoryKinds(d: { sex: string | null; civilStatus: string | null; soloParent: boolean } | null, deliveries: number) {
  const woman = d?.sex === "female";
  return {
    paternity_leave: d?.sex === "male" && d.civilStatus === "married",
    solo_parent_leave: !!d?.soloParent,
    special_leave_women: woman,
    vawc_leave: woman,
    maternity_leave: woman,
    maternity_leave_allocation: deliveries > 0,
  };
}
