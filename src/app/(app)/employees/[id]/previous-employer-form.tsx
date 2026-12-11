"use client";

import { useActionState, useId, useState } from "react";
import { btnPrimary, btnSecondary, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { setPreviousEmployerPay } from "../../payroll/yearly-actions";

// Enters or changes a previous employer's taxable pay and tax withheld for a year (PAY-23).
export function PreviousEmployerForm({ employeeId, year, current }: { employeeId: string; year: number; current: { taxablePay: string; taxWithheld: string } | null }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(setPreviousEmployerPay.bind(null, { employeeId, year }), {});
  const id = useId();

  if (!open) {
    return (
      <div className="mt-4">
        <button type="button" onClick={() => setOpen(true)} className={btnSecondary}>{current ? "Change figures" : "Enter figures"}</button>
        {result.ok ? <p role="status" className="mt-2 text-sm text-ink">{result.ok}</p> : null}
      </div>
    );
  }
  return (
    <form key={result.at ?? "initial"} action={action} className="mt-4 flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-taxable`} className="mb-1.5 block text-sm font-medium text-ink">Taxable pay (₱)</label>
          <input id={`${id}-taxable`} name="taxablePay" required inputMode="decimal" defaultValue={result.values?.taxablePay ?? current?.taxablePay} className={input} />
        </div>
        <div>
          <label htmlFor={`${id}-withheld`} className="mb-1.5 block text-sm font-medium text-ink">Tax withheld (₱)</label>
          <input id={`${id}-withheld`} name="taxWithheld" required inputMode="decimal" defaultValue={result.values?.taxWithheld ?? current?.taxWithheld} className={input} />
        </div>
      </div>
      {result.error ? <p role="alert" className="text-sm text-danger">{result.error}</p> : null}
      {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Close</button>
      </div>
    </form>
  );
}
