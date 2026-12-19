"use client";

import { useState } from "react";
import { Print } from "@material-symbols-svg/react/w300";
import { useConfirm } from "@/components/confirm-dialog";
import { btnPrimary, btnSecondary } from "@/components/ui";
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

// Print time records (ATT-12): before the cutoff is approved, a dialog warns first.
export function PrintTimeRecordButton({ href, label, final }: { href: string; label: string; final: boolean }) {
  const [dialog, confirm] = useConfirm();
  const icon = <Print width={16} height={16} aria-hidden="true" />;
  if (final) return <a href={href} target="_blank" className={btnSecondary}>{icon}{label}</a>;
  return (
    <>
      <button
        type="button"
        className={btnSecondary}
        onClick={() => confirm({
          title: `${label}?`,
          body: "This cutoff isn't approved yet. Days may still change.",
          confirmLabel: "Print",
          pendingLabel: "Opening…",
          // Opened before any await, so the click still allows the new tab.
          run: async () => { window.open(href, "_blank"); },
        })}
      >
        {icon}{label}
      </button>
      {dialog}
    </>
  );
}
