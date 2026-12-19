import Link from "next/link";
import { ArrowOutward, Error as ErrorIcon, Info, KeyboardArrowDown, Warning } from "@material-symbols-svg/react/w300";
import { LookLink } from "@/components/flagged-table";
import { formatMonthYear, formatPeriod } from "@/lib/dates";
import { notTakenAdvice } from "@/lib/payslip";

// What to clear before the cutoff moves on (deductions-and-totals ticket 13):
// "To fix" rows link to where each is fixed; "Notices" have no link. Nothing at
// all when there's nothing to show. Built from what the page already loads.
export function NeedsAttention({
  cutoffId,
  warned,
  attendance,
  requestsWaiting,
  emptyDays,
  missingMonthEnd,
  earlier,
  notTaken,
  latePay,
}: {
  cutoffId: string;
  warned: number;
  /** Employees whose attendance the Attendance page marks "Needs a look". */
  attendance: number;
  requestsWaiting: number;
  emptyDays: number;
  missingMonthEnd: string | null;
  earlier: { id: string; period_start: string; period_end: string }[];
  /** Formatted on the server, like "SSS ₱100.00, PhilHealth ₱200.00". */
  notTaken: { name: string; amounts: string; maternityMonth: boolean }[];
  /** "Juan Cruz's final pay is due by October 2." A notice only (PAY-26, LA 06-2020). */
  latePay: string[];
}) {
  const attendancePage = `/attendance/cutoffs/${cutoffId}`;
  const fixes = [
    requestsWaiting ? { href: attendancePage, label: requestsWaiting === 1 ? "1 request is waiting" : `${requestsWaiting} requests are waiting` } : null,
    // Filters the register to them, like the callout's Show them.
    warned ? { href: "#register", look: true, label: warned === 1 ? "1 payslip needs a look" : `${warned} payslips need a look` } : null,
    attendance ? {
      href: attendancePage,
      label: attendance === 1 ? "1 employee's attendance needs a look" : `${attendance} employees' attendance needs a look`,
    } : null,
    emptyDays ? { href: attendancePage, label: emptyDays === 1 ? "1 working day has no attendance" : `${emptyDays} working days have no attendance` } : null,
    ...earlier.map((e) => ({ href: `/payroll/cutoffs/${e.id}`, label: `Approve ${formatPeriod(e.period_start, e.period_end)} first` })),
  ].filter((f) => f !== null);
  const notices = [
    missingMonthEnd ? `${formatMonthYear(missingMonthEnd)} has no second cutoff yet, so its PhilHealth and the rest of its SSS aren't taken` : null,
    // Contributions the month owes that net pay couldn't cover, or that nobody
    // takes because they left before the month end (contribution-split ticket 03).
    ...notTaken.map((n) => `Contributions not taken for ${n.name}: ${n.amounts}. ${notTakenAdvice(n.maternityMonth)}`),
    ...latePay,
  ].filter((n) => n !== null);
  const n = fixes.length + notices.length;
  if (!n) return null;
  const counts = [
    fixes.length ? `${fixes.length} to fix` : null,
    notices.length === 1 ? "1 notice" : notices.length ? `${notices.length} notices` : null,
  ].filter(Boolean).join(" · ");

  // An amber row at the card's foot; the list floats over the page when opened.
  // While the cards scroll sideways (under 1024px) that would clip, so there the
  // list opens in the card instead.
  return (
    <details className="group relative mt-auto">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-md border border-notice-line bg-notice-bg px-3 py-2.5 text-notice-ink [&::-webkit-details-marker]:hidden">
        <Warning width={18} height={18} aria-hidden="true" className="flex-none" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">
            {n} {n === 1 ? "item needs" : "items need"} review before sending
          </span>
          <span className="text-xs">{counts}</span>
        </span>
        <KeyboardArrowDown width={16} height={16} aria-hidden="true" className="flex-none transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute top-full right-0 left-0 z-20 mt-1 min-w-72 overflow-hidden rounded-lg border border-hairline bg-surface pb-1.5 text-sm text-ink shadow-float @max-[64rem]:static @max-[64rem]:shadow-none">
        {fixes.length ? (
          <>
            <p className="px-3 pt-2.5 pb-1.5 text-xs font-medium text-slate">To fix</p>
            <ul aria-label="To fix">
              {fixes.map((f, i) => {
                const row = "flex items-start gap-2.5 px-3 py-2 hover:bg-copy-2";
                const inside = (
                  <>
                    <ErrorIcon width={16} height={16} aria-hidden="true" className="mt-0.5 flex-none text-notice-ink" />
                    <span className="min-w-0 flex-1">{f.label}</span>
                    <ArrowOutward width={14} height={14} aria-hidden="true" className="mt-1 flex-none text-link" />
                  </>
                );
                return (
                  <li key={i} className="border-t border-rule">
                    {"look" in f ? <LookLink href={f.href} className={row}>{inside}</LookLink> : <Link href={f.href} className={row}>{inside}</Link>}
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
        {notices.length ? (
          <>
            <p className={`px-3 pt-2.5 pb-1.5 text-xs font-medium text-slate ${fixes.length ? "border-t border-rule" : ""}`}>Notices</p>
            <ul aria-label="Notices">
              {notices.map((text, i) => (
                <li key={i} className="flex items-start gap-2.5 px-3 py-1.5">
                  <Info width={16} height={16} aria-hidden="true" className="mt-0.5 flex-none text-slate" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </details>
  );
}
