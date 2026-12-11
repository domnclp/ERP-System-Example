import { addDays } from "@/lib/cutoffs";
import { formatDate, formatPeriod, todayInManila } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { loadMaternityPay, loadOpenCutoffs, loadPersonalDetails } from "../data";
import { AddDeliveryForm, AddMaternityLeaveForm, AddMaternityPayForm, DeliveryArchiveButton, MaternityArchiveButton } from "./personal-forms";

// Deliveries (REC-7) decide paternity leave and the maternity leave allocation.
// Payroll Approve only; RLS enforces it. The card matches Cash advances.
export async function DeliveriesPanel({ employeeId, canEdit }: { employeeId: string; canEdit: boolean }) {
  const { deliveries } = await loadPersonalDetails(employeeId);
  const live = deliveries.filter((x) => !x.archived_at).length;

  const list = (
    <>
      <p className={`mt-0.5 text-sm ${live ? "text-ink" : "text-slate"}`}>{live ? `${live} ${live === 1 ? "delivery" : "deliveries"} recorded.` : "None yet."}</p>
      {deliveries.length ? (
        <ul className="mt-2">
          {deliveries.map((x) => (
            <li key={x.id} className="flex items-center gap-3 border-b border-rule py-2 text-sm last:border-0">
              <span className={`flex-1 ${x.archived_at ? "text-slate" : "text-ink"}`}>
                <span className="block font-medium">
                  {formatDate(x.delivered_on)}
                  {x.archived_at ? " · Archived" : ""}
                </span>
                {x.note ? <span className="block text-xs text-slate">{x.note}</span> : null}
              </span>
              {canEdit ? <DeliveryArchiveButton employeeId={employeeId} id={x.id} label={formatDate(x.delivered_on)} archived={Boolean(x.archived_at)} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );

  return (
    <section aria-labelledby="deliveries-title" className="py-5">
      {canEdit ? (
        <AddDeliveryForm employeeId={employeeId} today={todayInManila()}>{list}</AddDeliveryForm>
      ) : (
        <>
          <h2 id="deliveries-title" className="text-base font-bold text-ink">Deliveries</h2>
          {list}
        </>
      )}
    </section>
  );
}

// Her maternity leave periods and pay (PAY-27), for a woman or when a period
// was recorded. Payroll Approve only.
export async function MaternityPanel({ employeeId, canEdit }: { employeeId: string; canEdit: boolean }) {
  const today = todayInManila();
  const { details: d, maternity } = await loadPersonalDetails(employeeId);
  if (d?.sex !== "female" && !maternity.length) return null;
  const unpaid = canEdit ? maternity.filter((m) => !m.archived_at && !m.paid_cutoff) : [];
  const [openCutoffs, fullPays] = await Promise.all([
    unpaid.length ? loadOpenCutoffs() : [],
    Promise.all(unpaid.map((m) => loadMaternityPay(employeeId, m))),
  ]);
  const fullPayOf = new Map(unpaid.map((m, i) => [m.id, fullPays[i]?.fullPay ?? null]));
  const cutoffChoices = openCutoffs.map((c) => ({ id: c.id, label: formatPeriod(c.period_start, c.period_end) }));

  const list = maternity.length ? (
        <ul className="mt-1">
          {maternity.map((m) => {
            const period = formatPeriod(m.starts_on, addDays(m.starts_on, m.days - 1));
            const fullPay = fullPayOf.get(m.id);
            return (
              <li key={m.id} className="border-b border-rule py-2.5 last:border-0">
                <div className="flex items-center gap-3">
                  <span className={`flex-1 text-sm ${m.archived_at ? "text-slate" : "text-ink"}`}>
                    <span className="block">
                      {period} · {m.days} days{m.archived_at ? " · Archived" : ""}
                    </span>
                    <span className="block text-xs text-slate">
                      Filed with SSS {formatDate(m.filed_on)}
                      {m.archived_at
                        ? ""
                        : m.paid_cutoff && m.sss_benefit !== null
                          ? ` · SSS benefit ${formatPeso(m.sss_benefit)} · Pay added to the ${formatPeriod(m.paid_cutoff.period_start, m.paid_cutoff.period_end)} cutoff`
                          : ` · Advance due by ${formatDate(addDays(m.filed_on, 30))}`}
                    </span>
                  </span>
                  {canEdit && !m.archived_at && !m.paid_cutoff ? <MaternityArchiveButton employeeId={employeeId} id={m.id} label={period} /> : null}
                </div>
                {fullPay === null ? (
                  <p className="mt-1 text-xs text-danger">She has no daily rate on some days of the period. Add her rate to work out her pay.</p>
                ) : fullPay ? (
                  <AddMaternityPayForm employeeId={employeeId} periodId={m.id} period={period} fullPay={fullPay.toFixed(2)} openCutoffs={cutoffChoices} />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-slate">None recorded.</p>
      );

  // It sits in the card under the Leave table, after Confidential leave.
  return (
    <section aria-labelledby="maternity-title" className="py-5">
      {canEdit ? (
        <AddMaternityLeaveForm employeeId={employeeId} today={today}>{list}</AddMaternityLeaveForm>
      ) : (
        <>
          <h2 id="maternity-title" className="text-base font-bold text-ink">Maternity leave</h2>
          {list}
        </>
      )}
    </section>
  );
}
