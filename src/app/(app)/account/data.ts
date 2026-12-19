import "server-only";
import { createClient } from "@/lib/supabase/server";

// The signed-in admin's own second steps (ACC-2). Supabase Auth lists only the
// caller's factors; listed by kind, they're the verified ones.
export async function loadSecondSteps() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return {
    keys: data.webauthn.map((f) => ({ id: f.id, name: f.friendly_name || "Security key", addedAt: f.created_at })),
    // At most one: the app is set up only at a first sign-in, with no other second step.
    code: data.totp[0] ? { id: data.totp[0].id, addedAt: data.totp[0].created_at } : null,
  };
}

// Whether the admin has set a password (ACC-2), from the same sign_in_setup() as the Admins page.
// It gives the Super Admin every account, so pick the admin's own row.
export async function loadHasPassword(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sign_in_setup").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.has_password ?? false;
}
