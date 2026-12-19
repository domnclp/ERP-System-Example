import "server-only";
import type { AlphalistEmployee } from "@/lib/alphalist";
import { lastName } from "@/lib/names";
import { notQualifiedReason } from "@/lib/substituted-filing";
import { readData } from "@/lib/supabase/read-data";
import { createClient } from "@/lib/supabase/server";
import { loadPreviousEmployerPay, loadSavedPayslips } from "../../payslips";
import { loadCertificates } from "../report-data";

// The year's alphalist (BIR 1604-C, PAY-21): the 2316 figures, each employee's
// dates of employment, type and reason for leaving, and the company's TIN.
export async function loadAlphalist(year: number) {
  const supabase = await createClient();
  const [{ rows }, saved, employer, previous] = await Promise.all([
    loadCertificates(year),
    // Cached: loadCertificates reads the same year.
    loadSavedPayslips(`${year}-01-01`, `${year}-12-31`),
    supabase.from("employer").select("tin").maybeSingle().then(readData),
    loadPreviousEmployerPay(year),
  ]);
  const ids = rows.map((r) => r.employee.id);
  const details = ids.length ? readData(await supabase.from("employees").select("id, hire_date, employment_type, separation_reason").in("id", ids)) : [];

  const employees = rows.map((r) => {
    const d = details?.find((x) => x.id === r.employee.id);
    const separated = r.employee.separated_on && r.employee.separated_on <= `${year}-12-31` ? r.employee.separated_on : null;
    const yearEnd = saved.filter((s) => s.employee.id === r.employee.id && s.payslip.yearEnd).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
    const e: AlphalistEmployee = {
      ...r,
      lastName: lastName(r.employee),
      firstName: r.employee.first_name,
      middleName: r.employee.middle_name,
      tin: r.employee.tin,
      from: d?.hire_date && d.hire_date > `${year}-01-01` ? d.hire_date : `${year}-01-01`,
      to: separated ?? `${year}-12-31`,
      employmentType: d?.employment_type ?? "regular",
      separationReason: separated ? (d?.separation_reason ?? null) : null,
      yearEndAdjustment: yearEnd?.payslip.withholdingTax ?? null,
      // The same test as Annex F (PAY-21, RR 11-2018).
      substitutedFiling: notQualifiedReason({ ...r, previousEmployer: previous.has(r.employee.id) }) === null,
    };
    return { id: r.employee.id, no: r.employee.employee_no, status: r.employee.status, e };
  });
  return { employerTin: employer?.tin ?? null, employees };
}
