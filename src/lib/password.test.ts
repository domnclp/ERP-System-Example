import { beforeAll, describe, expect, it } from "vitest";
import { loadPasswordChecker, passwordSignInMessage, type PasswordChecker, passwordWaitMessage } from "./password";

const admin = { name: "Maria Santos", email: "maria.santos@company.test" };
let check: PasswordChecker;

beforeAll(async () => {
  check = await loadPasswordChecker();
});

describe("the password rule (ACC-2)", () => {
  it("refuses 14 characters, however random", () => {
    const verdict = check("kV9#qL2!xR7@mZ", admin);
    expect(verdict.canSave).toBe(false);
    expect(verdict.reason).toBe("Too short: 14 of 15 characters.");
  });

  it("accepts 15 characters that rate strong", () => {
    expect(check("kV9#qL2!xR7@mZ4", admin)).toEqual({ rating: "strong", canSave: true, reason: null });
  });

  it("accepts three or four random words", () => {
    expect(check("ladle orbit cactus mural", admin).canSave).toBe(true);
  });

  it("refuses a long repeated phrase", () => {
    const verdict = check("abcabcabcabcabcabc", admin);
    expect(verdict.canSave).toBe(false);
    expect(verdict.rating).not.toBe("strong");
    expect(verdict.reason).toBeTruthy();
  });

  it("refuses a long common phrase", () => {
    expect(check("password1234567", admin).canSave).toBe(false);
  });

  it("refuses a password built from the admin's own name or email", () => {
    expect(check("mariasantos2026!", admin)).toMatchObject({ canSave: false, reason: "Don't use your name or email. Choose random words." });
    expect(check("maria.santos@company.test", admin).canSave).toBe(false);
  });

  it("gives no reason while the field is empty", () => {
    expect(check("", admin)).toEqual({ rating: "weak", canSave: false, reason: null });
  });
});

describe("passwordSignInMessage", () => {
  it("uses one message for a wrong email, a wrong password or no password", () => {
    expect(passwordSignInMessage({ code: "invalid_credentials" })).toMatch(/Sign in with Google, then set a password on Your account/);
  });

  it("says when password sign-in is switched off", () => {
    expect(passwordSignInMessage({ code: "email_provider_disabled" })).toMatch(/isn't switched on yet/);
  });

  it("asks to wait after too many tries", () => {
    expect(passwordSignInMessage({ code: "over_request_rate_limit" })).toMatch(/Too many tries/);
  });
});

describe("passwordWaitMessage", () => {
  it("says how long to wait and that Google still works", () => {
    expect(passwordWaitMessage(1)).toBe("Too many wrong passwords. Wait 1 minute, then try again, or sign in with Google.");
    expect(passwordWaitMessage(15)).toMatch(/Wait 15 minutes,/);
  });
});
