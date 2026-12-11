"use client";

import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { btnRow, btnRowDanger } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { deleteEmployee, setEmployeeArchived } from "../actions";

export function RestoreEmployeeButton({ id, name }: { id: string; name: string }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function restore() {
    confirm({
      title: `Restore ${name}?`,
      body: "They return to the employee list.",
      confirmLabel: "Restore employee",
      pendingLabel: "Restoring…",
      run: async () => setResult(await setEmployeeArchived(id, false)),
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={restore} className={btnRow}>Restore</button>
      {dialog}
      {result?.error ? <p role="alert" className="max-w-64 text-right text-xs text-danger">{result.error}</p> : null}
    </div>
  );
}

// REC-1. Shown on every archived row; the database refuses a used employee and the reason shows under the button.
// shortcut: no check up front for which employees are unused; add one if refusals get common.
export function DeleteEmployeeButton({ id, name }: { id: string; name: string }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function remove() {
    confirm({
      title: `Delete ${name}?`,
      body: "Only an employee never in a cutoff can be deleted. Their rates and personal details go too. This can't be undone.",
      confirmLabel: "Delete employee",
      risky: true,
      pendingLabel: "Deleting…",
      run: async () => setResult(await deleteEmployee(id)),
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={remove} aria-label={`Delete ${name}`} className={btnRowDanger}>Delete</button>
      {dialog}
      {result?.error ? <p role="alert" className="max-w-64 text-right text-xs text-danger">{result.error}</p> : null}
    </div>
  );
}
