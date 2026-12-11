import { describe, expect, it } from "vitest";
import { PAGE_SIZE, selectAll } from "./select-all";

// A fake table that, like Supabase, returns at most PAGE_SIZE rows per request.
function table(size: number) {
  const rows = Array.from({ length: size }, (_, i) => i);
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: rows.slice(from, Math.min(to + 1, from + PAGE_SIZE)), error: null };
  };
  return { page, calls };
}

describe("selectAll", () => {
  it("reads past the row cap: a cutoff of 120 employees", async () => {
    const { page, calls } = table(1_680);
    const { data } = await selectAll(page);
    expect(data).toHaveLength(1_680);
    expect(new Set(data).size).toBe(1_680);
    expect(calls).toEqual([[0, 999], [1000, 1999]]);
  });

  it("stops after one request when everything fits", async () => {
    const { page, calls } = table(9);
    expect((await selectAll(page)).data).toHaveLength(9);
    expect(calls).toHaveLength(1);
  });

  it("asks once more when the rows fill the last page exactly", async () => {
    const { page, calls } = table(2_000);
    expect((await selectAll(page)).data).toHaveLength(2_000);
    expect(calls).toHaveLength(3);
  });

  it("stops at the first error and returns it", async () => {
    let n = 0;
    const page = async () => (n++ === 0 ? { data: Array(PAGE_SIZE).fill(0), error: null } : { data: null, error: "boom" });
    const r = await selectAll(page);
    expect(r.error).toBe("boom");
    expect(r.data).toHaveLength(PAGE_SIZE);
  });
});
