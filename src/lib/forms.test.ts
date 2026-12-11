import { describe, expect, it } from "vitest";
import { differsFromSaved } from "./forms";

function form(entries: [string, string][]) {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
}

describe("differsFromSaved", () => {
  const saved = { workStart: "08:00", graceMinutes: "5", restDays: "0,6" };

  it("is false when every field matches", () => {
    expect(differsFromSaved(form([["workStart", "08:00"], ["graceMinutes", "5"], ["restDays", "0"], ["restDays", "6"]]), saved)).toBe(false);
  });

  it("is true when a field changes", () => {
    expect(differsFromSaved(form([["workStart", "08:30"], ["graceMinutes", "5"], ["restDays", "0"], ["restDays", "6"]]), saved)).toBe(true);
  });

  it("is true when a checkbox is unticked", () => {
    expect(differsFromSaved(form([["workStart", "08:00"], ["graceMinutes", "5"], ["restDays", "0"]]), saved)).toBe(true);
  });

  it("treats a missing field as blank", () => {
    expect(differsFromSaved(form([]), { note: "" })).toBe(false);
  });
});
