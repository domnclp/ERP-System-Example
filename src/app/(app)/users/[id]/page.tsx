import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MetaLine } from "@/components/meta-line";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin, type Action, type Module } from "@/lib/auth";
import { OWN_LINK } from "@/lib/access-labels";
import { fullName } from "@/lib/names";
import { isId } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { formatStamp, formatStampDate, todayInManila } from "@/lib/dates";
import { Status } from "@/components/status";
import { hasSecondStep, SIGN_IN_TONES, signInStatus } from "@/lib/sign-in-setup";
import { effectiveAccess, loadSignInSetup } from "../data";
import { SetupList } from "../sign-in-setup";
import { AccessEditor, AccountControls, EmployeeLinkForm, ResetSecondStep } from "./controls";

export const metadata: Metadata = {
  title: "Admin · Example ERP",
};

const NOTES: Record<string, string> = {
  added: "Account added. They can now sign in with Google and set up their authenticator.",
  restored: "This email had an archived account, so it was restored with the role and record you chose. They'll sign in with Google and set up a new second step. Any password they had is cleared.",
};

export default function AdminPage({ params, searchParams }: PageProps<"/users/[id]">) {
  return (
    <>
      <BackLink href="/users">Admins</BackLink>
      <Suspense
        fallback={
          <>
            <PageHeader title="Admin" sub="Loading…" />
            <div className={`${card} h-72`} />
          </>
        }
      >
        <Admin params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Admin({ params, searchParams }: Pick<PageProps<"/users/[id]">, "params" | "searchParams">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isId(id)) notFound();

  const me = await getCurrentAdmin();
  if (!me.can("users", "view")) {
    return <EmptyState title="You don't have access to Users">Ask the Super Admin if you need it.</EmptyState>;
  }

  const supabase = await createClient();
  const [{ data: a }, { data: grantRows }, { data: roles }] = await Promise.all([
    supabase
      .from("admin_accounts")
      .select(
        "user_id, email, display_name, role_id, employee_id, archived_at, created_at, roles(name, is_super_admin, role_permissions(module, action)), employees(employee_no, first_name, last_name, name_extension)",
      )
      .eq("user_id", id)
      .maybeSingle(),
    supabase
      .from("permission_grants")
      .select("id, module, action, expires_at")
      .eq("user_id", id)
      .is("archived_at", null)
      .order("created_at"),
    supabase.from("roles").select("id, name, is_super_admin").is("archived_at", null).order("is_super_admin", { ascending: false }).order("name"),
  ]);
  // A deleted account has no role (REC-1).
  if (!a?.role_id) notFound();

  const isMe = a.user_id === me.userId;
  // Nobody changes their own account's record (ACC-3); the database refuses it too.
  const canLink = me.isSuperAdmin && !a.archived_at && !isMe;
  const [status, { data: people }] = await Promise.all([
    me.isSuperAdmin ? loadSignInSetup(a.user_id).then((m) => m.get(a.user_id)) : undefined,
    canLink
      ? supabase.from("employees").select("id, employee_no, first_name, last_name, name_extension, admin_accounts(user_id)").is("archived_at", null).order("last_name")
      : { data: null },
  ]);
  // Any account, archived ones too, keeps its record, so only free records (and this one's) can be picked.
  const linkable = (people ?? [])
    .filter((e) => !e.admin_accounts || e.admin_accounts.user_id === a.user_id)
    .map((e) => ({ id: e.id, label: `${e.employee_no} · ${fullName(e)}` }));
  const isSuper = Boolean(a.roles?.is_super_admin);
  const now = new Date();
  const grants = (grantRows ?? [])
    .map((g) => ({ id: g.id, module: g.module as Module, action: g.action as Action, expiresAt: g.expires_at }))
    .filter((g) => !g.expiresAt || new Date(g.expiresAt) > now);
  const access = effectiveAccess(a.roles?.role_permissions ?? [], grants, now);
  const note = typeof query.note === "string" ? NOTES[query.note] : undefined;
  const canManage = me.isSuperAdmin && !isMe && !a.archived_at;

  return (
    <>
      <PageHeader
        title={a.display_name}
        sub={<MetaLine items={[a.email, a.roles?.name, a.archived_at ? "Archived" : null]} />}
      />
      {note ? (
        <p role="status" className="mb-5 rounded-md border border-hairline bg-surface px-3 py-2.5 text-sm text-ink">
          {note}
        </p>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="access-title" className={`${card} px-5 py-5`}>
          {isSuper ? (
            <>
              <h2 id="access-title" className="text-base font-bold text-ink">Access</h2>
              <p className="mt-1 text-sm text-ink">
                Super Admin: every permission in every module, always. This can&apos;t be narrowed.
              </p>
            </>
          ) : (
            <>
              <h2 id="access-title" className="text-base font-bold text-ink">Access</h2>
              <p className="mt-1 text-sm text-ink">
                From the {a.roles?.name} role{grants.length ? ", plus the extra permissions marked below" : ""}.
              </p>
              <dl className="mt-4">
                {access.map(({ module, actions }) => (
                  <div key={module.key} className="flex flex-col gap-1 border-b border-rule py-2.5 last:border-0 sm:flex-row sm:gap-4">
                    <dt className="w-40 shrink-0 text-sm font-medium text-ink">{module.label}</dt>
                    <dd className="flex flex-wrap gap-1.5 text-sm">
                      {actions.length ? (
                        actions.map((act) => (
                          <span
                            key={act.key}
                            title={act.grant ? `Extra permission${act.grant.expiresAt ? ` until ${formatStampDate(act.grant.expiresAt)}` : ""}` : `From the ${a.roles?.name} role`}
                            className={`inline-flex h-6 items-center rounded px-2 text-xs font-medium ${
                              act.grant ? "border border-navy-200 bg-tag-bg text-tag-ink" : "bg-active text-ink"
                            }`}
                          >
                            {act.label}
                            {act.grant ? (act.grant.expiresAt ? ` · until ${formatStampDate(act.grant.expiresAt)}` : " · extra") : ""}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate">No access</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {/* Outside the branches above, so it keeps its state (and message) when the role changes. */}
          {canManage ? (
            <AccessEditor
              userId={a.user_id}
              roleId={a.role_id}
              roles={roles ?? []}
              grants={isSuper ? [] : grants}
              superAdmin={isSuper}
              today={todayInManila()}
            />
          ) : null}
          {isMe ? <p className="mt-4 text-sm text-ink">You can&apos;t change your own access.</p> : null}
        </section>

        <section aria-labelledby="account-title" className={`${card} px-5 py-5`}>
          <h2 id="account-title" className="text-base font-bold text-ink">Account</h2>
          <dl className="mt-3 text-sm">
            <Row label="Google email">{a.email}</Row>
            <Row label="Employee record">
              {a.employees ? (
                `${fullName(a.employees)} (${a.employees.employee_no})`
              ) : (
                <span className="text-slate">Not on the employee list</span>
              )}
            </Row>
            {status ? (
              <Row label="Sign-in">
                <Status tone={SIGN_IN_TONES[signInStatus(status)]}>{signInStatus(status)}</Status>
              </Row>
            ) : null}
            {status?.lastSignIn ? <Row label="Last signed in">{formatStamp(status.lastSignIn)}</Row> : null}
            <Row label="Added">{formatStampDate(a.created_at)}</Row>
          </dl>
          {canLink ? <EmployeeLinkForm userId={a.user_id} employeeId={a.employee_id} employees={linkable} /> : null}
          {me.isSuperAdmin && isMe && !a.archived_at ? <p className="mt-3 text-sm text-ink">{OWN_LINK}</p> : null}
          {/* The Super Admin sees each method and its state, with the reset right under it (ACC-9). */}
          {status ? (
            <div className="mt-4 border-t border-rule pt-3.5">
              <h3 className="text-sm font-semibold text-ink">Sign-in setup</h3>
              <SetupList setup={status} />
              {!hasSecondStep(status) && !a.archived_at ? (
                <p className="mt-1 text-sm text-slate">They set up a second step at their next sign-in.</p>
              ) : null}
              {canManage ? <ResetSecondStep userId={a.user_id} name={a.display_name} hasSecondStep={hasSecondStep(status)} /> : null}
            </div>
          ) : null}
          {canManage || (me.isSuperAdmin && a.archived_at && !status?.signInBlocked) ? (
            <AccountControls userId={a.user_id} name={a.display_name} archived={Boolean(a.archived_at)} />
          ) : null}
        </section>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-rule py-2.5 last:border-0">
      <dt className="shrink-0 text-slate">{label}</dt>
      <dd className="text-right text-ink">{children}</dd>
    </div>
  );
}
