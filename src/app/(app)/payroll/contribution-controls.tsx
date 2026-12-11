"use client";

import { useActionState, useState } from "react";
import { DatePicker } from "@/components/date-picker";
import { btnOutline, btnSecondary, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { addMinimumWage } from "./deduction-actions";

const label = "mb-1.5 block text-sm font-medium text-ink";

// A new minimum wage version (contribution-split ticket 04): the amount and the
// day the wage order starts.
export function MinimumWageForm({ today }: { today: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(addMinimumWage, {});
  const v = result.values ?? {};
  return <MinimumWageFields key={result.at ?? "initial"} {...{ today, result, action, pending, v }} />;
}

// Add and Cancel show only once a daily rate is typed.
function MinimumWageFields({
  today,
  result,
  action,
  pending,
  v,
}: {
  today: string;
  result: FormResult;
  action: (f: FormData) => void;
  pending: boolean;
  v: Record<string, string>;
}) {
  const [rate, setRate] = useState(v.dailyRate ?? "");
  return (
    <form action={action} className="mt-4">
      <div className="grid max-w-md grid-cols-2 gap-3">
        <div>
          <label htmlFor="minimum-rate" className={label}>Daily rate (₱)</label>
          <input id="minimum-rate" name="dailyRate" required inputMode="decimal" placeholder="695.00" value={rate} onChange={(e) => setRate(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="minimum-from" className={label}>Starting on</label>
          <DatePicker id="minimum-from" name="effectiveDate" today={today} defaultValue={v.effectiveDate ?? today} />
        </div>
      </div>
      {result.error ? <p role="alert" className="mt-3 text-sm text-danger">{result.error}</p> : null}
      {result.ok ? <p role="status" className="mt-3 text-sm text-ink">{result.ok}</p> : null}
      {rate.trim() ? (
        <div className="mt-3 flex gap-2">
          <button type="submit" disabled={pending} className={btnOutline}>{pending ? "Adding…" : "Add minimum wage"}</button>
          <button type="button" onClick={() => setRate("")} className={btnSecondary}>Cancel</button>
        </div>
      ) : null}
    </form>
  );
}
