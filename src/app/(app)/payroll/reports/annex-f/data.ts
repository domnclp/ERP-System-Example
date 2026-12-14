import "server-only";
import { annexF } from "@/lib/substituted-filing";
import { loadPreviousEmployerPay } from "../../payslips";
import { loadCertificates } from "../report-data";

// A year's Annex F (PAY-21): the 2316 figures, each employee checked for substituted filing.
export async function loadAnnexF(year: number) {
  const [{ rows }, previous] = await Promise.all([loadCertificates(year), loadPreviousEmployerPay(year)]);
  return { employees: rows.length, ...annexF(rows.map((r) => ({ ...r, previousEmployer: previous.has(r.employee.id) }))) };
}
