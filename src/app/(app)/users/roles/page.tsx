import { Suspense } from "react";
import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/page-header";
import Link from "next/link";
import { card } from "@/components/ui";
import { ACTIONS, MODULES, getCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NewRole } from "../add-role-form";
import { RoleList } from "../role-matrix";

export const metadata: Metadata = {
  title: "Roles · Example ERP",
};

export default function RolesPage() {
  return (
    <div>
      <Suspense
        fallback={
          <>
            <PageHeader title="Roles" sub="Loading roles…" />
            <div className={`${card} h-64`} />
          </>
        }
      >
        <Roles />
      </Suspense>
    </div>
  );
}

async function Roles() {
  const me = await getCurrentAdmin();
  if (!me.can("users", "view")) {
    return (
      <>
        <PageHeader title="Roles" />
        <EmptyState title="You don't have access to Users">Ask the Super Admin if you need it.</EmptyState>
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: roles }, { data: accounts }] = await Promise.all([
    supabase
      .from("roles")
      .select("id, name, is_super_admin, archived_at, role_permissions(module, action)")
      .order("is_super_admin", { ascending: false })
      .order("name"),
    supabase.from("admin_accounts").select("user_id, role_id, display_name, archived_at").order("display_name"),
  ]);
  const holders = (roleId: string) =>
    (accounts ?? []).filter((a) => a.role_id === roleId && !a.archived_at).map((a) => ({ id: a.user_id, name: a.display_name }));
  // Archived accounts still hold their role, so it can't be deleted (REC-1).
  const held = new Set((accounts ?? []).map((a) => a.role_id));
  const toRole = (r: NonNullable<typeof roles>[number]) => ({
    id: r.id,
    name: r.name,
    admins: holders(r.id),
    // Only the modules the grid shows count toward "N permissions".
    permissions: r.role_permissions.filter((p) => MODULES.some((m) => m.key === p.module)).map((p) => `${p.module}.${p.action}`),
  });
  const superRole = (roles ?? []).find((r) => r.is_super_admin);
  const others = (roles ?? []).filter((r) => !r.is_super_admin);

  return (
    <>
      <PageHeader
        title="Roles"
        sub={<>A role is a set of permissions, and every admin has one. To give one person extra permissions, open their{" "}
          <Link href="/users" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">admin page</Link>.</>}
        actions={me.isSuperAdmin ? <NewRole /> : null}
      />
      <RoleList
        editable={me.isSuperAdmin}
        modules={MODULES}
        actions={ACTIONS}
        superRole={superRole ? toRole(superRole) : null}
        roles={others.filter((r) => !r.archived_at).map(toRole)}
        archived={others.filter((r) => r.archived_at).map((r) => ({ ...toRole(r), deletable: !held.has(r.id) }))}
      />
    </>
  );
}
