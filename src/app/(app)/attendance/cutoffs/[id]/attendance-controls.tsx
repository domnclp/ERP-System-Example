"use client";

import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { btnPrimary } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { fillPresentDays } from "../../actions";

export function FillPresentButton({ cutoffId }: { cutoffId: string }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function fill() {
    confirm({
      title: "Fill in present days?",
      body: "Every active employee is marked present at regular hours on each working day without an entry. Days already entered don't change.",
      confirmLabel: "Fill in present days",
      pendingLabel: "Filling…",
      run: async () => setResult(await fillPresentDays(cutoffId)),
    });
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <button type="button" onClick={fill} className={btnPrimary}>Fill in present days</button>
      {dialog}
      {result?.error ? <span role="alert" className="max-w-80 text-right text-xs text-danger">{result.error}</span> : null}
      {result?.ok ? <span role="status" className="max-w-80 text-right text-xs text-slate">{result.ok}</span> : null}
    </span>
  );
}
