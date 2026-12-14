import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MetaLine } from "@/components/meta-line";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { EMPLOYEE_STATUS_TONE, Status } from "@/components/status";
import { WarningTriangle } from "iconoir-react";
import { getCurrentAdmin } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { EMPLOYEE_STATUS_LABEL } from "@/lib/labels";
import { formatPeso } from "@/lib/money";
import { rateOn } from "@/lib/rates";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDayRange, formatFullDayMonth, todayInManila } from "@/lib/dates";
import { civilStatusChoice, soloParentWarning } from "@/lib/personal-details";
import { finalCutoff, finalPayDue } from "@/lib/final-cutoff";
import { loadFinalPayRecords } from "../../payroll/payslips";
import { updateEmployee } from "../actions";
import { loadDepartments, loadDesignations, loadRates, type DatedRate } from "../data";
import { EmployeeForm } from "../employee-form";
import { ArchiveEmployee, AddRateForm, ArchiveRateButton } from "./controls";
import { CashAdvancePanel, LeaveTable, PreviousEmployerPanel } from "./yearly-panels";
import { DeliveriesPanel, MaternityPanel } from "./personal-panel";
import { GovernmentLoansPanel } from "./loan-panel";

export const metadata: Metadata = {
  title: "Employee · Example ERP",
};

const NOTES: Record<string, string> = {
  added: "Employee added.",
  "rate-not-saved": "Employee added, but the daily rate wasn't saved. You may not have Payroll Edit; add it below or ask the Super Admin.",
};

export default function EmployeePage({ params, searchParams }: PageProps<"/employees/[id]">) {
  return (
    <>
      <BackLink href="/employees">Employees</BackLink>
      <Suspense
        fallback={
          <>
            <PageHeader title="Employee" sub="Loading…" />
            <div className={`${card} h-96`} />
          </>
        }
      >
        <Employee params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// Where a leaver's final pay stands (PAY-26, decision 23), and once it's
// approved, the year of their 2316. Never blocks anything.
function finalPayStanding(e: { id: string; status: string; separated_on: string }, { cutoffs, paid }: Awaited<ReturnType<typeof loadFinalPayRecords>>) {
  const saved = (paid.get(e.id) ?? []).find((f) => f.separatedOn === e.separated_on);
  if (saved?.period) return { text: `Final pay: paid on the ${formatDayRange(saved.period.start, saved.period.end)} cutoff.`, certificateYear: saved.period.payMonth.slice(0, 4) };
  const c = finalCutoff(e, cutoffs, []);
  return { text: c ? `Final pay: on the ${formatDayRange(c.period_start, c.period_end)} cutoff.` : `Final pay: no cutoff yet. Due by ${formatFullDayMonth(finalPayDue(e.separated_on))}.`, certificateYear: null };
}

async function Employee({ params, searchParams }: Pick<PageProps<"/employees/[id]">, "params" | "searchParams">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isId(id)) notFound();

  const me = await getCurrentAdmin();
  if (!me.can("employees", "view")) {
    return <EmptyState title="You don't have access to Employees">Ask the Super Admin if you need it.</EmptyState>;
  }

  const supabase = await createClient();
  const [{ data: e }, { data: personal }, departments, designations, rates] = await Promise.all([
    supabase
      .from("employees")
      .select(
        "id, employee_no, first_name, middle_name, last_name, department_id, job_designation_id, ...job_designations(job_designation:name), birth_date, home_address, contact_number, hire_date, status, separation_reason, separated_on, employment_type, sss_no, philhealth_no, pagibig_no, tin, archived_at, departments(name)",
      )
      .eq("id", id)
      .maybeSingle(),
    // Sex, civil status and solo parent (REC-7): Employees View reads them.
    supabase
      .from("employee_personal_details")
      .select("sex, civil_status, solo_parent, solo_parent_id_no, solo_parent_id_expires")
      .eq("employee_id", id)
      .maybeSingle(),
    loadDepartments(),
    loadDesignations(),
    loadRates(),
  ]);
  if (!e) notFound();

  const name = [e.first_name, e.middle_name, e.last_name].filter(Boolean).join(" ");
  const note = typeof query.note === "string" ? NOTES[query.note] : undefined;
  const canEdit = me.can("employees", "edit") && !e.archived_at;
  const seePay = me.can("payroll", "view");
  const soloWarning = soloParentWarning({ soloParent: personal?.solo_parent ?? false, idNo: personal?.solo_parent_id_no ?? null, idExpires: personal?.solo_parent_id_expires ?? null }, todayInManila());
  const finalPay = seePay && e.status === "separated" && e.separated_on && !e.archived_at ? finalPayStanding({ ...e, separated_on: e.separated_on }, await loadFinalPayRecords()) : null;

  // The archived employee's old department may no longer be in the list.
  const departmentOptions =
    e.department_id && !departments.some((d) => d.id === e.department_id)
      ? [...departments, { id: e.department_id, name: e.departments?.name ?? "Archived department" }]
      : departments;
  // An employee holding an archived designation keeps it until it's changed (REC-5).
  const designationOptions = designations.some((d) => d.id === e.job_designation_id)
    ? designations
    : [...designations, { id: e.job_designation_id, name: e.job_designation, department_id: e.department_id }];

  return (
    <>
      <PageHeader
        title={name}
        sub={
          <MetaLine
            items={[
              <span key="no" className="tabular-nums">{e.employee_no}</span>,
              e.job_designation,
              e.departments?.name,
              <Status key="status" tone={e.archived_at ? "grey" : EMPLOYEE_STATUS_TONE[e.status]} className="text-sm!">
                {e.archived_at ? "Archived" : EMPLOYEE_STATUS_LABEL[e.status]}
              </Status>,
            ]}
          />
        }
      />
      {finalPay ? (
        <p className="mb-5 text-sm text-ink">
          {finalPay.text}
        </p>
      ) : null}
      {soloWarning ? (
        <p role="status" className="mb-5 flex items-start gap-2 rounded-md bg-notice-bg px-3 py-2.5 text-sm text-notice-ink">
          <WarningTriangle width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {soloWarning}
        </p>
      ) : null}
      {note ? (
        <p role="status" className="mb-5 rounded-md border border-hairline bg-surface px-3 py-2.5 text-sm text-ink">{note}</p>
      ) : null}

      {/* 70:30 from 1280px; -mt-2 sits the cards closer to the header. */}
      <div className="-mt-2 grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-5">
          <EmployeeForm
            today={todayInManila()}
            action={updateEmployee.bind(null, e.id)}
            departments={departmentOptions}
            designations={designationOptions}
            submitLabel="Save changes"
            readOnly={!canEdit}
            bySection
            // Adding a designation needs Employees Create (RLS, REC-5).
            canAddDesignation={canEdit && me.can("employees", "create")}
            initial={{
              employeeNo: e.employee_no,
              firstName: e.first_name,
              middleName: e.middle_name ?? "",
              lastName: e.last_name,
              departmentId: e.department_id ?? "",
              jobDesignationId: e.job_designation_id,
              birthDate: e.birth_date ?? "",
              sex: personal?.sex ?? "",
              civilStatus: civilStatusChoice(personal),
              soloParentIdNo: personal?.solo_parent_id_no ?? "",
              soloParentIdExpires: personal?.solo_parent_id_expires ?? "",
              homeAddress: e.home_address ?? "",
              contactNumber: e.contact_number ?? "",
              hireDate: e.hire_date ?? "",
              status: e.status,
              separationReason: e.separation_reason ?? "",
              separatedOn: e.separated_on ?? "",
              employmentType: e.employment_type,
              sssNo: e.sss_no ?? "",
              philhealthNo: e.philhealth_no ?? "",
              pagibigNo: e.pagibig_no ?? "",
              tin: e.tin ?? "",
            }}
          />
          {/* PAY-27: maternity leave is for Payroll Approve; it shares the card under the Leave table. */}
          {seePay ? (
            <LeaveTable
              employeeId={e.id}
              statutory={me.can("payroll", "approve")}
              canEdit={!e.archived_at}
              maternity={me.can("payroll", "approve") ? <MaternityPanel employeeId={e.id} canEdit={!e.archived_at} /> : null}
            />
          ) : me.can("payroll", "approve") ? (
            <div className={`${card} px-5 empty:hidden`}><MaternityPanel employeeId={e.id} canEdit={!e.archived_at} /></div>
          ) : null}
          {me.can("employees", "delete") ? (
            <ArchiveEmployee id={e.id} name={name} archived={Boolean(e.archived_at)} />
          ) : null}
        </div>

        {seePay ? (
          // One Compensation card: the rate, then each pay record under a rule.
          <div className={`${card} divide-y divide-rule px-5`}>
            <RatePanel
              employeeId={e.id}
              rates={rates.get(e.id) ?? []}
              canEdit={me.can("payroll", "edit") && !e.archived_at}
            />
            {me.can("payroll", "export") ? <CertificatePanel employeeId={e.id} year={finalPay?.certificateYear ?? certificateYear(todayInManila())} /> : null}
            <PreviousEmployerPanel employeeId={e.id} hireDate={e.hire_date} canEdit={me.can("payroll", "edit") && !e.archived_at} />
            <CashAdvancePanel employee={{ id: e.id }} />
            <GovernmentLoansPanel employeeId={e.id} canEdit={me.can("payroll", "edit") && !e.archived_at} />
            {/* REC-7: deliveries are for Payroll Approve. */}
            {me.can("payroll", "approve") ? <DeliveriesPanel employeeId={e.id} canEdit={!e.archived_at} /> : null}
          </div>
        ) : null}
      </div>
    </>
  );
}

// The 2316 being handed out: last year's until the end of February (due to
// employees by January 31, to BIR by February 28), then this year's so far.
// A leaver's is their final pay's year, dated on its pay day (PAY-26, RR 11-2018 Sec. 2.83.1).
const certificateYear = (today: string) => String(Number(today.slice(0, 4)) - (today.slice(5, 7) < "03" ? 1 : 0));

// Their own Certificate of Compensation (BIR 2316) on BIR's form, to reprint (PAY-21).
function CertificatePanel({ employeeId, year }: { employeeId: string; year: string }) {
  return (
    <section aria-labelledby="certificate-title" className="py-5">
      <h2 id="certificate-title" className="text-base font-bold text-ink">
        Certificate of Compensation (BIR 2316) <span className="ml-1 text-xs font-normal text-slate tabular-nums">{year}</span>
      </h2>
      <p className="mt-1 text-sm text-slate">
        On BIR&apos;s form, from their approved payslips.{" "}
        <a href={`/payroll/reports/certificates/form?year=${year}&employee=${employeeId}`} download className="font-medium text-link hover:underline">
          Download
        </a>
      </p>
    </section>
  );
}

function RatePanel({ employeeId, rates, canEdit }: { employeeId: string; rates: DatedRate[]; canEdit: boolean }) {
  const today = todayInManila();
  const current = rateOn(today, rates);
  const upcoming = rates.filter((r) => r.effectiveDate > today);
  // Rates come newest first, so the first one already in force is current.
  const currentId = rates.find((r) => r.effectiveDate <= today)?.id;

  const body = (
    <>
      <p className="mt-3 text-xs text-slate">Current daily rate</p>
      {current ? (
        <>
          <p className="mt-1 text-3xl font-semibold text-ink tabular-nums">{formatPeso(current.dailyRate)}</p>
          <p className="mt-0.5 text-xs text-slate">Effective {formatDate(current.effectiveDate)}</p>
        </>
      ) : (
        <p className="mt-1 text-sm text-ink">No rate applies today. Add one below.</p>
      )}
      {upcoming.length ? (
        <p className="mt-2 text-sm text-ink">
          Changes to {formatPeso(upcoming[upcoming.length - 1].dailyRate)} on{" "}
          {formatDate(upcoming[upcoming.length - 1].effectiveDate)}.
        </p>
      ) : null}

      <h3 className="mt-5 border-t border-rule pt-4 text-sm font-semibold text-ink">Rate history</h3>
      {rates.length ? (
        // Newest first: the date, the rate, then Archive (design/settings.md › Employees).
        <ul className="mt-1">
          {rates.map((r) => (
            <li key={r.id} className="flex min-h-11 items-center gap-3 border-b border-rule py-1.5 text-sm last:border-0">
              <span className="flex-1 text-ink tabular-nums">
                {formatDate(r.effectiveDate)}
                {r.id === currentId ? <span className="block text-xs text-slate">Current</span> : null}
              </span>
              <span className="font-medium text-ink tabular-nums">{formatPeso(r.dailyRate)}</span>
              {canEdit ? <ArchiveRateButton id={r.id} label={`${formatPeso(r.dailyRate)} from ${formatDate(r.effectiveDate)}`} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-ink">No rates yet.</p>
      )}
    </>
  );

  return (
    <section aria-labelledby="rate-title" className="py-5">
      {canEdit ? (
        <AddRateForm employeeId={employeeId} today={today}>{body}</AddRateForm>
      ) : (
        <>
          <h2 id="rate-title" className="text-base font-bold text-ink">Daily rate</h2>
          {body}
        </>
      )}
    </section>
  );
}
