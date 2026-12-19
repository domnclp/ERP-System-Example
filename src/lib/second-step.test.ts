import { describe, expect, it } from "vitest";
import { addKeyMessage, appSetupMessage, CODE_REFUSAL, codeRefusal, codeWaitMessage, freshTapMessage, keyNameRefusal, keySignInMessage, keySite, removalRefusal } from "./second-step";

describe("keySite", () => {
  it("ties keys to the business domain, not to app.", () => {
    expect(keySite("app.example.com")).toBe("example.com");
  });

  it("stays localhost on the laptop", () => {
    expect(keySite("localhost")).toBe("localhost");
  });
});

describe("removalRefusal", () => {
  it("refuses removing the last verified second step", () => {
    expect(removalRefusal(1)).toMatch(/last second step/);
    expect(removalRefusal(0)).toMatch(/last second step/);
  });

  it("allows removing one of several", () => {
    expect(removalRefusal(2)).toBeNull();
  });
});

describe("addKeyMessage", () => {
  it("asks for another name when the name is taken", () => {
    expect(addKeyMessage({ code: "mfa_factor_name_conflict" })).toMatch(/another name/);
  });

  it("says a key already on the account can't be added again", () => {
    expect(addKeyMessage({ name: "WebAuthnError", code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" })).toMatch(/already on your account/);
  });

  it("says how to try again after a cancelled or timed-out prompt", () => {
    expect(addKeyMessage({ name: "WebAuthnError", code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY" })).toMatch(/try again.*PIN/i);
  });

  it("says when the browser can't use security keys", () => {
    expect(addKeyMessage({ name: "AuthUnknownError", message: "Browser does not support WebAuthn" })).toMatch(/can't use security keys/);
    expect(keySignInMessage({ name: "AuthUnknownError", message: "Browser does not support WebAuthn" })).toMatch(/authenticator code/);
  });

  it("falls back to a connection message", () => {
    expect(addKeyMessage({ code: "unexpected_failure" })).toMatch(/connection/);
    expect(addKeyMessage(null)).toMatch(/connection/);
  });
  it("passes on the database's own sentence when the fresh tap ran out", () => {
    const message = "Your check ran out. Start adding the key again.";
    expect(addKeyMessage({ code: "42501", message })).toBe(message);
  });

  it("says to tap a key already on the account when the first tap fails", () => {
    expect(addKeyMessage({ code: "mfa_verification_failed" })).toMatch(/already on your account first/);
  });
});

describe("freshTapMessage", () => {
  it("says how to try again after a cancelled or timed-out prompt", () => {
    expect(freshTapMessage({ name: "WebAuthnError", code: "ERROR_CEREMONY_ABORTED" }, "remove the key")).toMatch(/try again.*already on your account.*PIN/i);
  });

  it("says a key that isn't on the account didn't work", () => {
    expect(freshTapMessage({ code: "mfa_verification_failed" }, "remove the key")).toMatch(/didn't work/);
  });

  it("says to tap again when the database refused the change", () => {
    expect(freshTapMessage({ code: "unexpected_failure" }, "remove the key")).toBe("Couldn't remove the key. Try again, and tap your key when asked.");
  });

  it("passes on the database's own sentence", () => {
    expect(freshTapMessage({ code: "23514", message: "Use at least 15 characters." }, "save the password")).toBe("Use at least 15 characters.");
    expect(freshTapMessage({ code: "42501", message: "Tap your security key to save a password. Try again, and tap it when asked." }, "save the password")).toMatch(/Tap your security key/);
  });

  it("falls back to a connection message", () => {
    expect(freshTapMessage({ code: "PGRST301", message: "JWT expired" }, "save the password")).toBe("Couldn't save the password. Check your connection and try again.");
    expect(freshTapMessage(null, "remove the key")).toMatch(/connection/);
  });
});

describe("keySignInMessage", () => {
  it("says how to try again after a cancelled or timed-out prompt", () => {
    expect(keySignInMessage({ name: "WebAuthnError", code: "ERROR_CEREMONY_ABORTED" })).toMatch(/try again.*PIN/i);
  });

  it("says a key that isn't on the account didn't work", () => {
    expect(keySignInMessage({ code: "mfa_verification_failed" })).toMatch(/didn't work/);
  });

  it("falls back to a connection message", () => {
    expect(keySignInMessage({ code: "unexpected_failure" })).toMatch(/connection/);
  });
});

describe("keyNameRefusal", () => {
  it("asks for a name when it's empty or only spaces", () => {
    expect(keyNameRefusal("")).toMatch(/Enter a name/);
    expect(keyNameRefusal("   ")).toMatch(/Enter a name/);
  });

  it("accepts any other name", () => {
    expect(keyNameRefusal("Blue USB-C key")).toBeNull();
  });
});

describe("appSetupMessage", () => {
  it("says the app is switched off and to set up a security key", () => {
    expect(appSetupMessage({ code: "mfa_totp_enroll_not_enabled" })).toMatch(/switched off.*Set up a security key/);
  });

  it("falls back to try again", () => {
    expect(appSetupMessage({ code: "unexpected_failure" })).toMatch(/Try again/);
  });
});

describe("a fresh code", () => {
  it("accepts six digits only", () => {
    expect(codeRefusal("123456")).toBeNull();
    expect(codeRefusal("12345")).toMatch(/6-digit code/);
    expect(codeRefusal("12345a")).toMatch(/6-digit code/);
  });

  it("tells the admin a wrong code didn't work, for a key and for a password", () => {
    const wrong = { code: "42501", message: CODE_REFUSAL };
    expect(addKeyMessage(wrong)).toBe(CODE_REFUSAL);
    expect(freshTapMessage(wrong, "save the password")).toBe(CODE_REFUSAL);
  });
});

describe("codeWaitMessage", () => {
  it("says how long to wait after too many wrong codes", () => {
    expect(codeWaitMessage(1, false)).toBe("Too many wrong codes. Wait 1 minute, then try again.");
  });

  it("offers the security key during the wait when the admin has one", () => {
    expect(codeWaitMessage(15, true)).toBe("Too many wrong codes. Wait 15 minutes, then try again, or use your security key.");
  });
});
