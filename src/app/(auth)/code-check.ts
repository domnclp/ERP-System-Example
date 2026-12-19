import "server-only";

import { CODE_REFUSAL, codeRefusal, codeWaitMessage } from "@/lib/second-step";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Checks an authenticator code for the signed-in admin, counting the try first (ACC-2,
 *  ADR 0013). The server asks Auth for the challenge and keeps its ID to itself until the code
 *  is checked: a challenge asked for anywhere else stays expired (migration
 *  code_challenges_start_expired). `beforeCheck` runs once the try is counted and before Auth
 *  checks the code; a sentence from it stops the check. Returns the answered challenge's ID,
 *  or what to tell the admin.
 *  The secret-key client is used here without requireSuperAdmin(): the count has to be out
 *  of the caller's reach. */
export async function checkCodeOnServer(
  code: string,
  beforeCheck?: (supabase: ServerClient, challengeId: string) => Promise<string | null>,
): Promise<{ error: string } | { challengeId: string }> {
  const badCode = codeRefusal(code);
  if (badCode) return { error: badCode };

  const supabase = await createClient();
  const [{ data: claims }, { data: factors }] = await Promise.all([supabase.auth.getClaims(), supabase.auth.mfa.listFactors()]);
  const userId = claims?.claims.sub;
  const factorId = factors?.totp[0]?.id;
  if (!userId || !factorId) return { error: "Couldn't load your sign-in. Sign in again." };

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
  if (challengeError) return { error: "Couldn't check the code. Try again in a moment." };

  const admin = createAdminClient();
  const { data: wait, error: countError } = await admin.rpc("code_try", { p_user: userId, p_challenge: challenge.id });
  if (countError) return { error: "Couldn't check the code. Try again in a moment." };
  if (wait > 0) return { error: codeWaitMessage(wait, Boolean(factors?.webauthn.length)) };

  const refused = await beforeCheck?.(supabase, challenge.id);
  if (refused) return { error: refused };

  const { error } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code });
  if (error) return { error: CODE_REFUSAL };
  await admin.rpc("sign_in_try_right", { p_user: userId, p_step: "code" });
  return { challengeId: challenge.id };
}
