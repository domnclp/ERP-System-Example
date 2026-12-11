import Link from "next/link";
import { ArrowUpRight, NavArrowDown, WarningCircle } from "iconoir-react";
import { nameLink } from "@/components/ui";
import { formatMonthYear, formatPeriod } from "@/lib/dates";
import { notTakenAdvice } from "@/lib/payslip";

// What to clear before the cutoff moves on (deductions-and-totals ticket 13):
// short lines under the workflow, each linked to where it's fixed, and nothing
// at all when there's nothing to fix. Built from what the page already loads.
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
  const linkClass = `inline-flex items-center gap-1 ${nameLink}`;
  const arrow = <ArrowUpRight width={14} height={14} aria-hidden="true" />;
  const items = [
    requestsWaiting ? (
      <Link href={`/attendance/cutoffs/${cutoffId}`} className={linkClass}>
        {requestsWaiting === 1 ? "1 request is waiting" : `${requestsWaiting} requests are waiting`}
        {arrow}
      </Link>
    ) : null,
    warned ? <a href="#register" className={linkClass}>{warned === 1 ? "1 payslip needs a look" : `${warned} payslips need a look`}{arrow}</a> : null,
    attendance ? (
      <Link href={`/attendance/cutoffs/${cutoffId}`} className={linkClass}>
        {attendance === 1 ? "1 employee's attendance needs a look" : `${attendance} employees' attendance needs a look`}
        {arrow}
      </Link>
    ) : null,
    emptyDays ? (
      <Link href={`/attendance/cutoffs/${cutoffId}`} className={linkClass}>
        {emptyDays === 1 ? "1 working day has no attendance" : `${emptyDays} working days have no attendance`}
        {arrow}
      </Link>
    ) : null,
    missingMonthEnd ? `${formatMonthYear(missingMonthEnd)} has no second cutoff yet, so its PhilHealth and the rest of its SSS aren't taken` : null,
    ...earlier.map((e) => (
      <>
        Approve <Link href={`/payroll/cutoffs/${e.id}`} className={linkClass}>{formatPeriod(e.period_start, e.period_end)}{arrow}</Link> first
      </>
    )),
    // Contributions the month owes that net pay couldn't cover, or that nobody
    // takes because they left before the month end (contribution-split ticket 03).
    ...notTaken.map((n) => `Contributions not taken for ${n.name}: ${n.amounts}. ${notTakenAdvice(n.maternityMonth)}`),
    ...latePay,
  ].filter(Boolean);
  if (!items.length) return null;
  const n = items.length;

  // A closed one-line row at the card's foot; the list floats over the page when
  // opened. While the cards scroll sideways (under 1024px) that would clip, so
  // there the list opens in the card instead.
  return (
    <details className="group relative mt-auto">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-hairline px-3 py-2 text-sm font-medium text-notice-ink [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full bg-amber-500" />
        <span className="min-w-0 flex-1 truncate">
          {n} {n === 1 ? "item needs" : "items need"} review before sending
        </span>
        <NavArrowDown width={14} height={14} aria-hidden="true" className="flex-none text-slate transition-transform group-open:rotate-180" />
      </summary>
      <ul aria-label="Needs attention" className="absolute top-full right-0 left-0 z-20 mt-1 flex @max-[64rem]:static min-w-72 flex-col gap-2 rounded-xl border border-hairline bg-surface p-4 text-sm text-ink shadow-lg">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <WarningCircle width={16} height={16} aria-hidden="true" className="mt-0.5 flex-none text-notice-ink" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

