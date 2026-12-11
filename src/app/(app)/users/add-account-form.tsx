"use client";

import { useActionState } from "react";
import { btnPrimary, card, input as inputClass } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { createAccount } from "./actions";

// The server action is passed straight to the form so it still posts safely
// before the page's scripts have loaded. React resets the form after each
// submit, so on an error the server sends back what was typed and the fields
// are rebuilt from it (the `key` forces that).
export function AddAccountForm({
  roles,
  employees,
}: {
  roles: { id: string; name: string }[];
  employees: { id: string; label: string }[];
}) {
  const [result, action, pending] = useActionState<FormResult, FormData>(createAccount, {});
  const typed = result.values ?? {};

  return (
    <form
      key={result.at ?? "initial"}
      action={action}
      className={`group ${card} px-5 py-5`}
      aria-label="Add an account"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Google email" htmlFor="email">
          <input
            id="email"
            name="email"
            type="email"
            required
            placeholder="name@gmail.com"
            defaultValue={typed.email}
            className={inputClass}
          />
        </Field>
        <Field label="Name" htmlFor="displayName">
          <input
            id="displayName"
            name="displayName"
            required
            placeholder="Juan Dela Cruz"
            defaultValue={typed.displayName}
            className={inputClass}
          />
        </Field>
        <Field label="Role" htmlFor="roleId">
          <select id="roleId" name="roleId" required defaultValue={typed.roleId ?? ""} className={inputClass}>
            <option value="" disabled>
              Choose a role
            </option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Employee record" htmlFor="employeeId">
          {/* Dimmed while "Not on the employee list" is ticked; the server ignores it then. */}
          <select
            id="employeeId"
            name="employeeId"
            defaultValue={typed.employeeId ?? ""}
            className={`${inputClass} group-has-[input[name=notEmployee]:checked]:pointer-events-none group-has-[input[name=notEmployee]:checked]:bg-mist group-has-[input[name=notEmployee]:checked]:text-slate`}
          >
            <option value="">Choose their employee record</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
          <label className="mt-2 flex items-center gap-2 text-sm text-slate">
            <input
              type="checkbox"
              name="notEmployee"
              defaultChecked={typed.notEmployee === "on"}
              className="size-4 accent-navy-800"
            />
            Not on the employee list (for example, the Proprietress)
          </label>
        </Field>
      </div>

      {result.error ? (
        <p role="alert" className="mt-4 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">
          {result.error}
        </p>
      ) : null}
      {result.ok ? (
        <p role="status" className="mt-4 rounded-md bg-mist px-3 py-2.5 text-sm text-ink">
          {result.ok}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className={`mt-5 ${btnPrimary}`}
      >
        {pending ? "Adding…" : "Add account"}
      </button>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
    </div>
  );
}
