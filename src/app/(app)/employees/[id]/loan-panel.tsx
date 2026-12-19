import { formatMonthYear, todayInManila } from "@/lib/dates";
import { GOVERNMENT_LOAN_KINDS, monthsLeft, type GovernmentLoanKind } from "@/lib/government-loans";
import { formatPeso } from "@/lib/money";
import { loadGovernmentLoans } from "../data";
import { AddGovernmentLoanForm, GovernmentLoanArchiveButton } from "./loan-form";

type Loan = Awaited<ReturnType<typeof loadGovernmentLoans>>[number];

// An employee's government loans (PAY-4): active ones first, archived ones
// apart. Payroll View sees them; Payroll Edit adds, archives and restores.
export async function GovernmentLoansPanel({ employeeId, canEdit }: { employeeId: string; canEdit: boolean }) {
  const today = todayInManila();
  const loans = await loadGovernmentLoans(employeeId);
  const active = loans.filter((l) => !l.archived_at);
  const archived = loans.filter((l) => l.archived_at);

  const row = (l: Loan) => {
    const kind = GOVERNMENT_LOAN_KINDS[l.kind as GovernmentLoanKind]?.label ?? l.kind;
    const left = monthsLeft({ firstMonth: l.first_month, lastMonth: l.last_month }, today);
    return (
      <li key={l.id} className="flex items-center gap-3 border-b border-rule py-2 text-sm last:border-0">
        <span className={`flex-1 ${l.archived_at ? "text-slate" : "text-ink"}`}>
          <span className="block font-medium">{kind}</span>
          <span className="block text-xs text-slate tabular-nums">
            {formatMonthYear(l.first_month)} to {formatMonthYear(l.last_month)}
            {l.archived_at ? "" : ` · ${left ? `${left} ${left === 1 ? "month" : "months"} left` : "Ended"}`}
          </span>
          {l.application_no ? <span className="block text-xs text-slate">Application no. {l.application_no}</span> : null}
        </span>
        <span className={`tabular-nums ${l.archived_at ? "text-slate" : "text-ink"}`}>
          {formatPeso(l.monthly_amount)}
          <span className="block text-right text-xs text-slate">a month</span>
        </span>
        {canEdit ? <GovernmentLoanArchiveButton employeeId={employeeId} id={l.id} label={kind} archived={Boolean(l.archived_at)} /> : null}
      </li>
    );
  };

  const list = (
    <>
      {active.length ? <ul className="mt-1">{active.map(row)}</ul> : <p className="mt-0.5 text-sm text-slate">None yet.</p>}
      {archived.length ? (
        <>
          <h3 className="mt-4 text-xs font-medium text-slate">Archived</h3>
          <ul className="mt-1">{archived.map(row)}</ul>
        </>
      ) : null}
    </>
  );

  return (
    <section aria-labelledby="loans-title" className="py-5">
      {canEdit ? (
        <AddGovernmentLoanForm employeeId={employeeId}>{list}</AddGovernmentLoanForm>
      ) : (
        <>
          <h2 id="loans-title" className="text-base font-bold text-ink">Government loans</h2>
          {list}
        </>
      )}
    </section>
  );
}
