import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type Module = Database["public"]["Enums"]["app_module"];
export type Action = Database["public"]["Enums"]["app_action"];

export type CurrentAdmin = {
  userId: string;
  email: string;
  displayName: string;
  roleName: string;
  isSuperAdmin: boolean;
  can: (module: Module, action: Action) => boolean;
};

// The signed-in admin and what they may do. Redirects to sign-in when there's
// no usable account. RLS enforces the same permissions in the database; this
// only decides what to show. Read once per request, however many components ask.
export const getCurrentAdmin = cache(async (): Promise<CurrentAdmin> => {
  const supabase = await createClient();

  const [{ data: account }, { data: permissions }] = await Promise.all([
    supabase.rpc("my_account").maybeSingle(),
    supabase.rpc("my_permissions"),
  ]);

  if (!account || account.archived) redirect("/login?error=no-access");

  const allowed = new Set((permissions ?? []).map((p) => `${p.module}.${p.action}`));

  return {
    userId: account.user_id,
    email: account.email,
    displayName: account.display_name,
    roleName: account.role_name,
    isSuperAdmin: account.is_super_admin,
    can: (module, action) => allowed.has(`${module}.${action}`),
  };
});

// For Server Actions that only the Super Admin may run. The check runs as the
// caller, through RLS, before any secret-key work happens.
export async function requireSuperAdmin() {
  const supabase = await createClient();
  const [{ data: ok }, { data: claims }] = await Promise.all([
    supabase.rpc("is_super_admin"),
    supabase.auth.getClaims(),
  ]);
  if (!ok || !claims?.claims.sub) throw new Error("Only the Super Admin can do this.");
  return { supabase, userId: claims.claims.sub };
}

export { ACTIONS, MODULES } from "./access-labels";
