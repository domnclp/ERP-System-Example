import { describe, expect, it } from "vitest";
import { opensPeek, stepTo } from "./payslip-peek";

const click = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };

describe("opensPeek", () => {
  it("takes a plain click from 1024px", () => {
    expect(opensPeek(click, 1024)).toBe(true);
    expect(opensPeek(click, 1023)).toBe(false);
  });

  it("leaves modifier and middle clicks to the browser", () => {
    for (const k of ["ctrlKey", "metaKey", "shiftKey", "altKey"] as const) expect(opensPeek({ ...click, [k]: true }, 1440)).toBe(false);
    expect(opensPeek({ ...click, button: 1 }, 1440)).toBe(false);
  });
});

describe("stepTo", () => {
  const ids = ["a", "b", "c"];
  it("moves to the next or previous shown row", () => {
    expect(stepTo(ids, "b", 1)).toBe("c");
    expect(stepTo(ids, "b", -1)).toBe("a");
  });

  it("stops at the ends, and stays put when the row isn't shown", () => {
    expect(stepTo(ids, "c", 1)).toBe("c");
    expect(stepTo(ids, "a", -1)).toBe("a");
    expect(stepTo(ids, "x", 1)).toBe("x");
  });
});
