"use server";

import { z } from "zod";
import { authPassword, passwordSecret } from "@/lib/auth-password";
import { type FormResult } from "@/lib/forms";
import { passwordSignInMessage, passwordWaitMessage } from "@/lib/password";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { checkCodeOnServer } from "./code-check";

// Password and authenticator code checks go through the server, which counts each try for
// the account before Supabase Auth checks it (ACC-2, ADR 0013). The secret-key client is
// used here without requireSuperAdmin(): the caller isn't signed in yet, or isn't past the
// second step, and the count has to be out of their reach.

const NO_ACCESS = "This account doesn't have access. Ask the Super Admin to add your Google email.";
const SignIn = z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(1000) });

/** The first step with an admin's own password. On success the session cookie is set and
 *  the second step follows. */
export async function signInWithPassword(email: string, password: string): Promise<FormResult> {
  const parsed = SignIn.safeParse({ email, password });
  if (!parsed.success) return { error: passwordSignInMessage(null), at: Date.now() };

  const admin = createAdminClient();
  const { data: tries, error: countError } = await admin.rpc("password_try", { p_email: parsed.data.email });
  if (countError) return { error: "Couldn't sign in. Try again in a moment.", at: Date.now() };
  // No row: no account with a password has this email. Answer as for a wrong password.
  const account = tries[0];
  if (!account) return { error: passwordSignInMessage(null), at: Date.now() };
  if (account.wait_minutes > 0) return { error: passwordWaitMessage(account.wait_minutes), at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: authPassword(parsed.data.password, passwordSecret()),
  });
  if (error) {
    return { error: error.code === "user_banned" ? NO_ACCESS : passwordSignInMessage(error), at: Date.now() };
  }
  await admin.rpc("sign_in_try_right", { p_user: account.user_id, p_step: "password" });
  return { at: Date.now() };
}

/** The second step with an authenticator code. On success the session moves to aal2. */
export async function checkCode(code: string): Promise<FormResult> {
  const checked = await checkCodeOnServer(code);
  return "error" in checked ? { error: checked.error, at: Date.now() } : { at: Date.now() };
}
