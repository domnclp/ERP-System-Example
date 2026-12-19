import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card, td, th } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { fullName } from "@/lib/names";
import { formatStampDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { DeleteAccountButton, RestoreButton } from "./restore-button";

export const metadata: Metadata = {
  title: "Archived accounts · Example ERP",
};

const SUB =
  "These people can't sign in. Their records are kept. Restoring an account brings back its role and employee record, and they sign in with Google and set up a new second step. A deleted account leaves this list for good. Records it entered or approved keep its name.";

export default function ArchivedAccountsPage() {
  return (
    <>
      <BackLink href="/users">Admins</BackLink>
      <PageHeader title="Archived accounts" sub={SUB} />
      <Suspense fallback={<div className={`${card} h-40`} />}>
        <ArchivedTable />
      </Suspense>
    </>
  );
}

async function ArchivedTable() {
  const me = await getCurrentAdmin();
  if (!me.can("users", "view")) {
    return <EmptyState title="You don't have access to Users">Ask the Super Admin if you need it.</EmptyState>;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("admin_accounts")
    .select(
      "user_id, email, display_name, archived_at, roles(name), employees(employee_no, first_name, last_name, name_extension)",
    )
    .not("archived_at", "is", null)
    .is("deleted_at", null)
    .order("archived_at", { ascending: false });
  const archived = data ?? [];

  if (!archived.length) {
    return (
      <EmptyState title="No archived accounts">
        Accounts you archive from an admin&apos;s page will show up here.
      </EmptyState>
    );
  }

  return (
    <div className={`${card} relative overflow-x-auto`}>
      <table className="w-full text-sm">
        <thead className="border-b border-hairline">
          <tr>
            <th scope="col" className={th}>Name</th>
            <th scope="col" className={th}>Role</th>
            <th scope="col" className={th}>Employee record</th>
            <th scope="col" className={`${th} text-right`}>Archived</th>
            {me.isSuperAdmin ? <th scope="col" className={th}><span className="sr-only">Actions</span></th> : null}
          </tr>
        </thead>
        <tbody>
          {archived.map((a) => (
            <tr key={a.user_id} className="border-b border-rule last:border-0">
              <td className={td}>
                <Link href={`/users/${a.user_id}`} className="block font-medium text-ink hover:underline">{a.display_name}</Link>
                <span className="block text-xs leading-[22px] text-ink">{a.email}</span>
              </td>
              <td className={td}>{a.roles?.name}</td>
              <td className={td}>
                {a.employees ? (
                  <>
                    {fullName(a.employees)}
                    <span className="block text-xs leading-[22px] text-ink tabular-nums">
                      {a.employees.employee_no}
                    </span>
                  </>
                ) : (
                  <span className="text-slate">Not on the employee list</span>
                )}
              </td>
              <td className={`${td} text-right text-slate tabular-nums`}>
                {a.archived_at ? formatStampDate(a.archived_at) : "—"}
              </td>
              {me.isSuperAdmin ? (
                <td className={`${td} text-right`}>
                  <div className="flex items-start justify-end gap-1">
                    <RestoreButton userId={a.user_id} name={a.display_name} />
                    <DeleteAccountButton userId={a.user_id} name={a.display_name} />
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
