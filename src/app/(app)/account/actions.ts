"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentAdmin } from "@/lib/auth";
import { authPassword, passwordSecret } from "@/lib/auth-password";
import { type FormResult, isId } from "@/lib/forms";
import { LEAKED_PASSWORD, loadPasswordChecker } from "@/lib/password";
import { freshTapMessage } from "@/lib/second-step";
import { type FreshTap } from "@/lib/supabase/security-keys";
import { createClient } from "@/lib/supabase/server";
import { checkCodeOnServer } from "@/app/(auth)/code-check";

/** Sets or changes the signed-in admin's own password (ACC-2). The strength check runs here,
 *  on the server, with the admin's name and email from their account. The database saves the
 *  password mixed with the server's secret (ADR 0013), and only with the admin's fresh tap or
 *  fresh code (ADR 0012); `tap` is null for an admin with no second step yet. */
export async function savePassword(password: string, tap: FreshTap | null): Promise<FormResult> {
  const admin = await getCurrentAdmin();
  // The sign-in form takes no more than 1000 characters.
  if (typeof password !== "string" || password.length > 1000) return { error: "Use 1000 characters or fewer.", at: Date.now() };
  const check = await loadPasswordChecker();
  const verdict = check(password, { name: admin.displayName, email: admin.email });
  if (!verdict.canSave) return { error: verdict.reason ?? "Choose a strong password.", at: Date.now() };
  const leaked = await isLeaked(password);
  if (leaked === null) return { error: "Couldn't check this password against known data leaks. Try again in a moment.", at: Date.now() };
  if (leaked) return { error: LEAKED_PASSWORD, at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_own_password", {
    p_password: authPassword(password, passwordSecret()),
    p_challenge_id: typeof tap?.challengeId === "string" && isId(tap.challengeId) ? tap.challengeId : undefined,
    p_secret: typeof tap?.secret === "string" ? tap.secret.slice(0, 200) : undefined,
  });
  if (error) return { error: freshTapMessage(error, "save the password"), at: Date.now() };
  revalidatePath("/account");
  return { ok: "Password saved. Next time you can sign in with your email and this password, then your second step.", at: Date.now() };
}

// Whether the password is in Have I Been Pwned's list of leaked passwords; null when the list
// can't be reached, and then nothing is saved. Only the first 5 characters of the password's
// SHA-1 leave the server; the list for those comes back and is searched here. Supabase's own
// leak check can't do this: it sees the mixed password, never the admin's.
async function isLeaked(password: string): Promise<boolean | null> {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok ? (await response.text()).includes(hash.slice(5)) : null;
  } catch {
    return null;
  }
}

/** A fresh code, for an admin who has no key yet (ADR 0012): their authenticator code, tied to
 *  one change before Supabase Auth checks it. The server checks it so the try is counted
 *  (ACC-2). `secret` is the page's own; the change that follows needs it and the challenge ID
 *  returned here. */
export async function checkFreshCode(code: string, purpose: "add_key" | "password", secret: string): Promise<{ error: string } | { challengeId: string }> {
  await getCurrentAdmin();
  if ((purpose !== "add_key" && purpose !== "password") || typeof secret !== "string" || secret.length > 200) {
    return { error: "Couldn't check the code. Reload the page and try again." };
  }
  return checkCodeOnServer(code, async (supabase, challengeId) => {
    const { error } = await supabase.rpc("start_fresh_tap", { p_challenge_id: challengeId, p_purpose: purpose, p_secret: secret });
    return error ? freshTapMessage(error, "check the code") : null;
  });
}
