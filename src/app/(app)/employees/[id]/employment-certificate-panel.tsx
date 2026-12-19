import { formatStampDate } from "@/lib/dates";
import { certificateNumber } from "@/lib/labels";
import { loadCertificatePrints } from "../data";
import { PrintCertificateForm, ReleaseCertificateButton } from "./controls";

// REC-8: print a certificate of employment, and the record of each print, newest first.
// Shown to Employees View, archived employees included; the pay tick needs Payroll View.
export async function EmploymentCertificatePanel({ employeeId, canShowPay }: { employeeId: string; canShowPay: boolean }) {
  const prints = await loadCertificatePrints(employeeId);
  return (
    <section aria-labelledby="employment-certificate-title" className="py-5">
      <h2 id="employment-certificate-title" className="text-base font-bold text-ink">Certificate of employment</h2>
      <p className="mt-1 text-sm text-slate">Each print gets its own number and is saved here.</p>
      <PrintCertificateForm employeeId={employeeId} canShowPay={canShowPay} />
      {prints.length ? (
        <ul className="mt-4 border-t border-rule">
          {prints.map((p) => {
            const number = certificateNumber(p);
            return (
              // The button drops under the text when the column is too narrow for both.
              <li key={p.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule py-2 text-sm last:border-0">
                <span className="min-w-0 flex-[1_1_14rem]">
                  <span className="block font-medium text-ink tabular-nums">
                    No. {number} <span className="font-normal text-slate">· {p.with_pay ? "With pay" : "Without pay"}</span>
                  </span>
                  <span className="block text-xs text-slate">
                    Printed by {p.printedByName} on {formatStampDate(p.printed_at)}
                    {p.released_at ? ` · Released by ${p.releasedByName} on ${formatStampDate(p.released_at)}` : " · Not released"}
                  </span>
                </span>
                {p.released_at ? null : <ReleaseCertificateButton id={p.id} number={number} />}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-slate">No prints yet.</p>
      )}
    </section>
  );
}
