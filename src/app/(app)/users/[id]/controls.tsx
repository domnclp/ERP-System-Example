"use client";

import { useActionState, useId, useState, useTransition } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { DatePicker } from "@/components/date-picker";
import { useRouter } from "next/navigation";
import { btnPrimary, btnRow, btnRowDanger, btnSecondary, input } from "@/components/ui";
import { Archive, Block, Edit } from "@material-symbols-svg/react/w300";
import { ACTIONS, MODULES } from "@/lib/access-labels";
import { formatStampDate } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import { addGrant, archiveAccount, changeRole, linkEmployee, removeGrant, resetTwoFactor } from "../actions";
import type { Grant } from "../data";

const label = "mb-1.5 block text-sm font-medium text-ink";

function Message({ result }: { result: FormResult | null }) {
  if (result?.error) return <p role="alert" className="mt-2 text-sm text-danger">{result.error}</p>;
  if (result?.ok) return <p role="status" className="mt-2 text-sm text-ink">{result.ok}</p>;
  return null;
}

// Access is read-only until "Edit access" is clicked.
export function AccessEditor({
  userId,
  roleId,
  roles,
  grants,
  superAdmin = false,
  today,
}: {
  userId: string;
  roleId: string;
  roles: { id: string; name: string; is_super_admin: boolean }[];
  grants: Grant[];
  superAdmin?: boolean;
  /** Manila's today, from the server: where the Until calendar opens. */
  today: string;
}) {
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} className={`mt-5 ${btnSecondary}`}>
        <Edit width={16} height={16} aria-hidden="true" />
        Edit access
      </button>
    );
  }

  return (
    <div className="mt-5 rounded-md bg-mist p-4">
      <RoleForm userId={userId} roleId={roleId} roles={roles} superAdmin={superAdmin} />
      {superAdmin ? null : <GrantsEditor userId={userId} grants={grants} today={today} />}
      <button type="button" onClick={() => setEditing(false)} className={`mt-5 ${btnSecondary}`}>
        Done
      </button>
    </div>
  );
}

function RoleForm({
  userId,
  roleId,
  roles,
  superAdmin,
}: {
  userId: string;
  roleId: string;
  roles: { id: string; name: string }[];
  superAdmin: boolean;
}) {
  const [result, action, pending] = useActionState<FormResult, FormData>(changeRole.bind(null, userId), {});
  const id = useId();
  return (
    <form key={result.at ?? "initial"} action={action}>
      <h3 className="text-sm font-bold text-ink">Role</h3>
      <p className="mt-0.5 text-sm text-ink">
        {superAdmin
          ? "Moving this person off Super Admin removes their full access. At least one Super Admin must remain."
          : "The role sets most of their access. Change what a role allows on the Roles page."}
      </p>
      <label htmlFor={id} className="sr-only">Role</label>
      <div className="mt-3 flex max-w-md gap-2">
        <select id={id} name="roleId" defaultValue={roleId} className={input}>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        <button type="submit" disabled={pending} className={`${btnPrimary} h-12`}>
          {pending ? "Saving…" : "Save role"}
        </button>
      </div>
      <Message result={result} />
    </form>
  );
}

function GrantsEditor({ userId, grants, today }: { userId: string; grants: Grant[]; today: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(addGrant.bind(null, userId), {});
  const [, startTransition] = useTransition();
  const [removeResult, setRemoveResult] = useState<FormResult | null>(null);
  const id = useId();
  const typed = result.values ?? {};

  function remove(g: Grant) {
    startTransition(async () => setRemoveResult(await removeGrant(userId, g.id)));
  }

  return (
    <div className="mt-6 border-t border-hairline pt-5">
      <h3 className="text-sm font-bold text-ink">Extra permissions</h3>
      <p className="mt-0.5 text-sm text-ink">For this person only, on top of their role. Can end on a date.</p>
      {grants.length ? (
        <ul className="mt-2">
          {grants.map((g) => (
            <li key={g.id} className="flex items-center gap-3 border-b border-hairline py-2 last:border-0">
              <span className="flex-1 text-sm text-ink">
                {MODULES.find((m) => m.key === g.module)?.label}: {ACTIONS.find((a) => a.key === g.action)?.label}
                <span className="text-slate">{g.expiresAt ? ` · until ${formatStampDate(g.expiresAt)}` : " · no end date"}</span>
              </span>
              <button type="button" onClick={() => remove(g)} className={btnRow}>Remove</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink">None.</p>
      )}
      <Message result={removeResult} />

      <form key={result.at ?? "initial"} action={action} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor={`${id}-module`} className={label}>Module</label>
          <select id={`${id}-module`} name="module" required defaultValue={typed.module ?? ""} className={input}>
            <option value="" disabled>Choose</option>
            {MODULES.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-action`} className={label}>Permission</label>
          <select id={`${id}-action`} name="action" required defaultValue={typed.action ?? ""} className={input}>
            <option value="" disabled>Choose</option>
            {ACTIONS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-until`} className={label}>Until <span className="font-normal text-slate">(optional)</span></label>
          <DatePicker id={`${id}-until`} name="until" today={today} defaultValue={typed.until} />
        </div>
        <button type="submit" disabled={pending} className={`${btnSecondary} h-12`}>
          {pending ? "Adding…" : "Add"}
        </button>
      </form>
      <Message result={result} />
    </div>
  );
}

// Under the Sign-in setup list, beside what it clears (ACC-9). It stays mounted after a reset, so its
// message survives the refresh that clears the second step; after an error the button stays to try again.
export function ResetSecondStep({ userId, name, hasSecondStep }: { userId: string; name: string; hasSecondStep: boolean }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function reset() {
    confirm({
      title: `Reset the second step for ${name}?`,
      body: "This clears their security keys, authenticator code and password, and signs them out everywhere. They'll sign in with Google and set up a new second step.",
      confirmLabel: "Reset second step",
      risky: true,
      pendingLabel: "Resetting…",
      run: async () => setResult(await resetTwoFactor(userId)),
    });
  }

  return (
    <div className="mt-1 flex flex-col gap-2 empty:hidden">
      {hasSecondStep || result?.error ? (
        <button type="button" onClick={reset} className={`${btnRow} self-start`}>Reset second step</button>
      ) : null}
      {dialog}
      <Message result={result} />
    </div>
  );
}

export function AccountControls({ userId, name, archived }: { userId: string; name: string; archived: boolean }) {
  const router = useRouter();
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();

  function archive() {
    confirm({
      title: archived ? `Block sign-in for ${name}?` : `Archive ${name}'s account?`,
      body: "They won't be able to sign in. Their record is kept.",
      confirmLabel: archived ? "Block sign-in" : "Archive account",
      risky: true,
      pendingLabel: archived ? "Blocking sign-in…" : "Archiving…",
      run: async () => {
        const r = await archiveAccount(userId);
        if (r.error) setResult(r);
        else router.push("/users");
      },
    });
  }

  return (
    <div className="mt-5 flex flex-col gap-2 border-t border-rule pt-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={archive} className={btnRowDanger}>{archived ? <Block width={16} height={16} aria-hidden="true" /> : <Archive width={16} height={16} aria-hidden="true" />}{archived ? "Block sign-in" : "Archive account"}</button>
      </div>
      {dialog}
      <Message result={result} />
    </div>
  );
}

// Read-only until "Change employee record" is clicked, like Edit access.
export function EmployeeLinkForm({
  userId,
  employeeId,
  employees,
}: {
  userId: string;
  employeeId: string | null;
  /** Records with no account, plus this account's own. */
  employees: { id: string; label: string }[];
}) {
  const [editing, setEditing] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(linkEmployee.bind(null, userId), {});
  const id = useId();

  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} className={`mt-3 ${btnRow}`}>
        Change employee record
      </button>
    );
  }

  return (
    <form action={action} className="mt-3">
      <label htmlFor={id} className={label}>Employee record</label>
      <div className="flex gap-2">
        <select id={id} name="employeeId" defaultValue={employeeId ?? ""} className={input}>
          <option value="">Not on the employee list</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>{e.label}</option>
          ))}
        </select>
        <button type="submit" disabled={pending} className={`${btnPrimary} h-12`}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      <Message result={result} />
      <button type="button" onClick={() => setEditing(false)} className={`mt-3 ${btnSecondary}`}>Done</button>
    </form>
  );
}
