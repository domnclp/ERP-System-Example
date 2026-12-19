// An admin's own password (ACC-2, ADR 0011): optional, always followed by the second step.

export const MIN_PASSWORD_LENGTH = 15;

export const PASSWORD_HINT = `Use at least ${MIN_PASSWORD_LENGTH} characters. Three or four random words make a strong password.`;

export type PasswordRating = "weak" | "fair" | "good" | "strong";

export type PasswordVerdict = {
  rating: PasswordRating;
  canSave: boolean;
  /** Why it can't be saved yet; null when it can, or when nothing is typed. */
  reason: string | null;
};

export type PasswordChecker = (password: string, admin: { name: string; email: string }) => PasswordVerdict;

// zxcvbn-ts scores 0 to 4; 4 needs about 10^10 guesses.
const RATINGS: PasswordRating[] = ["weak", "weak", "fair", "good", "strong"];

/** Loads zxcvbn-ts and its English dictionaries. They're imported here, on call, so only the page
 *  that calls this (Your account) downloads them. The browser runs it as the admin types, and
 *  savePassword runs it again on the server, which is the check that counts. */
export async function loadPasswordChecker(): Promise<PasswordChecker> {
  const [{ ZxcvbnFactory }, common, en] = await Promise.all([
    import("@zxcvbn-ts/core"),
    import("@zxcvbn-ts/language-common"),
    import("@zxcvbn-ts/language-en"),
  ]);
  const zxcvbn = new ZxcvbnFactory({
    translations: en.translations,
    graphs: common.adjacencyGraphs,
    dictionary: { ...common.dictionary, ...en.dictionary },
  });

  return (password, admin) => {
    if (!password) return { rating: "weak", canSave: false, reason: null };
    const result = zxcvbn.check(password, personalWords(admin));
    const rating = RATINGS[result.score];
    if (password.length < MIN_PASSWORD_LENGTH) {
      return { rating, canSave: false, reason: `Too short: ${password.length} of ${MIN_PASSWORD_LENGTH} characters.` };
    }
    if (rating !== "strong") {
      const warning = result.feedback.warning;
      const reason =
        warning === en.translations.warnings.userInputs
          ? "Don't use your name or email. Choose random words."
          : (warning ?? "It's still easy to guess. Add another random word.");
      return { rating, canSave: false, reason };
    }
    return { rating, canSave: true, reason: null };
  };
}

// The admin's name and email, whole and in pieces, so a password built from them rates weak.
function personalWords({ name, email }: { name: string; email: string }) {
  const words = [name, email, email.split("@")[0], ...`${name} ${email}`.split(/[^\p{L}\p{N}]+/u)];
  return [...new Set(words.map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 3))];
}

type AuthError = { code?: string | null } | null | undefined;

export const LEAKED_PASSWORD = "This password has appeared in a data leak elsewhere. Choose a different one.";

/** What to tell the admin when signing in with a password fails. One message covers a wrong email,
 *  a wrong password and an account with no password, so the page doesn't say which emails exist. */
export function passwordSignInMessage(error: AuthError): string {
  if (error?.code === "over_request_rate_limit") return "Too many tries. Wait a few minutes, then try again.";
  // The cloud switches password sign-in on in ticket 05; until then Supabase refuses every password.
  if (error?.code === "email_provider_disabled") return "Password sign-in isn't switched on yet. Sign in with Google.";
  return "That email and password don't match. Sign in with Google, then set a password on Your account.";
}

/** What to tell the admin while the account's password waits after wrong passwords (ACC-2).
 *  It shows only for an account that has a password. */
export function passwordWaitMessage(wait: number): string {
  return `Too many wrong passwords. Wait ${wait} ${wait === 1 ? "minute" : "minutes"}, then try again, or sign in with Google.`;
}
