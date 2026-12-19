import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { fullName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import { AddAccountForm } from "../add-account-form";

export const metadata: Metadata = {
  title: "Add account · Example ERP",
};

export default function NewAccountPage() {
  return (
    <div className="max-w-3xl">
      <BackLink href="/users">Admins</BackLink>
      <PageHeader
        title="Add account"
        sub="They sign in with this Google account, then set up a security key. Their role decides what they can do."
      />
      <Suspense fallback={<div className={`${card} h-72`} />}>
        <NewAccount />
      </Suspense>
    </div>
  );
}

async function NewAccount() {
  const me = await getCurrentAdmin();
  if (!me.isSuperAdmin) {
    return <EmptyState title="Only the Super Admin can add accounts" />;
  }

  const supabase = await createClient();
  const [rolesRes, employeesRes] = await Promise.all([
    supabase.from("roles").select("id, name").is("archived_at", null).order("is_super_admin", { ascending: false }).order("name"),
    supabase
      .from("employees")
      .select("id, employee_no, first_name, last_name, name_extension, admin_accounts(user_id, archived_at)")
      .is("archived_at", null)
      .order("last_name"),
  ]);
  // An employee whose only account is archived can be picked again (re-adding
  // that person restores their old account).
  const unlinked = (employeesRes.data ?? []).filter((e) => !e.admin_accounts || e.admin_accounts.archived_at);

  return (
    <AddAccountForm
      roles={rolesRes.data ?? []}
      employees={unlinked.map((e) => ({ id: e.id, label: `${e.employee_no} · ${fullName(e)}` }))}
    />
  );
}
