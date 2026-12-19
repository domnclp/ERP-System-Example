"use client";

import { useActionState, useRef } from "react";
import { Add } from "@material-symbols-svg/react/w300";
import { Dialog } from "@/components/dialog";
import { btnPrimary, btnSecondary, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { createRole } from "./actions";

// The header's New role button opens a short form in a dialog; it closes once the role is created
// and the page picks the new role.
export function NewRole() {
  const ref = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await createRole(prev, formData);
    if (next.ok) {
      ref.current?.close();
      history.replaceState(null, "", `?role=${next.values?.id}`);
    }
    return next;
  }, {});

  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={btnPrimary}>
        <Add width={16} height={16} aria-hidden="true" />
        New role
      </button>
      <Dialog ref={ref} narrow title="New role" sub="Name it after the job. Then tick its permissions.">
        <form key={result.at ?? "initial"} action={action} className="mt-4">
          <label htmlFor="role-name" className="mb-1 block text-sm font-medium text-ink">Role name</label>
          <input id="role-name" name="name" required autoFocus placeholder="Payroll Clerk" defaultValue={result.error ? result.values?.name : undefined} aria-invalid={Boolean(result.error)} className={input} />
          {result.error ? <p role="alert" className="mt-2 text-sm text-danger">{result.error}</p> : null}
          <div className="mt-4 flex justify-end gap-1">
            <button type="button" onClick={() => ref.current?.close()} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Creating…" : "Create role"}</button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
