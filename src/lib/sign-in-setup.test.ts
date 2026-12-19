import { describe, expect, it } from "vitest";
import { hasSecondStep, signInSetupLabel, signInSetupParts, signInStatus, type SignInSetup } from "./sign-in-setup";

const ready: SignInSetup = {
  hasPassword: true,
  securityKeys: 2,
  hasAuthenticatorCode: true,
  lastSignIn: "2026-12-01T01:00:00+00:00",
  signInBlocked: false,
};

describe("signInStatus (ACC-9)", () => {
  it("says sign-in is blocked first, whatever else is set", () => {
    expect(signInStatus({ ...ready, signInBlocked: true })).toBe("Sign-in blocked");
    expect(signInStatus({ ...ready, signInBlocked: true, lastSignIn: null })).toBe("Sign-in blocked");
  });

  it("says who hasn't signed in yet, even with a second step set up", () => {
    expect(signInStatus({ ...ready, lastSignIn: null })).toBe("Hasn't signed in yet");
  });

  it("needs second-step setup with no security key and no authenticator code", () => {
    expect(signInStatus({ ...ready, securityKeys: 0, hasAuthenticatorCode: false })).toBe("Needs second-step setup");
    expect(signInStatus({ ...ready, hasPassword: false, securityKeys: 0, hasAuthenticatorCode: false })).toBe("Needs second-step setup");
  });

  it("is active with a security key, an authenticator code, or both", () => {
    expect(signInStatus(ready)).toBe("Active");
    expect(signInStatus({ ...ready, securityKeys: 1, hasAuthenticatorCode: false })).toBe("Active");
    expect(signInStatus({ ...ready, securityKeys: 0, hasAuthenticatorCode: true })).toBe("Active");
  });
});

describe("signInSetupParts (ACC-9)", () => {
  it("names the password, the number of security keys and the authenticator code", () => {
    expect(signInSetupParts(ready)).toEqual({ password: "Password set", keys: "2 security keys", code: "Authenticator code still on" });
  });

  it("says one security key in the singular", () => {
    expect(signInSetupParts({ ...ready, securityKeys: 1 }).keys).toBe("1 security key");
  });

  it("says what's missing: no password, no security keys, no authenticator code", () => {
    expect(signInSetupParts({ ...ready, hasPassword: false, securityKeys: 0, hasAuthenticatorCode: false }))
      .toEqual({ password: "No password", keys: "No security keys", code: "No authenticator code" });
  });
});

describe("signInSetupLabel (ACC-9)", () => {
  it("reads the whole setup as one sentence", () => {
    expect(signInSetupLabel(ready)).toBe("Password set, 2 security keys, authenticator code still on");
    expect(signInSetupLabel({ ...ready, securityKeys: 0, hasAuthenticatorCode: false })).toBe("Password set, no security keys, no authenticator code");
    expect(signInSetupLabel({ ...ready, hasPassword: false, securityKeys: 1, hasAuthenticatorCode: false }))
      .toBe("No password, 1 security key, no authenticator code");
  });

  it("says nothing is set up when no method is", () => {
    expect(signInSetupLabel({ ...ready, hasPassword: false, securityKeys: 0, hasAuthenticatorCode: false })).toBe("Nothing set up");
  });
});

describe("hasSecondStep", () => {
  it("counts a security key or an authenticator code, not a password", () => {
    expect(hasSecondStep({ ...ready, securityKeys: 1, hasAuthenticatorCode: false })).toBe(true);
    expect(hasSecondStep({ ...ready, securityKeys: 0, hasAuthenticatorCode: true })).toBe(true);
    expect(hasSecondStep({ ...ready, securityKeys: 0, hasAuthenticatorCode: false })).toBe(false);
  });
});
