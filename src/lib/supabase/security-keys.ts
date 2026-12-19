import { keySite, type KeyError } from "@/lib/second-step";
import { createClient } from "./client";

// Security keys are Supabase's WebAuthn MFA factor (ADR 0011, ACC-2). These run in the browser:
// the key answers the browser, and Supabase Auth checks the admin's own session. Auth asks for no
// new proof before a change to the sign-in setup, so the database asks for a fresh tap (ADR 0012).

// shortcut: Supabase's server doesn't check the PIN flag, so only the browser asking for the PIN
// enforces it. Remove these overrides if Supabase starts requiring user verification itself.
const PIN = { userVerification: "required" } as const;

const site = () => ({ rpId: keySite(window.location.hostname), rpOrigins: [window.location.origin] });

/** A fresh tap that the database has tied to one change (ADR 0012). The secret never leaves this
 *  page's memory, and finishing a new key or a password needs it. */
export type FreshTap = { challengeId: string; secret: string };
export type Tapped = { tap: FreshTap; error: null } | { tap: null; error: NonNullable<KeyError> };
type Purpose = "add_key" | "remove" | "password";

/** A secret for one fresh tap or fresh code. */
export const newSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Adds a security key named `name`. Only plug-in or tap keys (cross-platform), so Windows Hello
 *  and phones aren't offered, and the key asks for its PIN. An admin who already has a second
 *  step proves it first (`prove`: a fresh tap of a key, or a fresh code); Auth clears half-added
 *  keys at every tap, so the new key comes second. `onStep` says which step the browser is
 *  waiting for. Returns the error, if any. */
export async function addSecurityKey(name: string, prove?: (() => Promise<Tapped>) | null, onStep?: (step: "existing" | "new") => void) {
  const supabase = createClient();
  let tap: FreshTap | null = null;
  if (prove) {
    onStep?.("existing");
    const tapped = await prove();
    if (!tapped.tap) return tapped.error;
    tap = tapped.tap;
  }
  onStep?.("new");
  const error = await (async (): Promise<KeyError> => {
    const { webauthn } = supabase.auth.mfa;
    const enrolled = await webauthn.enroll({ friendlyName: name });
    if (!enrolled.data) return enrolled.error;
    const factorId = enrolled.data.id;
    const made = await webauthn.challenge(
      { factorId, friendlyName: name, webauthn: site() },
      { create: { authenticatorSelection: { authenticatorAttachment: "cross-platform", ...PIN } } },
    );
    if (!made.data) return made.error;
    if (tap) {
      // Names the one key this tap may add, so no other key can take its place.
      const named = await supabase.rpc("name_new_key", {
        p_challenge_id: tap.challengeId,
        p_secret: tap.secret,
        p_factor_id: factorId,
        p_credential_id: made.data.webauthn.credential_response.id,
      });
      if (named.error) return named.error;
    }
    const verified = await webauthn.verify({ factorId, challengeId: made.data.challengeId, webauthn: { ...site(), ...made.data.webauthn } });
    return verified.error;
  })();
  // A cancelled prompt leaves a half-finished key behind; clear it so the name can be used again.
  if (error) await clearHalfFinishedKeys();
  return error;
}

/** The second step with a security key: the key asks for its PIN. `beforeCheck` runs once the
 *  key has answered and before Supabase checks the answer. Returns the error, if any. */
export async function signInWithSecurityKey(factorId: string, beforeCheck?: (challengeId: string) => Promise<KeyError>): Promise<KeyError> {
  const { webauthn } = createClient().auth.mfa;
  const challenge = await webauthn.challenge({ factorId, webauthn: site() }, { request: PIN });
  if (!challenge.data) return challenge.error;
  const { data } = challenge;
  const refused = await beforeCheck?.(data.challengeId);
  if (refused) return refused;
  const { error } = await webauthn.verify({
    factorId,
    challengeId: data.challengeId,
    webauthn: { ...site(), type: data.webauthn.type, credential_response: data.webauthn.credential_response },
  });
  return error;
}

/** A fresh tap of a key the admin already has, tied to one change before Supabase checks it:
 *  a new key, removing the key or code `factorId`, or a new password (ADR 0012). */
export async function freshTap(keyId: string, purpose: Purpose, factorId?: string): Promise<Tapped> {
  const secret = newSecret();
  let challengeId = "";
  const error = await signInWithSecurityKey(keyId, async (id) => {
    challengeId = id;
    const { error } = await createClient().rpc("start_fresh_tap", { p_challenge_id: id, p_purpose: purpose, p_secret: secret, p_factor_id: factorId });
    return error;
  });
  return error ? { tap: null, error } : { tap: { challengeId, secret }, error: null };
}

/** How many verified second steps (keys and codes) the admin has now, read fresh so another tab's
 *  change counts. Null when it can't be read. */
export async function countSecondSteps() {
  const { data, error } = await createClient().auth.mfa.listFactors();
  return error ? null : data.webauthn.length + data.totp.length;
}

async function clearHalfFinishedKeys() {
  const supabase = createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  for (const factor of data?.all ?? []) {
    if (factor.factor_type === "webauthn" && factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
}
