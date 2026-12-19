import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Add, Archive, History } from "@material-symbols-svg/react/w300";
import { EmptyState, PageHeader } from "@/components/page-header";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { btnPrimary, btnSecondary, card } from "@/components/ui";
import { ACTIONS, getCurrentAdmin, MODULES } from "@/lib/auth";
import { formatStampDate } from "@/lib/dates";
import { SIGN_IN_TONES, signInSetupLabel, signInStatus } from "@/lib/sign-in-setup";
import { createClient } from "@/lib/supabase/server";
import { loadSignInSetup } from "./data";
import { SetupLegend, SetupMarks } from "./sign-in-setup";

export const metadata: Metadata = {
  title: "Admins · Example ERP",
};

export default function AdminsPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Admins" sub="Loading admins…" />
          <div className={`${card} h-64`} />
        </>
      }
    >
      <Admins />
    </Suspense>
  );
}

// Sign-in states as a dot and a label.
const SIGN_IN: Column["pills"] = Object.fromEntries(Object.entries(SIGN_IN_TONES).map(([label, tone]) => [label, { label, tone }]));

async function Admins() {
  const me = await getCurrentAdmin();
  if (!me.can("users", "view")) {
    return (
      <>
        <PageHeader title="Admins" />
        <EmptyState title="You don't have access to Users">Ask the Super Admin if you need it.</EmptyState>
      </>
    );
  }

  const supabase = await createClient();
  const [{ data }, { data: grantRows }] = await Promise.all([
    supabase.from("admin_accounts").select("user_id, email, display_name, archived_at, roles(name), employees(employee_no)").order("display_name"),
    supabase.from("permission_grants").select("user_id, module, action, expires_at").is("archived_at", null).order("created_at"),
  ]);
  const accounts = data ?? [];
  const active = accounts.filter((a) => !a.archived_at);
  const status = me.isSuperAdmin ? await loadSignInSetup() : null;
  const now = new Date();
  // Live extra permissions only: an expired one no longer counts (ACC-6).
  const extras = new Map<string, string[]>();
  for (const g of grantRows ?? []) {
    if (g.expires_at && new Date(g.expires_at) <= now) continue;
    const text = `${MODULES.find((m) => m.key === g.module)?.label} ${ACTIONS.find((x) => x.key === g.action)?.label}${g.expires_at ? ` · ${formatStampDate(g.expires_at)}` : ""}`;
    extras.set(g.user_id, [...(extras.get(g.user_id) ?? []), text]);
  }
  const columns: Column[] = [
    { key: "name", label: "Admin", link: "href" },
    { key: "email", label: "Email", hide: "sm" },
    { key: "role", label: "Role", filter: true, filterAll: "All roles" },
    // With the sign-in columns there's less room; an admin's page shows their extras too.
    { key: "extras", label: "Extra permissions", hide: status ? "xl" : "lg" },
    { key: "employeeNo", label: "Employee record", muted: "unlinked", hide: "md" },
    ...(status
      ? ([
          { key: "signIn", label: "Sign-in", kind: "pill", pills: SIGN_IN, filter: true, filterAll: "Any sign-in state", hide: "md" },
          // The Super Admin sees each admin's sign-in setup as three marks (ACC-9).
          { key: "setup", label: "Sign-in setup", rich: true, hide: "md" },
          { key: "lastSignIn", label: "Last signed in", kind: "stamp", align: "right", hide: "lg" },
        ] satisfies Column[])
      : []),
  ];
  const rows: Row[] = active.map((a) => {
    const s = status?.get(a.user_id);
    return {
      id: a.user_id,
      href: `/users/${a.user_id}`,
      name: a.user_id === me.userId ? `${a.display_name} (you)` : a.display_name,
      email: a.email,
      role: a.roles?.name ?? null,
      extras: extras.get(a.user_id)?.join(", ") ?? null,
      employeeNo: a.employees?.employee_no ?? "Not linked",
      unlinked: !a.employees,
      signIn: status ? (s ? signInStatus(s) : "—") : null,
      setup: s ? signInSetupLabel(s) : null,
      lastSignIn: s?.lastSignIn ?? null,
    };
  });

  return (
    <>
      <PageHeader
        title="Admins"
        sub={`${active.length} ${active.length === 1 ? "person" : "people"} can sign in. Open an admin to see their access.`}
        actions={
          <>
            <Link href="/users/archived" className={btnSecondary}>
              <Archive width={16} height={16} aria-hidden="true" />
              Archived
            </Link>
            {/* REC-4: Audit View, which the Super Admin has. */}
            {me.can("audit", "view") ? (
              <Link href="/audit-log" className={btnSecondary}>
                <History width={16} height={16} aria-hidden="true" />
                Audit log
              </Link>
            ) : null}
            {me.isSuperAdmin ? (
              <Link href="/users/new" className={btnPrimary}>
                <Add width={16} height={16} aria-hidden="true" />
                Add account
              </Link>
            ) : null}
          </>
        }
      />

      <DataTable
        columns={columns}
        rows={rows}
        rowKey="id"
        searchKeys={["name", "email", "role", "employeeNo"]}
        searchLabel="Search name or email"
        noun={["admin", "admins"]}
        caption="Admins"
        view="All admins"
        {...(status
          ? {
              rich: Object.fromEntries(active.map((a) => {
                const s = status.get(a.user_id);
                return [a.user_id, s ? <SetupMarks key={a.user_id} setup={s} /> : <span key={a.user_id} className="text-slate">—</span>];
              })),
              legend: <SetupLegend />,
            }
          : {})}
      />
    </>
  );
}
