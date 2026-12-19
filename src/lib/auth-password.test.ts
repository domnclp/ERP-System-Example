import { describe, expect, it } from "vitest";
import { authPassword } from "./auth-password";

describe("authPassword", () => {
  it("mixes the password with the server's secret (HMAC-SHA256, hex)", () => {
    // RFC 4231, test case 2.
    expect(authPassword("what do ya want for nothing?", "Jefe")).toBe(
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    );
  });

  it("gives another secret another password", () => {
    expect(authPassword("four random words here", "a")).not.toBe(authPassword("four random words here", "b"));
  });
});
