// One account's sign-in setup, from the database's sign_in_setup() (ACC-9).
export type SignInSetup = {
  hasPassword: boolean;
  securityKeys: number;
  hasAuthenticatorCode: boolean;
  lastSignIn: string | null;
  signInBlocked: boolean;
};

// The Admins page's sign-in label: a security key or an authenticator code counts as the second step.
export function signInStatus(s: SignInSetup) {
  if (s.signInBlocked) return "Sign-in blocked";
  if (!s.lastSignIn) return "Hasn't signed in yet";
  return s.securityKeys > 0 || s.hasAuthenticatorCode ? "Active" : "Needs second-step setup";
}

/** Each sign-in label's colour: navy for Active, amber for a look, red when blocked. */
export const SIGN_IN_TONES = {
  Active: "navy",
  "Needs second-step setup": "amber",
  "Hasn't signed in yet": "amber",
  "Sign-in blocked": "red",
} as const;

export const hasSecondStep = (s: SignInSetup) => s.securityKeys > 0 || s.hasAuthenticatorCode;

// The three sign-in methods in words, in the marks' order: each mark's tooltip (ACC-9).
export function signInSetupParts(s: SignInSetup) {
  return {
    password: s.hasPassword ? "Password set" : "No password",
    keys: s.securityKeys === 0 ? "No security keys" : `${s.securityKeys} security key${s.securityKeys === 1 ? "" : "s"}`,
    code: s.hasAuthenticatorCode ? "Authenticator code still on" : "No authenticator code",
  };
}

// The whole setup as one sentence, for screen readers: the marks cell's label.
export function signInSetupLabel(s: SignInSetup) {
  if (!s.hasPassword && !s.securityKeys && !s.hasAuthenticatorCode) return "Nothing set up";
  const { password, keys, code } = signInSetupParts(s);
  return [password, keys.toLowerCase(), code.toLowerCase()].join(", ");
}
