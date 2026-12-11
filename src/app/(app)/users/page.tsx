import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Archive, Plus } from "iconoir-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { btnPrimary, btnSecondary, card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadSignInStatus, statusLabel } from "./data";

export const metadata: Metadata = {
  title: "Admins · Acme Enterprises",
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
  const { data } = await supabase
    .from("admin_accounts")
    .select("user_id, email, display_name, archived_at, roles(name), employees(employee_no, first_name, last_name)")
    .order("display_name");
  const accounts = data ?? [];
  const active = accounts.filter((a) => !a.archived_at);
  const status = me.isSuperAdmin ? await loadSignInStatus(active.map((a) => a.user_id)) : null;
  const columns: Column[] = [
    { key: "name", label: "Admin", link: "href" },
    { key: "email", label: "Email", hide: "sm" },
    { key: "role", label: "Role", filter: true, filterAll: "All roles" },
    { key: "employee", label: "Employee record", sub: "employeeNo", hide: "md" },
    ...(status ? [{ key: "signIn", label: "Sign-in", filter: true, filterAll: "Any sign-in state", hide: "md" } satisfies Column] : []),
  ];
  const rows: Row[] = active.map((a) => ({
    id: a.user_id,
    href: `/users/${a.user_id}`,
    name: a.user_id === me.userId ? `${a.display_name} (you)` : a.display_name,
    email: a.email,
    role: a.roles?.name ?? null,
    employee: a.employees ? `${a.employees.last_name}, ${a.employees.first_name}` : "Not on the employee list",
    employeeNo: a.employees?.employee_no ?? null,
    signIn: status ? statusLabel(status.get(a.user_id)) : null,
  }));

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
            {me.isSuperAdmin ? (
              <Link href="/users/new" className={btnPrimary}>
                <Plus width={16} height={16} aria-hidden="true" />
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
        searchKeys={["name", "email", "role", "employee"]}
        searchLabel="Search name or email"
        noun={["admin", "admins"]}
        caption="Admins"
        view="All admins"
      />
    </>
  );
}
