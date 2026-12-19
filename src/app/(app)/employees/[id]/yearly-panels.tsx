import Link from "next/link";
import { card } from "@/components/ui";
import { formatPeso, sum } from "@/lib/money";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { LEAVE_KINDS } from "@/lib/attendance";
import { formatDayMonth, formatPeriod, todayInManila } from "@/lib/dates";
import { loadCashAdvanceHistory, loadLeave, type LeaveSource } from "../../payroll/yearly-data";
import { loadPreviousEmployerPay } from "../../payroll/payslips";
import { loadStatutoryLeave } from "../data";
import { PreviousEmployerForm } from "./previous-employer-form";
import { ConfidentialExtensions } from "./personal-forms";

// A note after the kind when the allowance isn't the yearly days.
const SOURCE: Record<LeaveSource, string> = {
  yearly: "",
  hire_month: "Fewer days for the hire month",
  set: "Allowance set",
};

const COLUMNS: Column[] = [
  { key: "kind", label: "Kind", strong: true, sub: "note" },
  { key: "allowed", label: "Allowed", kind: "number", align: "right" },
  { key: "used", label: "Used", kind: "number", align: "right" },
  { key: "left", label: "Left", kind: "number", align: "right" },
  { key: "taken", label: "Days taken", hide: "md" },
];

const taken = (dates: string[]) => (dates.length ? dates.map(formatDayMonth).join(", ") : null);

// The leave benefit this year (PAY-9), one row per kind: Service incentive leave and Sick
// leave always; for Payroll Approve, each statutory kind they can have or used
// this year (PAY-27, statutoryKinds). Leave is used on the attendance sheet.
// Under the table, one card groups Confidential leave's extra days and `maternity`
// (the Maternity leave panel), each under a rule; it hides when both are empty.
export async function LeaveTable({ employeeId, statutory, canEdit, maternity }: { employeeId: string; statutory: boolean; canEdit: boolean; maternity?: React.ReactNode }) {
  const today = todayInManila();
  const year = Number(today.slice(0, 4));
  const [leave, more] = await Promise.all([loadLeave(employeeId, year), statutory ? loadStatutoryLeave(employeeId, year, today) : null]);
  const rows: Row[] = (
    [
      ["annual", "Service incentive leave", leave.annual],
      ["sick", "Sick leave", leave.sick],
    ] as const
  ).map(([id, kind, k]) => ({
    id,
    kind,
    note: k.source === "set" && k.note ? `${SOURCE.set}: ${k.note}` : SOURCE[k.source] || null,
    allowed: k.allowed,
    used: k.used,
    left: k.left,
    taken: taken(k.dates),
  }));
  const paternity = more?.paternity;
  if (paternity && (more.kinds.paternity_leave || paternity.dates.length)) {
    // Allowed and used are per delivery, for the latest one (PAY-27).
    rows.push({ id: "paternity", kind: LEAVE_KINDS.paternity_leave.label, note: paternity.qualifies ? "Per delivery" : "Opens with a recorded delivery, first 4 only", allowed: paternity.allowed, used: paternity.used, left: paternity.left, taken: taken(paternity.dates) });
  }
  const solo = more?.soloParent;
  if (solo && (solo.soloParent || solo.dates.length)) {
    // A missing or expired ID is a note, never a refusal (REC-7).
    rows.push({ id: "solo-parent", kind: LEAVE_KINDS.solo_parent_leave.label, note: solo.warning ?? (solo.soloParent && !solo.qualifies ? "Opens 6 months after the hire date" : null), allowed: solo.allowed, used: solo.used, left: solo.left, taken: taken(solo.dates) });
  }
  if (more && (more.kinds.special_leave_women || more.specialDates.length)) {
    // No yearly days: each leave lasts up to 2 months from its first day (PAY-27).
    rows.push({ id: "special-women", kind: LEAVE_KINDS.special_leave_women.label, note: "Up to 2 months from the first day", allowed: null, used: more.specialDates.length, left: null, taken: taken(more.specialDates) });
  }
  if (more && (more.kinds.maternity_leave_allocation || more.allocationDates.length)) {
    // Anyone the mother names can take it, once a delivery is recorded (PAY-27).
    rows.push({ id: "allocation", kind: LEAVE_KINDS.maternity_leave_allocation.label, note: "7 days per delivery", allowed: null, used: more.allocationDates.length, left: null, taken: taken(more.allocationDates) });
  }
  if (more && (more.kinds.maternity_leave || more.maternityDates.length)) {
    // Set by a maternity leave period, not picked on the sheet (PAY-27).
    rows.push({ id: "maternity", kind: LEAVE_KINDS.maternity_leave.label, note: "Set by a period under Maternity leave", allowed: null, used: more.maternityDates.length, left: null, taken: null });
  }
  const c = more?.confidential;
  const confidential = c && (more.kinds.vawc_leave || c.dates.length) ? c : null;
  if (confidential) {
    // RA 9262 Sec. 44: the row says nothing about why.
    rows.push({ id: "confidential", kind: LEAVE_KINDS.vawc_leave.label, note: confidential.allowed > 10 ? "Includes extra days" : null, allowed: confidential.allowed, used: confidential.used, left: confidential.left, taken: taken(confidential.dates) });
  }
  const table = (
    <DataTable
      columns={COLUMNS}
      rows={rows}
      rowKey="id"
      searchKeys={["kind"]}
      searchLabel="Search leave"
      noun={["kind", "kinds"]}
      caption={`Leave ${year}`}
      view={`Leave ${year}`}
      details={["taken"]}
    />
  );
  return (
    <>
      {table}
      <div className={`${card} divide-y divide-rule px-5 empty:hidden`}>
        {confidential ? <ConfidentialExtensions employeeId={employeeId} year={year} extensions={confidential.extensions} canEdit={canEdit} /> : null}
        {maternity}
      </div>
    </>
  );
}

// What a previous employer paid and withheld this year (PAY-23), from their
// Certificate of Compensation (BIR 2316): the year-end tax adjustment counts it.
export async function PreviousEmployerPanel({ employeeId, hireDate, canEdit }: { employeeId: string; hireDate: string | null; canEdit: boolean }) {
  const year = Number(todayInManila().slice(0, 4));
  const figures = (await loadPreviousEmployerPay(year)).get(employeeId) ?? null;
  // PAY-23: only someone hired during the year has a previous employer's figures.
  const applies = Boolean(figures) || Boolean(hireDate?.startsWith(`${year}-`));
  return (
    <section aria-labelledby="previous-employer-title" className="py-5">
      <h2 id="previous-employer-title" className="text-base font-bold text-ink">
        Previous employer <span className="ml-1 text-xs font-normal text-slate tabular-nums">{year}</span>
      </h2>
      {!applies ? (
        <p className="mt-1 text-sm text-slate">Not applicable for this tax year.</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-slate">From their last employer&apos;s BIR 2316. The year-end tax adjustment counts it.</p>
          {figures ? (
            <dl className="mt-2">
              {[
                ["Taxable pay", figures.taxablePay],
                ["Tax withheld", figures.withheld],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline gap-3 border-b border-rule py-2 text-sm last:border-0">
                  <dt className="flex-1 text-slate">{label}</dt>
                  <dd className="font-medium text-ink tabular-nums">{formatPeso(value)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-slate">None entered.</p>
          )}
          {canEdit ? <PreviousEmployerForm employeeId={employeeId} year={year} current={figures && { taxablePay: figures.taxablePay, taxWithheld: figures.withheld }} /> : null}
        </>
      )}
    </section>
  );
}

// Every cash advance (bale) deducted, newest first (PAY-6).
export async function CashAdvancePanel({ employee }: { employee: { id: string } }) {
  const history = await loadCashAdvanceHistory(employee);
  const total = history.reduce((t, b) => t + b.days, 0);
  return (
    <section aria-labelledby="bale-title" className="py-5">
      <div className="flex items-baseline gap-3">
        <h2 id="bale-title" className="flex-1 text-base font-bold text-ink">Cash advances</h2>
        {history.length ? (
          <span className="text-base font-semibold text-ink tabular-nums">{formatPeso(sum(history.flatMap((b) => (b.amount ? [b.amount] : []))))}</span>
        ) : null}
      </div>
      <p className={`mt-0.5 text-slate ${history.length ? "text-xs" : "text-sm"}`}>
        {history.length ? `${total} ${total === 1 ? "day" : "days"} · ${history.length} ${history.length === 1 ? "cutoff" : "cutoffs"}` : "None yet."}
      </p>
      {history.length ? (
        <ul className="mt-2">
          {history.map((b) => (
            <li key={b.id} className="flex items-center gap-3 border-b border-rule py-2 text-sm last:border-0">
              <span className="flex-1">
                <Link href={`/attendance/cutoffs/${b.cutoff.id}/employees/${employee.id}`} className="font-medium text-link hover:underline">
                  {formatPeriod(b.cutoff.period_start, b.cutoff.period_end)}
                </Link>
                <span className="block text-xs text-slate">
                  {b.days} {b.days === 1 ? "day" : "days"}
                  {b.note ? ` · ${b.note}` : ""}
                </span>
              </span>
              <span className="text-ink tabular-nums">{b.amount ? formatPeso(b.amount) : "—"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
