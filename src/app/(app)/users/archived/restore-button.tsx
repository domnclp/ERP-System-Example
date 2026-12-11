"use client";

import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { btnRow, btnRowDanger } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { deleteAccount, restoreAccount } from "../actions";

export function RestoreButton({ userId, name }: { userId: string; name: string }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function restore() {
    confirm({
      title: `Restore ${name}'s account?`,
      body: "They'll be able to sign in again.",
      confirmLabel: "Restore account",
      pendingLabel: "Restoring…",
      run: async () => setResult(await restoreAccount(userId)),
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={restore} className={btnRow}>Restore</button>
      {dialog}
      {result?.error ? (
        <p role="alert" className="max-w-64 text-right text-xs text-danger">
          {result.error}
        </p>
      ) : null}
    </div>
  );
}

// Any archived account (REC-1).
export function DeleteAccountButton({ userId, name }: { userId: string; name: string }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function remove() {
    confirm({
      title: `Delete ${name}'s account?`,
      body: "The account and its Google sign-in are removed for good, and the email can be invited again. Records it entered or approved keep its name. This can't be undone.",
      confirmLabel: "Delete account",
      risky: true,
      pendingLabel: "Deleting…",
      run: async () => setResult(await deleteAccount(userId)),
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={remove} className={btnRowDanger}>Delete</button>
      {dialog}
      {result?.error ? (
        <p role="alert" className="max-w-64 text-right text-xs text-danger">
          {result.error}
        </p>
      ) : null}
    </div>
  );
}
