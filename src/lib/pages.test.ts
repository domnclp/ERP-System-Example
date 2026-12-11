import { describe, expect, it } from "vitest";
import { pageNumbers } from "./pages";

describe("pageNumbers", () => {
  it("shows one page", () => expect(pageNumbers(1, 1)).toEqual([1]));
  it("fills a gap of one page", () => expect(pageNumbers(1, 4)).toEqual([1, 2, 3, 4]));
  it("leaves longer gaps for …", () => expect(pageNumbers(5, 10)).toEqual([1, 4, 5, 6, 10]));
  it("keeps the ends near the last page", () => expect(pageNumbers(10, 10)).toEqual([1, 9, 10]));
});
