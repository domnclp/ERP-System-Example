import { describe, expect, it } from "vitest";
import { HELP, headings, placeOf, searchHelp, visibleChapters, type HelpChapter } from "./help";

const page = (slug: string) => ({ slug, title: slug, summary: "", sections: [{ id: "a", heading: "A" }] });
const LIST: HelpChapter[] = [
  { slug: "payroll", title: "Payroll", module: "payroll", pages: [page("one"), page("two")] },
  { slug: "employees", title: "Employees", module: "employees", pages: [page("three")] },
];

describe("visibleChapters", () => {
  it("shows a chapter only with its module's view permission", () => {
    const payrollOnly = visibleChapters((m, a) => m === "payroll" && a === "view", LIST);
    expect(payrollOnly.map((c) => c.slug)).toEqual(["payroll"]);
    expect(visibleChapters(() => false, LIST)).toEqual([]);
    expect(visibleChapters((m, a) => m === "payroll" && a === "edit", LIST)).toEqual([]);
  });
});

describe("placeOf", () => {
  it("gives Previous and Next across chapters", () => {
    const first = placeOf("payroll", "one", LIST)!;
    expect(first.previous).toBeNull();
    expect(first.next?.page.slug).toBe("two");
    const last = placeOf("payroll", "two", LIST)!;
    expect(last.next?.chapter.slug).toBe("employees");
    expect(placeOf("employees", "three", LIST)!.next).toBeNull();
  });

  it("is null for a page that isn't listed", () => {
    expect(placeOf("payroll", "nope", LIST)).toBeNull();
  });
});

describe("searchHelp", () => {
  const SEARCH: HelpChapter[] = [
    {
      slug: "payroll",
      title: "Payroll",
      module: "payroll",
      pages: [
        {
          slug: "deductions",
          title: "Deductions",
          summary: "",
          sections: [
            { id: "split", heading: "Which cutoff takes what", words: ["philhealth", "sss"] },
            { id: "philhealth", heading: "PhilHealth" },
          ],
        },
        { slug: "holidays", title: "Holidays", summary: "", sections: [{ id: "cases", heading: "Special cases", words: ["absent before holiday"] }] },
      ],
    },
    { slug: "employees", title: "Employees", module: "employees", pages: [{ slug: "add", title: "Add PhilHealth numbers", summary: "", sections: [] }] },
  ];

  it("matches titles, headings and search words, ignoring case and extra spaces", () => {
    expect(searchHelp("  HOLIDAYS ", SEARCH).map((r) => r.page.slug)).toEqual(["holidays"]);
    const [hit] = searchHelp("absent   before", SEARCH);
    expect(hit.hits.map((h) => h.section?.id)).toEqual(["cases"]);
  });

  it("ranks headings above search words and groups by page", () => {
    const results = searchHelp("philhealth", SEARCH.slice(0, 1));
    expect(results).toHaveLength(1);
    expect(results[0].hits.map((h) => [h.section?.id, h.score])).toEqual([["philhealth", 2], ["split", 1]]);
  });

  it("puts a page with a heading match before one with only search words", () => {
    const list: HelpChapter[] = [{ ...SEARCH[0], pages: [SEARCH[0].pages[1], { ...SEARCH[0].pages[0], title: "Tax" }] }];
    expect(searchHelp("holiday", list).map((r) => r.page.slug)).toEqual(["holidays"]);
    expect(searchHelp("sss", [{ ...SEARCH[0], pages: [{ ...SEARCH[0].pages[1], title: "SSS" }, SEARCH[0].pages[0]] }])[0].hits[0].score).toBe(2);
  });

  it("returns nothing for an empty query", () => {
    expect(searchHelp("   ", SEARCH)).toEqual([]);
  });

  it("never searches a chapter the admin can't see", () => {
    const seen = visibleChapters((m) => m === "payroll", SEARCH);
    expect(searchHelp("philhealth", seen).map((r) => r.chapter.slug)).toEqual(["payroll"]);
  });
});

describe("the Help list", () => {
  it("has unique chapter and page slugs and section ids, so links can't break", () => {
    expect(new Set(HELP.map((c) => c.slug)).size).toBe(HELP.length);
    for (const c of HELP) {
      expect(new Set(c.pages.map((p) => p.slug)).size).toBe(c.pages.length);
      for (const p of c.pages) expect(new Set(p.sections.map((s) => s.id)).size).toBe(p.sections.length);
    }
  });

  it("finds a heading by id and refuses a wrong one", () => {
    const h = headings("payroll", "introduction");
    expect(h("pay-cycle")).toBe("Each cutoff runs through the approval workflow");
    expect(() => h("nope")).toThrow();
  });

  it("shows the Itinerary chapter, with its three pages, only with Itinerary View", () => {
    const itinerary = HELP.find((c) => c.slug === "itinerary")!;
    expect(itinerary.pages.map((p) => p.slug)).toEqual(["make-an-itinerary", "put-stops-in-order", "print-it"]);
    expect(visibleChapters((m, a) => m === "itinerary" && a === "view").map((c) => c.slug)).toEqual(["itinerary"]);
    expect(visibleChapters((m, a) => m === "itinerary" && a === "edit").map((c) => c.slug)).toEqual([]);
    expect(visibleChapters((m, a) => m === "payroll" && a === "view").map((c) => c.slug)).toEqual(["payroll"]);
  });

  it("shows the Employees chapter, with the certificate of employment, to Employees View without Payroll View", () => {
    expect(visibleChapters((m, a) => m === "employees" && a === "view").map((c) => c.slug)).toEqual(["employees"]);
    expect(placeOf("employees", "certificate-of-employment")?.page.title).toBe("Certificate of employment");
  });
});
