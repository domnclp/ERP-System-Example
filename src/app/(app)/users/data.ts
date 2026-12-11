import "server-only";
import { connection } from "next/server";
import { ACTIONS, MODULES, type Action, type Module } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export type SignInStatus = { lastSignIn: string | null; hasTwoFactor: boolean; signInBlocked: boolean };

// Sign-in status lives in Supabase Auth, which only the secret key can read,
// so only call this for the Super Admin. The user list doesn't include 2FA
// setup, so it asks per account (10-20 people).
export async function loadSignInStatus(userIds: string[]) {
  // Always per request: the secret-key client also reads the clock.
  await connection();
  const admin = createAdminClient();
  const status = new Map<string, SignInStatus>();
  await Promise.all(
    userIds.map(async (id) => {
      const [{ data: user }, { data: factors }] = await Promise.all([
        admin.auth.admin.getUserById(id),
        admin.auth.admin.mfa.listFactors({ userId: id }),
      ]);
      status.set(id, {
        lastSignIn: user?.user?.last_sign_in_at ?? null,
        signInBlocked: Date.parse(user?.user?.banned_until ?? "") > Date.now(),
        hasTwoFactor: (factors?.factors ?? []).some((f) => f.status === "verified"),
      });
    }),
  );
  return status;
}

export function statusLabel(s: SignInStatus | undefined) {
  if (!s) return "—";
  if (s.signInBlocked) return "Sign-in blocked";
  if (!s.lastSignIn) return "Hasn't signed in yet";
  return s.hasTwoFactor ? "Active" : "Needs authenticator setup";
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

