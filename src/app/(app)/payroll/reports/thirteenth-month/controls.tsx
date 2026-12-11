"use client";

import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { btnPrimary } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { payThirteenthMonth } from "../../yearly-actions";

// Pay 13th month (PAY-8): the confirmation names the employees and the total.
export function PayThirteenthMonthButton({ year, count, total, totalLabel }: { year: number; count: number; total: string; totalLabel: string }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function pay() {
    confirm({
      title: `Pay the 13th month for ${year}?`,
      body: `This saves ${totalLabel} for ${count} ${count === 1 ? "employee" : "employees"} as the ${year} 13th-month payment. It can't be changed afterwards. Any shortfall is paid on January's first cutoff.`,
      confirmLabel: "Pay 13th month",
      pendingLabel: "Saving…",
      run: async () => setResult(await payThirteenthMonth(year, total)),
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={pay} disabled={!count} className={btnPrimary}>Pay 13th month</button>
      {dialog}
      {result?.error ? <p role="alert" className="max-w-72 text-right text-xs text-danger">{result.error}</p> : null}
    </div>
  );
}
