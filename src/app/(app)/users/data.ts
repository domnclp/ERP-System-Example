import "server-only";
import { ACTIONS, MODULES, type Action, type Module } from "@/lib/auth";
import type { SignInSetup } from "@/lib/sign-in-setup";
import { createClient } from "@/lib/supabase/server";

// Each account's sign-in setup, by user ID, in one call (ACC-9). The database
// returns every account only to the Super Admin, so only call this for them.
// Pass a user ID for one account's row only.
export async function loadSignInSetup(userId?: string) {
  const supabase = await createClient();
  const all = supabase.rpc("sign_in_setup");
  const { data, error } = await (userId ? all.eq("user_id", userId) : all);
  if (error) throw error;
  return new Map<string, SignInSetup>(
    data.map((r) => [
      r.user_id,
      {
        hasPassword: r.has_password,
        securityKeys: r.security_keys,
        hasAuthenticatorCode: r.has_authenticator_code,
        lastSignIn: r.last_sign_in_at ?? null,
        signInBlocked: r.sign_in_blocked,
      },
    ]),
  );
}

export type Grant = { id: string; module: Module; action: Action; expiresAt: string | null };

// What one admin may do, module by module, and where each permission comes from.
export function effectiveAccess(
  rolePermissions: { module: Module; action: Action }[],
  grants: Grant[],
  now = new Date(),
) {
  const fromRole = new Set(rolePermissions.map((p) => `${p.module}.${p.action}`));
  const live = grants.filter((g) => !g.expiresAt || new Date(g.expiresAt) > now);
  const fromGrant = new Map(live.map((g) => [`${g.module}.${g.action}`, g]));
  return MODULES.map((m) => ({
    module: m,
    actions: ACTIONS.filter((a) => fromRole.has(`${m.key}.${a.key}`) || fromGrant.has(`${m.key}.${a.key}`)).map(
      (a) => ({ ...a, grant: fromRole.has(`${m.key}.${a.key}`) ? null : (fromGrant.get(`${m.key}.${a.key}`) ?? null) }),
    ),
  }));
}

