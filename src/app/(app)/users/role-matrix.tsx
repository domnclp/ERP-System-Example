"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Archive, Eye, EyeClosed, Lock, Plus, Search } from "iconoir-react";
import type { Action, Module } from "@/lib/auth";
import { offersAction } from "@/lib/access-labels";
import { useConfirm } from "@/components/confirm-dialog";
import { Status } from "@/components/status";
import { btnRow, btnRowDanger, btnSecondary, card } from "@/components/ui";
import { deleteRole, setRoleArchived, setRolePermission } from "./actions";

type Role = { id: string; name: string; permissions: string[]; admins: string[] };
type Lists = { modules: { key: Module; label: string }[]; actions: { key: Action; label: string }[] };

const count = "text-xs text-slate tabular-nums";
const toggle = `${btnSecondary} aria-pressed:bg-copy-2 aria-pressed:text-ink`;
const admins = (n: number) => `${n} ${n === 1 ? "admin" : "admins"}`;

// A role's name and admin count, with the names of the admins who hold it under them.
function RoleTitle({ name, holders }: { name: string; holders: string[] }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-base font-bold text-ink">{name}</h2>
        <span className={count}>{admins(holders.length)}</span>
      </div>
      {holders.length ? (
        <ol aria-label={`Admins with the ${name} role`} className="mt-1 list-decimal pl-5 text-sm text-slate marker:tabular-nums">
          {holders.map((h, i) => <li key={i}>{h}</li>)}
        </ol>
      ) : null}
    </div>
  );
}

// The Roles page below its header: a filter, the Active and Archived switch, and the role cards.
export function RoleList({
  superRole,
  roles,
  archived,
  editable,
  ...lists
}: Lists & {
  superRole: { name: string; admins: string[] } | null;
  roles: Role[];
  archived: { id: string; name: string; deletable: boolean }[];
  editable: boolean;
}) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"active" | "archived">("active");
  const match = (name: string) => name.toLowerCase().includes(q.trim().toLowerCase());
  const shownSuper = show === "active" && superRole && match(superRole.name) ? superRole : null;
  const shownRoles = show === "active" ? roles.filter((r) => match(r.name)) : [];
  const shownArchived = show === "archived" ? archived.filter((r) => match(r.name)) : [];
  const shown = (shownSuper ? 1 : 0) + shownRoles.length + shownArchived.length;

  return (
    <div className="flex flex-col gap-4">
      {/* The toolbar from Maintenance: the Active and Archived switch, the count, then the search. */}
      <div className="flex flex-wrap items-center gap-2 border-b border-hairline pb-3">
        <button type="button" className={toggle} aria-pressed={show === "active"} onClick={() => setShow("active")}>Active</button>
        <button type="button" className={toggle} aria-pressed={show === "archived"} onClick={() => setShow("archived")}>
          <Archive width={16} height={16} aria-hidden="true" /> Archived
        </button>
        <span className="ml-1 text-sm text-slate tabular-nums">{shown} {shown === 1 ? "role" : "roles"}</span>
        <label className="relative w-full md:ml-auto md:w-52">
          <Search width={16} height={16} aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 text-slate" />
          <input
            type="search"
            aria-label="Search roles"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
            placeholder="Search roles…"
            className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8 text-sm text-ink placeholder:text-placeholder focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link"
          />
        </label>
      </div>

      {shownSuper ? (
        <section aria-label={shownSuper.name} className={`${card} px-5 py-4`}>
          <div className="flex flex-wrap items-start gap-2">
            <RoleTitle name={shownSuper.name} holders={shownSuper.admins} />
            <Status tone="grey" icon={Lock} className="ml-auto leading-6">Locked</Status>
          </div>
          <p className="mt-2 text-sm text-ink">
            Has every permission in every module. Only this role can add accounts, change roles and reset
            authenticators. It can&apos;t be edited.
          </p>
        </section>
      ) : null}

      {shownRoles.map((r) => <RoleCard key={r.id} role={r} editable={editable} {...lists} />)}

      {shownArchived.map((r) => (
        <section key={r.id} aria-label={r.name} className={`${card} flex flex-wrap items-center gap-2 px-5 py-3`}>
          <h2 className="mr-auto text-base font-bold text-ink">{r.name}</h2>
          {editable ? (
            <>
              {r.deletable ? <DeleteRoleButton roleId={r.id} name={r.name} /> : null}
              <RestoreRoleButton roleId={r.id} name={r.name} />
            </>
          ) : null}
        </section>
      ))}

      {!shownSuper && !shownRoles.length && !shownArchived.length ? (
        <p className={`${card} px-5 py-8 text-center text-sm text-slate`}>
          {q.trim() ? "No roles match that name." : show === "archived" ? "No archived roles." : "No roles yet."}
        </p>
      ) : null}
    </div>
  );
}

// One role, kept quiet: its permissions show only after View permissions, and the
// tick boxes only after Edit permissions (Assign permissions while it has none).
function RoleCard({ role, modules, actions, editable }: Lists & { role: Role; editable: boolean }) {
  const [open, setOpen] = useState<"view" | "edit" | null>(null);
  const editing = open === "edit";
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();
  const [granted, toggle] = useOptimistic(
    new Set(role.permissions),
    (current, change: { key: string; enabled: boolean }) => {
      const next = new Set(current);
      if (change.enabled) next.add(change.key);
      else next.delete(change.key);
      return next;
    },
  );

  function onChange(module: Module, action: Action, enabled: boolean) {
    setError(null);
    startTransition(async () => {
      toggle({ key: `${module}.${action}`, enabled });
      const result = await setRolePermission(role.id, module, action, enabled);
      if (result.error) setError(result.error);
    });
  }

  // Archiving a role someone holds takes all their access away: say who.
  function archive() {
    const n = role.admins.length;
    confirm({
      title: `Archive the ${role.name} role?`,
      body: n ? (
        <p className="rounded-md bg-notice-bg px-3 py-2.5 text-notice-ink ring-1 ring-notice-line ring-inset">
          {n === 1 ? "1 admin holds" : `${n} admins hold`} this role: {role.admins.join(", ")}. {n === 1 ? "They keep their account" : "They keep their accounts"} but
          lose every permission until you give them another role on their admin page.
        </p>
      ) : (
        "No admin holds it. It moves to Archived roles, where you can restore it."
      ),
      confirmLabel: "Archive role",
      risky: true,
      pendingLabel: "Archiving…",
      run: async () => {
        const r = await setRoleArchived(role.id, true);
        if (r.error) setError(r.error);
      },
    });
  }

  const summary = modules
    .map((m) => ({ module: m, allowed: actions.filter((a) => granted.has(`${m.key}.${a.key}`)) }))
    .filter((row) => row.allowed.length);

  return (
    <section aria-label={role.name} className={`${card} relative overflow-x-auto`}>
      <div className="flex flex-wrap items-start gap-2 px-5 py-3">
        <RoleTitle name={role.name} holders={role.admins} />
        <div className="ml-auto flex items-start gap-1">
          {editable && open ? <button type="button" onClick={archive} className={btnSecondary}>Archive</button> : null}
          {editing ? (
            <button type="button" onClick={() => setOpen(null)} className={btnRow}>Done</button>
          ) : summary.length ? (
            <>
              <button type="button" onClick={() => setOpen(open === "view" ? null : "view")} aria-expanded={open === "view"} aria-label={`${open === "view" ? "Hide" : "View"} ${role.name} permissions`} className={btnSecondary}>
                {open === "view" ? <EyeClosed width={16} height={16} aria-hidden="true" /> : <Eye width={16} height={16} aria-hidden="true" />}
                {open === "view" ? "Hide" : "View"}
              </button>
              {editable ? <button type="button" onClick={() => setOpen("edit")} aria-label={`Edit ${role.name} permissions`} className={btnRow}>Edit</button> : null}
            </>
          ) : editable ? (
            <button type="button" onClick={() => setOpen("edit")} className={btnRow}>
              <Plus width={16} height={16} aria-hidden="true" />
              Assign permissions
            </button>
          ) : (
            <span className="text-sm leading-8 text-slate">No permissions yet</span>
          )}
          {dialog}
        </div>
      </div>

      {editing ? (
        <>
          <p className="px-5 pb-2 text-sm text-ink">Changes save as soon as you tick a box.</p>
          <table className="w-full text-sm">
            <caption className="sr-only">Permissions for {role.name}</caption>
            <thead className="border-y border-hairline text-xs text-slate">
              <tr>
                <th scope="col" className="h-10 px-5 text-left font-normal">Module</th>
                {actions.map((a) => (
                  <th key={a.key} scope="col" className="h-10 border-l border-hairline px-3 text-center font-normal">{a.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {modules.map((m) => (
                <tr key={m.key}>
                  <th scope="row" className="px-5 py-2.5 text-left font-medium text-ink">{m.label}</th>
                  {actions.map((a) => (
                    <td key={a.key} className="border-l border-hairline px-3 py-2.5 text-center">
                      {offersAction(m.key, a.key) ? (
                        <input
                          type="checkbox"
                          aria-label={`${role.name}: ${a.label} ${m.label}`}
                          checked={granted.has(`${m.key}.${a.key}`)}
                          onChange={(e) => onChange(m.key, a.key, e.target.checked)}
                          className="size-4 accent-navy-800"
                        />
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : open === "view" ? (
        <dl>
          {summary.map(({ module, allowed }) => (
            <div key={module.key} className="flex flex-wrap items-center justify-between gap-2 border-t border-rule px-5 py-2.5">
              <dt className="text-sm text-ink">{module.label}</dt>
              <dd className="flex flex-wrap gap-1">
                {allowed.map((a) => (
                  <span key={a.key} className="rounded-md border border-hairline bg-mist px-2 text-xs leading-6 font-medium text-ink">{a.label}</span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {error ? <p role="alert" className="border-t border-rule px-5 py-2.5 text-sm text-danger">{error}</p> : null}
    </section>
  );
}

// An archived role's Restore, on the Roles page.
export function RestoreRoleButton({ roleId, name }: { roleId: string; name: string }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function restore() {
    confirm({
      title: `Restore the ${name} role?`,
      body: "It comes back with the permissions it had, ready to give to admins.",
      confirmLabel: "Restore role",
      pendingLabel: "Restoring…",
      run: async () => {
        const r = await setRoleArchived(roleId, false);
        if (r.error) setError(r.error);
      },
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={restore} className={btnRow}>Restore</button>
      {dialog}
      {error ? <p role="alert" className="max-w-64 text-right text-xs text-danger">{error}</p> : null}
    </div>
  );
}

// An archived role no account holds can be deleted (REC-1).
export function DeleteRoleButton({ roleId, name }: { roleId: string; name: string }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function remove() {
    confirm({
      title: `Delete the ${name} role?`,
      body: "It and its permissions are removed for good. This can't be undone.",
      confirmLabel: "Delete role",
      risky: true,
      pendingLabel: "Deleting…",
      run: async () => {
        const r = await deleteRole(roleId);
        if (r.error) setError(r.error);
      },
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={remove} className={btnRowDanger}>Delete</button>
      {dialog}
      {error ? <p role="alert" className="max-w-64 text-right text-xs text-danger">{error}</p> : null}
    </div>
  );
}
