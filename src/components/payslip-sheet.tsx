import type { PayslipSheet, SheetLine } from "@/lib/payslip-sheet";

// One payslip's body, drawn the same on the payslip page and in the payslip
// peek (DES-11). No hooks, so server and client components can both use it.
// The info goes two across only where its container has room.

export function PayslipNotices({ notices }: { notices: string[] }) {
  return notices.length ? (
    <ul role="status" className="mb-5 flex flex-col gap-1 rounded-md border border-notice-line bg-notice-bg px-4 py-3 text-sm text-notice-ink">
      {notices.map((w) => <li key={w}>{w}</li>)}
    </ul>
  ) : null;
}

/** `heading`: the level of Earnings, Deductions and Adjustments / others, one under the title around them. */
export function PayslipBody({ sheet, heading = "h2" }: { sheet: PayslipSheet; heading?: "h2" | "h3" }) {
  return (
    <div className="@container">
      {sheet.heading ? <p className="mb-3 text-sm font-semibold text-ink">{sheet.heading}</p> : null}
      <dl className="grid gap-x-8 gap-y-1 text-sm @lg:grid-cols-2">
        {sheet.info.map((i) => (
          <div key={i.label} className="flex justify-between gap-4 border-b border-rule py-2">
            <dt className="text-slate">{i.label}</dt>
            <dd className="text-right text-ink">
              {i.value}
              {i.note ? <span className="block text-xs text-slate">{i.note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>

      <Group title="Earnings" lines={sheet.earnings} heading={heading} />
      <Group title="Deductions" lines={sheet.deductions} heading={heading} />
      {sheet.notes.map((n) => (
        <p key={n} className="mt-2 text-sm text-slate">{n}</p>
      ))}
      {/* Always shown, before Net pay, so the payslip reads in the order its sum works (PAY-12). */}
      <Group title="Adjustments / others" lines={sheet.adjustments} heading={heading} />

      <div className="mt-6 flex items-baseline justify-between gap-4 border-t-2 border-navy-900 pt-4">
        <span className="font-display text-2xl leading-tight font-bold text-ink">Net pay</span>
        <span className={`text-3xl leading-9 font-semibold tabular-nums ${sheet.net.negative ? "text-danger" : "text-ink"}`}>{sheet.net.amount}</span>
      </div>
    </div>
  );
}

function Group({ title, lines, heading: H }: { title: string; lines: SheetLine[]; heading: "h2" | "h3" }) {
  return (
    <section className="mt-6">
      <H className="text-base font-bold text-ink">{title}</H>
      <dl className="mt-1">
        {/* Label, detail and amount on one line once the body is 512px wide (the
            payslip page). Narrower (the peek), the label and amount share the
            first line and the detail runs under them at full width, so no
            detail is squeezed into a ragged column between the two. */}
        {lines.map((l, i) => (
          <div
            key={i}
            className={`grid grid-cols-[1fr_auto] items-baseline gap-x-4 border-b border-rule py-2 text-sm @lg:flex @lg:flex-wrap ${l.strong ? "font-semibold" : ""}`}
          >
            <dt className="text-ink @lg:min-w-44">{l.label}</dt>
            {l.detail ? <dd className="col-span-2 row-start-2 text-slate @lg:flex-1">{l.detail}</dd> : null}
            <dd className="col-start-2 row-start-1 text-right text-ink tabular-nums @lg:ml-auto">{l.amount}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
