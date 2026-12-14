import { describe, expect, it } from "vitest";
import { peso } from "./money";
import { alphalistCard, annexFCard, certificateCard, filingCard, remittanceCard, thirteenthMonthCard, type AlphalistFacts, type CutoffFact, type RemittanceFacts } from "./report-cards";

const APPROVED: CutoffFact = { id: "c2", approved: true, approvedAt: "2027-02-03T02:00:00Z" };
const OPEN: CutoffFact = { id: "c2", approved: false, approvedAt: null };
const ticks = (c: { steps: { done: boolean }[] }) => c.steps.map((s) => s.done);
const lates = (c: { steps: { late: boolean }[] }) => c.steps.map((s) => s.late);

const sss = (more: Partial<RemittanceFacts> = {}) =>
  remittanceCard({
    agency: "sss",
    month: "2027-01-01",
    today: "2027-02-10",
    due: "2027-02-28",
    secondCutoff: APPROVED,
    employees: 120,
    employeeShare: peso("51200"),
    employerShare: peso("102400"),
    missingIds: 0,
    downloads: [],
    recorded: null,
    canExport: true,
    ...more,
  });

describe("remittanceCard", () => {
  it("says Not approved yet before the second cutoff is approved, with no amount before any payslip", () => {
    const card = sss({ secondCutoff: OPEN, employees: 0 });
    expect(card.status).toEqual({ label: "Not approved yet", tone: "grey" });
    expect(card.figures.map((f) => f.amount)).toEqual([null, null]);
    expect(ticks(card)).toEqual([false, false, false, false]);
    expect(card.steps[0]!.href).toBe("/payroll/cutoffs/c2");
    expect(card.steps[0]!.note).toBe("Reports count approved payrolls only.");
  });

  it("ticks approval and IDs, and stays due until the list or file is downloaded and the remittance recorded", () => {
    const card = sss();
    expect(card.title).toBe("SSS");
    expect(card.figures.map((f) => [f.label, f.amount!.toFixed(2)])).toEqual([["Employee share", "51200.00"], ["Employer share", "102400.00"]]);
    expect(card.status).toEqual({ label: "Due February 28, 2027", tone: "grey" });
    expect(card.steps.map((s) => s.label)).toEqual(["Approve January's second cutoff", "Check every employee's SSS number", "Download the SSS list or file", "Record the remittance"]);
    expect(ticks(card)).toEqual([true, true, false, false]);
    expect(card.steps.map((s) => s.note)).toEqual(["Approved Feb 3", "All 120 have one", "Upload it on SSS's site, then pay.", "Enter the date paid and the SSS PRN."]);
    expect(card.steps.map((s) => s.action)).toEqual(["Open the cutoff", "See who", "Download", "Record remittance"]);
  });

  it("leaves the IDs step unticked while an employee has no ID number", () => {
    const card = sss({ agency: "philhealth", missingIds: 1 });
    expect(card.steps[1]).toMatchObject({ label: "Add the missing PhilHealth number for 1 employee", done: false });
    expect(card.steps[1]!.note).toBe("Add them on each employee's page.");
    expect(card.steps[3]!.note).toBe("Enter the date paid and the receipt number.");
  });

  it("ticks the download only for a download made after the approval", () => {
    const before = sss({ downloads: [{ by: "Ana", at: "2027-02-01T02:00:00Z" }] });
    expect(ticks(before)[2]).toBe(false);
    const after = sss({ downloads: [{ by: "Ana", at: "2027-02-01T02:00:00Z" }, { by: "Ben", at: "2027-02-04T02:00:00Z" }] });
    expect(ticks(after)[2]).toBe(true);
    expect(after.steps[2]!.note).toBe("Feb 4 · Ben");
  });

  it("turns amber within 7 days, then late with the record step red", () => {
    expect(sss({ today: "2027-02-21" }).status).toEqual({ label: "Due February 28, 2027", tone: "amber" });
    const late = sss({ today: "2027-03-01" });
    expect(late.status).toEqual({ label: "Late · was due February 28, 2027", tone: "red" });
    expect(late.late).toBe(true);
    expect(lates(late)).toEqual([false, false, false, true]);
  });

  it("says Remitted once recorded, every step ticked", () => {
    const card = sss({ today: "2027-03-05", recorded: { paidOn: "2027-02-27", referenceNo: "PRN-1" }, downloads: [{ by: "Ana", at: "2027-02-05T00:00:00Z" }] });
    expect(card.status).toEqual({ label: "Remitted February 27, 2027", tone: "green" });
    expect(card.late).toBe(false);
    expect(ticks(card)).toEqual([true, true, true, true]);
    expect(card.steps[3]!.note).toBe("Remitted Feb 27 · PRN-1");
  });

  it("drops the download step without Payroll Export", () => {
    const card = sss({ canExport: false });
    expect(card.steps.map((s) => s.label)).not.toContain("Download the SSS list or file");
    expect(card.steps).toHaveLength(3);
  });

});

describe("filingCard", () => {
  const facts = { month: "2027-01-01", today: "2027-02-05", due: "2027-02-10", secondCutoff: APPROVED, employees: 120, withheld: peso("42000"), downloads: [], recorded: null, canExport: true };

  it("says Not approved yet before the second cutoff", () => {
    const card = filingCard({ ...facts, secondCutoff: null, employees: 0 });
    expect(card.status.label).toBe("Not approved yet");
    expect(card.figures).toEqual([{ label: "Tax withheld", amount: null }]);
    expect(card.steps[0]!.href).toBe("/payroll");
    expect(ticks(card)).toEqual([false, false, false]);
    expect(card.steps[0]!.note).toBe("Reports count approved payrolls only.");
  });

  it("has the approval, download and filing steps, late in red after the due date", () => {
    const card = filingCard({ ...facts, today: "2027-02-11" });
    expect(card.figures[0]!.amount!.toFixed(2)).toBe("42000.00");
    expect(card.steps.map((s) => s.label)).toEqual(["Approve January's second cutoff", "Download the figures", "Record the filing"]);
    expect(card.steps.map((s) => s.href)).toEqual(["/payroll/cutoffs/c2", "/payroll/reports/remittances?month=2027-01&agency=bir", "/payroll/reports/remittances?month=2027-01&agency=bir"]);
    expect(card.href).toBe("/payroll/reports/remittances?month=2027-01&agency=bir");
    expect(card.status).toEqual({ label: "Late · was due February 10, 2027", tone: "red" });
    expect(lates(card)).toEqual([false, false, true]);
    expect(card.steps.map((s) => s.note)).toEqual(["Approved Feb 3", "Type them into eBIRForms or eFPS.", "Enter the date filed and the eFPS or eBIRForms reference number."]);
  });

  it("ticks the download only once made after the approval", () => {
    const before = filingCard({ ...facts, downloads: [{ by: "Lorna", at: "2027-02-01T00:00:00Z" }] });
    expect(ticks(before)).toEqual([true, false, false]);
    const after = filingCard({ ...facts, downloads: [{ by: "Lorna", at: "2027-02-04T03:00:00Z" }] });
    expect(ticks(after)).toEqual([true, true, false]);
    expect(after.steps[1]!.note).toBe("Feb 4 · Lorna");
  });

  it("drops the download step without Payroll Export", () => {
    expect(filingCard({ ...facts, canExport: false }).steps.map((s) => s.label)).toEqual(["Approve January's second cutoff", "Record the filing"]);
  });

  it("says Filed once recorded", () => {
    const card = filingCard({ ...facts, recorded: { paidOn: "2027-02-09", referenceNo: "EF-7" } });
    expect(card.status).toEqual({ label: "Filed February 9, 2027", tone: "green" });
    expect(ticks(card)).toEqual([true, false, true]);
    expect(card.steps[2]!.note).toBe("Filed Feb 9 · EF-7");
  });
});

describe("thirteenthMonthCard", () => {
  const decFirst: CutoffFact = { id: "d1", approved: true, approvedAt: "2026-12-16T02:00:00Z" };
  const facts = { year: 2026, today: "2026-12-18", decemberFirst: decFirst, employees: 100, amount: peso("2100000"), paidOn: null, downloads: [], canExport: true };

  it("says Not approved yet before December 1–15 is approved", () => {
    const card = thirteenthMonthCard({ ...facts, decemberFirst: null, today: "2026-11-20" });
    expect(card.status.label).toBe("Not approved yet");
    expect(card.steps.at(-1)!.note).toBe("Pay it by December 24.");
  });

  it("is due December 24, amber within 7 days, late after", () => {
    expect(thirteenthMonthCard(facts).status).toEqual({ label: "Due December 24, 2026", tone: "amber" });
    const late = thirteenthMonthCard({ ...facts, today: "2026-12-25" });
    expect(late.status.tone).toBe("red");
    expect(lates(late)).toEqual([false, false, true]);
  });

  it("ticks the download and payment, and drops the download step without Payroll Export", () => {
    const paid = thirteenthMonthCard({ ...facts, paidOn: "2026-12-20", downloads: [{ by: "Ana", at: "2026-12-17T00:00:00Z" }] });
    expect(paid.status).toEqual({ label: "Paid December 20, 2026", tone: "green" });
    expect(ticks(paid)).toEqual([true, true, true]);
    expect(thirteenthMonthCard({ ...facts, canExport: false }).steps.map((s) => s.label)).toEqual(["Approve December 1–15", "Pay the 13th month"]);
  });
});

describe("certificateCard", () => {
  const decSecond: CutoffFact = { id: "d2", approved: true, approvedAt: "2027-01-05T02:00:00Z" };
  const facts = { year: 2026, today: "2027-01-10", decemberSecond: decSecond, employees: 100, withheld: peso("500000"), missingTins: 2, downloads: [], canExport: true };

  it("flags missing TINs and is due January 31", () => {
    const card = certificateCard(facts);
    expect(card.status).toEqual({ label: "Due January 31, 2027", tone: "grey" });
    expect(card.steps[1]).toMatchObject({ label: "Add the missing TIN for 2 employees", done: false });
    expect(card.steps.map((s) => s.note)).toEqual(["Approved Jan 5", "Add them on each employee's page.", "Give each employee their copy by January 31."]);
  });

  it("is late with the download step red, then done once the BIR 2316 forms are downloaded", () => {
    const late = certificateCard({ ...facts, today: "2027-02-01" });
    expect(late.status.label).toBe("Late · was due January 31, 2027");
    expect(lates(late)).toEqual([false, false, true]);
    const done = certificateCard({ ...facts, missingTins: 0, today: "2027-02-01", downloads: [{ by: "Ana", at: "2027-01-20T17:00:00Z" }] });
    expect(done.status).toEqual({ label: "Downloaded January 21, 2027", tone: "green" });
    expect(ticks(done)).toEqual([true, true, true]);
  });

  it("says Not approved yet before December 16–31, and drops the download without Payroll Export", () => {
    expect(certificateCard({ ...facts, decemberSecond: null }).status.label).toBe("Not approved yet");
    expect(certificateCard({ ...facts, canExport: false }).steps).toHaveLength(2);
  });
});

describe("alphalistCard", () => {
  const decSecond: CutoffFact = { id: "d2", approved: true, approvedAt: "2027-01-05T02:00:00Z" };
  const card = (more: Partial<AlphalistFacts> = {}) =>
    alphalistCard({ year: 2026, today: "2027-01-10", decemberSecond: decSecond, employees: 120, missingTins: 0, downloads: [], canExport: true, ...more });

  it("waits for December 16–31, then is due January 31", () => {
    const open = card({ decemberSecond: null, today: "2026-12-20" });
    expect(open.status.label).toBe("Not approved yet");
    expect(ticks(open)).toEqual([false, true, false]);
    expect(card().status.label).toBe("Due January 31, 2027");
    expect(card().href).toBe("/payroll/reports/year-end?year=2026&report=alphalist");
  });

  it("ticks the download made after approval and says Downloaded", () => {
    const before = card({ downloads: [{ by: "Ana", at: "2027-01-04T02:00:00Z" }] });
    expect(ticks(before)).toEqual([true, true, false]);
    const after = card({ downloads: [{ by: "Ana", at: "2027-01-06T02:00:00Z" }] });
    expect(ticks(after)).toEqual([true, true, true]);
    expect(after.status).toEqual({ label: "Downloaded January 6, 2027", tone: "green" });
    expect(after.steps[2]!.note).toBe("Jan 6 · Ana");
  });

  it("turns late after January 31 with no download, and drops the download step without Payroll Export", () => {
    const late = card({ today: "2027-02-01" });
    expect(late.late).toBe(true);
    expect(lates(late)).toEqual([false, false, true]);
    expect(card({ canExport: false }).steps.map((s) => s.label)).toEqual(["Approve December 16–31", "Check every employee's TIN"]);
  });

  it("calls out employees with no TIN", () => {
    expect(card({ missingTins: 2 }).steps[1]).toMatchObject({ label: "Add the missing TIN for 2 employees", done: false });
  });
});

describe("annexFCard", () => {
  const decSecond: CutoffFact = { id: "d2", approved: true, approvedAt: "2027-01-05T02:00:00Z" };
  const facts = { year: 2026, today: "2027-01-10", decemberSecond: decSecond, employees: 100, qualified: 96, missingTins: 1, downloads: [], canExport: true };

  it("says how many qualify and flags a missing TIN", () => {
    const card = annexFCard(facts);
    expect(card.status).toEqual({ label: "Due February 28, 2027", tone: "grey" });
    expect(card.href).toBe("/payroll/reports/year-end?year=2026&report=annex-f");
    expect(card.steps.map((s) => s.label)).toEqual(["Approve December 16–31", "Add the missing TIN for 1 employee", "Download Annex F"]);
    expect(ticks(card)).toEqual([true, false, false]);
    expect(card.steps[2]!.note).toBe("96 of 100 employees qualify. Send it with the 2316 copies.");
  });

  it("is due February 29 in a leap year, and late with the download step red after it", () => {
    expect(annexFCard({ ...facts, year: 2027, today: "2028-01-10" }).status.label).toBe("Due February 29, 2028");
    const late = annexFCard({ ...facts, today: "2027-03-01" });
    expect(late.status.label).toBe("Late · was due February 28, 2027");
    expect(lates(late)).toEqual([false, false, true]);
  });

  it("is done once Annex F is downloaded after December 16–31 is approved", () => {
    const done = annexFCard({ ...facts, missingTins: 0, qualified: 100, downloads: [{ by: "Ana", at: "2027-01-20T17:00:00Z" }] });
    expect(done.status).toEqual({ label: "Downloaded January 21, 2027", tone: "green" });
    expect(ticks(done)).toEqual([true, true, true]);
    expect(done.steps.map((s) => s.note)).toEqual(["Approved Jan 5", "All 100 have one", "Jan 21 · Ana"]);
  });

  it("waits for December 16–31, and drops the download without Payroll Export", () => {
    const early = annexFCard({ ...facts, today: "2026-12-20", decemberSecond: null, qualified: 2, missingTins: 0 });
    expect(early.status.label).toBe("Not approved yet");
    expect(early.steps[0]!.done).toBe(false);
    expect(annexFCard({ ...facts, canExport: false }).steps).toHaveLength(2);
  });
});
