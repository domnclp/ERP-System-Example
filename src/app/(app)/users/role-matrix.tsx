"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Archive, CheckCircle, Lock, Search, Undo } from "@material-symbols-svg/react/w300";
import type { Action, Module } from "@/lib/auth";
import { offersAction } from "@/lib/access-labels";
import { useConfirm } from "@/components/confirm-dialog";
import { btnRowDanger, btnRow, btnSecondary, card, cardTd, cardTh } from "@/components/ui";
import { deleteRole, setRoleArchived, setRolePermission } from "./actions";

type Role = { id: string; name: string; permissions: string[]; admins: { id: string; name: string }[] };
type Lists = { modules: { key: Module; label: string }[]; actions: { key: Action; label: string }[] };

const toggle = `${btnSecondary} aria-pressed:bg-copy-2 aria-pressed:text-ink`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const adminsLine = (n: number) => (n ? plural(n, "admin") : "No admins");
// Leaving ?role= picks the first role of the list shown, after an archive, restore or delete.
const forget = () => history.replaceState(null, "", location.pathname);

// The Roles page below its header: the role list on the left and the picked role on the right.
// The picked role lives in ?role=, so a reload or a copied link keeps it.
export function RoleList({
  superRole,
  roles,
  archived,
  editable,
  ...lists
}: Lists & {
  superRole: Role | null;
  roles: Role[];
  archived: (Role & { deletable: boolean })[];
  editable: boolean;
}) {
  const wanted = useSearchParams().get("role");
  const [q, setQ] = useState("");
  const [tab, setShow] = useState<"active" | "archived">("active");
  // The role in the address decides the list, so a new role or a copied link shows its own.
  const show = archived.some((r) => r.id === wanted) ? "archived" : wanted && [superRole, ...roles].some((r) => r?.id === wanted) ? "active" : tab;
  const match = (name: string) => name.toLowerCase().includes(q.trim().toLowerCase());
  const list: Role[] = show === "active" ? [...(superRole ? [superRole] : []), ...roles] : archived;
  const shown = list.filter((r) => match(r.name));
  // Opening the page picks the first role after Super Admin.
  const picked = list.find((r) => r.id === wanted) ?? (show === "active" ? (roles[0] ?? superRole) : archived[0]);
  const pick = (id: string) => history.replaceState(null, "", `?role=${id}`);

  function switchTo(next: "active" | "archived") {
    setShow(next);
    forget();
  }

  return (
    <div className="grid items-start gap-6 md:grid-cols-[17rem_1fr] lg:grid-cols-[20rem_1fr]">
      <section aria-label="All roles" className={`${card} overflow-hidden`}>
        <div className="flex flex-col gap-2.5 border-b border-hairline p-3">
          <div className="flex items-center gap-1">
            <button type="button" className={toggle} aria-pressed={show === "active"} onClick={() => switchTo("active")}>Active</button>
            <button type="button" className={toggle} aria-pressed={show === "archived"} onClick={() => switchTo("archived")}>
              <Archive width={16} height={16} aria-hidden="true" /> Archived
            </button>
            <span className="ml-auto text-xs text-slate tabular-nums">{plural(shown.length, "role")}</span>
          </div>
          <label className="relative">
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
        {shown.length ? (
          <ul aria-label="Roles" className="flex max-h-70 flex-col gap-0.5 overflow-y-auto p-1.5 md:max-h-160">
            {shown.map((r) => {
              const isSuper = r === superRole;
              const n = r.permissions.length;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => pick(r.id)}
                    aria-current={r === picked || undefined}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-copy-2 aria-[current=true]:bg-copy-2 aria-[current=true]:shadow-[inset_3px_0_0_var(--navy-800)]"
                  >
                    {isSuper ? <Lock width={18} height={18} aria-hidden="true" className="shrink-0 text-slate" /> : <span aria-hidden="true" className="w-4.5 shrink-0" />}
                    <span className="grid min-w-0">
                      <span className="truncate text-sm font-medium text-ink">{r.name}</span>
                      <span className="text-xs text-slate">
                        {adminsLine(r.admins.length)} · {isSuper ? "Every permission" : n ? plural(n, "permission") : "No permissions yet"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-slate">
            {q.trim() ? "No roles match that name." : show === "archived" ? "No archived roles." : "No roles yet."}
          </p>
        )}
      </section>

      {picked ? (
        <RoleDetail
          key={picked.id}
          role={picked}
          isSuper={picked === superRole}
          archived={show === "archived" ? archived.find((r) => r.id === picked.id) ?? null : null}
          editable={editable}
          {...lists}
        />
      ) : null}
    </div>
  );
}

// The admins who hold the role, numbered, each linked to their admin page.
function HeldBy({ admins }: { admins: Role["admins"] }) {
  if (!admins.length) return <p className="text-sm text-slate">No admin holds this role.</p>;
  return (
    <ol aria-label="Admins with this role" className="list-decimal pl-5 text-sm text-slate marker:tabular-nums">
      {admins.map((a) => (
        <li key={a.id} className="pl-1">
          <Link href={`/users/${a.id}`} className="text-link hover:text-link-hover hover:underline">{a.name}</Link>
        </li>
      ))}
    </ol>
  );
}

// The picked role: its name and admins, then its tick-box grid, or what stands in its place
// for the Super Admin role and archived roles.
function RoleDetail({
  role,
  isSuper,
  archived,
  editable,
  modules,
  actions,
}: Lists & { role: Role; isSuper: boolean; archived: { deletable: boolean } | null; editable: boolean }) {
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();
  const [granted, change] = useOptimistic(
    new Set(role.permissions),
    (current, next: { key: string; enabled: boolean }) => {
      const set = new Set(current);
      if (next.enabled) set.add(next.key);
      else set.delete(next.key);
      return set;
    },
  );
  const offered = modules.flatMap((m) => actions.filter((a) => offersAction(m.key, a.key)).map((a) => `${m.key}.${a.key}`));

  function onChange(module: Module, action: Action, enabled: boolean) {
    setError(null);
    startTransition(async () => {
      change({ key: `${module}.${action}`, enabled });
      const result = await setRolePermission(role.id, module, action, enabled);
      if (result.error) setError(result.error);
    });
  }

  // Archiving a role someone holds takes all their access away: say who.
  function archive() {
    const n = role.admins.length;
    const names = role.admins.map((a) => a.name).join(", ");
    confirm({
      title: `Archive the ${role.name} role?`,
      body: n ? (
        <p className="rounded-md bg-notice-bg px-3 py-2.5 text-notice-ink ring-1 ring-notice-line ring-inset">
          {n === 1 ? "1 admin holds" : `${n} admins hold`} this role: {names}. {n === 1 ? "They keep their account" : "They keep their accounts"} but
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
        else forget();
      },
    });
  }

  return (
    <section aria-label={role.name} className={`${card} min-w-0 overflow-hidden`}>
      <div className="flex flex-wrap items-start gap-3 px-5 pt-4 pb-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-xl font-semibold text-ink">{role.name}</h2>
          <HeldBy admins={role.admins} />
        </div>
        {editable && archived ? (
          <div className="flex items-start gap-1">
            {archived.deletable ? <DeleteRoleButton roleId={role.id} name={role.name} /> : null}
            <RestoreRoleButton roleId={role.id} name={role.name} />
          </div>
        ) : editable && !isSuper ? (
          <button type="button" onClick={archive} className={btnSecondary}><Archive width={16} height={16} aria-hidden="true" />Archive</button>
        ) : null}
        {dialog}
      </div>

      {isSuper ? (
        <p className="px-5 pb-5 text-sm text-ink">
          Has every permission in every module. Only this role can add accounts, change roles and reset
          authenticators. It can&apos;t be edited.
        </p>
      ) : archived ? (
        <p className="px-5 pb-5 text-sm text-slate">
          This role is archived.
          {editable ? " Restore it to see or change its permissions." : null}
          {editable && !archived.deletable ? " It can't be deleted while an account holds it, archived accounts included." : null}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 pb-3 text-sm">
            <span className="font-semibold text-ink tabular-nums">{granted.size} of {offered.length} permissions</span>
            {editable ? (
              <span className="inline-flex items-center gap-1.5 text-slate">
                <CheckCircle width={18} height={18} aria-hidden="true" />
                Changes save as soon as you tick a box.
              </span>
            ) : null}
          </div>
          <div className="relative overflow-x-auto border-t border-rule">
            <table className="w-full min-w-xl text-sm">
              <caption className="sr-only">Permissions for {role.name}</caption>
              <thead>
                <tr>
                  <th scope="col" className={cardTh}>Module</th>
                  {actions.map((a) => <th key={a.key} scope="col" className={`${cardTh} text-center!`}>{a.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule border-y border-rule">
                {modules.map((m) => (
                  <tr key={m.key}>
                    <th scope="row" className={`${cardTd} text-left font-medium text-ink`}>{m.label}</th>
                    {actions.map((a) => (
                      <td key={a.key} className={`${cardTd} text-center`}>
                        {offersAction(m.key, a.key) ? (
                          <input
                            type="checkbox"
                            aria-label={`${role.name}: ${a.label} ${m.label}`}
                            checked={granted.has(`${m.key}.${a.key}`)}
                            disabled={!editable}
                            onChange={(e) => onChange(m.key, a.key, e.target.checked)}
                            className="size-4 accent-navy-800 align-middle"
                          />
                        ) : (
                          <>
                            <span aria-hidden="true" title={`${m.label} has no ${a.label}`} className="text-placeholder">–</span>
                            <span className="sr-only">{m.label} has no {a.label}</span>
                          </>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-5 py-3 text-xs text-slate">
            Everyone with this role gets these permissions. A dash means the module doesn&apos;t offer that action.
          </p>
        </>
      )}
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
        else forget();
      },
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={restore} className={btnRow}><Undo width={16} height={16} aria-hidden="true" />Restore</button>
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
        else forget();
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
