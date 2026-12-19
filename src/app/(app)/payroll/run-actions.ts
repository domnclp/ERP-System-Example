"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formatPeso, peso } from "@/lib/money";
import { lastName } from "@/lib/names";
import { readData } from "@/lib/supabase/read-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { type FormResult, explainDbError, isId, typedValues } from "@/lib/forms";
import { MAX_CUTOFF_DAYS, MAX_PAY_DELAY_DAYS, reviewBlocked } from "@/lib/cutoffs";
import { toSaved } from "@/lib/payslip";
import { ENTRY_KINDS } from "@/lib/adjustment-kinds";
import { todayInManila } from "@/lib/dates";
import { retirementPay } from "@/lib/retirement-pay";
import { loadAttendanceToCheck, loadWaitingRequests } from "./data";
import { loadCutoffPayroll } from "./payslips";

// A cutoff made before the 16-day limits (PAY-3, PAY-18) can break them, and
// the database checks them again on any change, a status change included.
const KNOWN_ERRORS = {
  cutoffs_pay_day_within_16_days: `This cutoff's pay day is more than ${MAX_PAY_DELAY_DAYS} days after its period end. Change the pay day first.`,
  cutoffs_at_most_16_days: `This cutoff is longer than ${MAX_CUTOFF_DAYS} days. Change its dates first.`,
};

function refresh() {
  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
}

async function move(cutoffId: string, status: "open" | "in_review" | "locked", note: string | null, what: string): Promise<FormResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cutoffs")
    .update({ status, status_note: note })
    .eq("id", cutoffId)
    .select("id");
  if (error) return { error: explainDbError(error, what, KNOWN_ERRORS), at: Date.now() };
  if (!data?.length) return { error: `You don't have permission to ${what}.`, at: Date.now() };
  refresh();
  return { ok: "Done.", at: Date.now() };
}

// The review dialog's counts, read fresh when a run button is pressed, so an
// attendance or rate change made since the page loaded shows at once.
export async function reviewCounts(cutoffId: string) {
  if (!isId(cutoffId)) return null;
  const supabase = await createClient();
  const result = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end, pay_month, half, status")
    .eq("id", cutoffId)
    .maybeSingle();
  const cutoff = readData(result);
  if (!cutoff) return null;
  const [payroll, attendance, waiting] = await Promise.all([
    loadCutoffPayroll(cutoff), loadAttendanceToCheck(cutoff), loadWaitingRequests(cutoffId),
  ]);
  return {
    net: formatPeso(payroll?.summary.net ?? peso(0)),
    headcount: payroll?.summary.payslipCount ?? 0,
    warned: payroll?.summary.needsALook ?? 0,
    attendance,
    requestsWaiting: waiting.total,
  };
}

export async function sendForReview(cutoffId: string): Promise<FormResult> {
  if (!isId(cutoffId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const counts = await reviewCounts(cutoffId);
  if (counts && reviewBlocked(counts)) {
    return { error: "Check the attendance and decide the waiting requests first.", at: Date.now() };
  }
  const r = await move(cutoffId, "in_review", null, "send this cutoff for review");
  return r.ok ? { ...r, ok: "Sent for review. Attendance is now read-only." } : r;
}

const Reason = z.string().trim().min(1, "Say why it's going back.").max(500);

export async function sendBack(cutoffId: string, to: "open" | "in_review", _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(cutoffId) || (to !== "open" && to !== "in_review")) return { error: "Refresh the page and try again.", at: Date.now() };
  const reason = Reason.safeParse(String(formData.get("reason") ?? ""));
  if (!reason.success) return { error: reason.error.issues[0]?.message, at: Date.now() };
  const r = await move(cutoffId, to, reason.data, "send this cutoff back");
  return r.ok ? { ...r, ok: to === "open" ? "Back to Open: attendance can be corrected." : "Back to In review." } : r;
}

// Saves the computed payslips and approves the cutoff in one transaction.
// Only the server approves (PAY-19, security week ticket 09): the admin's own session
// shows they hold Payroll Approve, authenticator step included, then the
// secret-key client saves the payslips worked out here (adr/0001).
export async function approveCutoff(cutoffId: string): Promise<FormResult> {
  if (!isId(cutoffId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const [{ data: allowed }, { data: claims }] = await Promise.all([
    supabase.rpc("has_permission", { p_module: "payroll", p_action: "approve" }),
    supabase.auth.getClaims(),
  ]);
  if (!allowed || !claims?.claims.sub) return { error: "You don't have permission to approve payroll.", at: Date.now() };
  const { data: cutoff, error } = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end, pay_month, half, status")
    .eq("id", cutoffId)
    .is("archived_at", null)
    .maybeSingle();
  if (error) return { error: "Couldn't load the cutoff. Try again.", at: Date.now() };
  if (!cutoff) return { error: "You don't have access to this cutoff.", at: Date.now() };
  if (cutoff.status !== "in_review") return { error: "Only a cutoff in review can be approved.", at: Date.now() };

  const payroll = await loadCutoffPayroll(cutoff, { live: true }).catch(() => undefined);
  if (payroll === undefined) return { error: "Couldn't load payroll. Try again before approving.", at: Date.now() };
  const rows = payroll?.rows ?? [];
  if (!payroll || !rows.length) return { error: "There are no payslips to approve.", at: Date.now() };
  const { blocked } = payroll.summary;
  if (blocked.length) {
    return {
      error: `Fix the approval blockers first for ${blocked.map((e) => `${e.first_name} ${lastName(e)}`).join(", ")}. Each payslip says what to do.`,
      at: Date.now(),
    };
  }

  const { error: saveError } = await createAdminClient().rpc("approve_cutoff", {
    p_cutoff_id: cutoffId,
    p_approved_by: claims.claims.sub,
    p_payslips: rows.map((r) => ({
      employee_id: r.employee.id,
      lines: toSaved(r.payslip),
      gross: r.payslip.gross.toFixed(2),
      net: r.payslip.net.toFixed(2),
    })),
  });
  if (saveError) return { error: explainDbError(saveError, "approve payroll"), at: Date.now() };

  refresh();
  return { ok: `Approved. Saved ${rows.length} payslips.`, at: Date.now() };
}

export async function lockCutoff(cutoffId: string): Promise<FormResult> {
  if (!isId(cutoffId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const r = await move(cutoffId, "locked", null, "lock this cutoff");
  return r.ok ? { ...r, ok: "Locked. This payroll can no longer change." } : r;
}

// ---------------------------------------------------------------------------
// Adjustments / others
// ---------------------------------------------------------------------------

const AdjustmentInput = z.object({
  cutoffId: z.string().regex(/^[0-9a-f-]{36}$/i, "Choose the cutoff to pay or deduct it in."),
  direction: z.enum(["add", "deduct"], "Choose whether it's paid or deducted."),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter the amount in pesos, like 500 or 120.50.")
    .refine((v) => Number(v) > 0, "The amount must be more than ₱0."),
  reason: z.string().trim().min(1, "Say what it's for.").max(300),
});

export async function addAdjustment(
  ctx: { employeeId: string; correctsCutoffId: string | null },
  _prev: FormResult,
  formData: FormData,
): Promise<FormResult> {
  if (!isId(ctx.employeeId) || (ctx.correctsCutoffId !== null && !isId(ctx.correctsCutoffId))) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["cutoffId", "direction", "amount", "reason", "taxable", "kind"]);
  // PAY-14: back pay and the like count toward withholding tax; off by default.
  // An other benefit is never taxed on its cutoff (PAY-23). Unpaid and overpaid
  // days save as a basic correction: pay like the days they correct, so always taxable (PAY-8).
  const kind = ENTRY_KINDS.find((k) => k.value === typed.kind)?.saves ?? "other";
  const taxable = kind === "basic_correction" || (kind === "other" && typed.taxable === "on");
  const parsed = AdjustmentInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const amount = peso(parsed.data.amount);

  const supabase = await createClient();
  // PAY-20: a deduction can't take net pay below zero. With no payslip on that
  // cutoff yet, the approval blocker catches it later.
  if (parsed.data.direction === "deduct") {
    const { data: cutoff } = await supabase
      .from("cutoffs")
      .select("id, period_start, period_end, pay_month, half, status")
      .eq("id", parsed.data.cutoffId)
      .maybeSingle();
    const net = cutoff && (await loadCutoffPayroll(cutoff))?.rows.find((r) => r.employee.id === ctx.employeeId)?.payslip.net;
    if (net && amount.greaterThan(net)) {
      const left = net.isNegative() ? "already below zero" : formatPeso(net);
      return { error: `That's more than the net pay on that payslip (${left}). Enter a smaller amount, or deduct the rest in a later cutoff.`, values: typed, at: Date.now() };
    }
  }
  const { error } = await supabase.from("adjustments").insert({
    employee_id: ctx.employeeId,
    cutoff_id: parsed.data.cutoffId,
    amount: (parsed.data.direction === "deduct" ? amount.negated() : amount).toNumber(),
    reason: parsed.data.reason,
    corrects_cutoff_id: ctx.correctsCutoffId,
    taxable,
    kind,
  });
  if (error) return { error: explainDbError(error, "add to adjustments / others"), values: typed, at: Date.now() };

  refresh();
  return { ok: "Added to adjustments / others.", at: Date.now() };
}

// PAY-26: retirement pay from the final pay calculator. Worked out here, never taken
// from the form, on a Retired employee's final pay only, never taxed. The database
// keeps one per employee.
export async function addRetirementPay(ctx: { employeeId: string; cutoffId: string }): Promise<FormResult> {
  if (!isId(ctx.employeeId) || !isId(ctx.cutoffId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const [{ data: cutoff }, { data: emp }] = await Promise.all([
    supabase.from("cutoffs").select("id, period_start, period_end, pay_month, half, status").eq("id", ctx.cutoffId).maybeSingle(),
    supabase.from("employees").select("...employee_private(birth_date), hire_date").eq("id", ctx.employeeId).maybeSingle(),
  ]);
  const p = cutoff && (await loadCutoffPayroll(cutoff))?.rows.find((r) => r.employee.id === ctx.employeeId)?.payslip;
  if (!emp || !p || p.finalPay?.reason !== "retired") return { error: "Retirement pay goes on a Retired employee's final pay. Refresh the page.", at: Date.now() };
  const r = retirementPay({ birthDate: emp.birth_date, hireDate: emp.hire_date, lastDay: p.finalPay.separatedOn, dailyRate: p.dailyRate });
  if (!r.qualifies) return { error: `Doesn't qualify: ${r.reason}.`, at: Date.now() };
  const { error } = await supabase.from("adjustments").insert({
    employee_id: ctx.employeeId,
    cutoff_id: ctx.cutoffId,
    amount: r.amount.toNumber(),
    reason: `Retirement pay (RA 7641): ${r.years} years × 22.5 days × ${formatPeso(r.dailyRate)}`,
    taxable: false,
    kind: "retirement_pay",
  });
  if (error) {
    return { error: explainDbError(error, "add retirement pay", { adjustments_one_retirement_pay: "Retirement pay is already added for this employee. Remove it first to add it again." }), at: Date.now() };
  }
  refresh();
  return { ok: "Added to adjustments / others.", at: Date.now() };
}

// PAY-6, PAY-20: the date the employee signed the consent form. The database
// takes it once, at any cutoff status, and changes nothing else (adr/0006).
const SignedOn = z.iso.date("Enter the date it was signed.").refine((d) => d <= todayInManila(), "The date can't be in the future.");

export async function saveSignedOn(ctx: { kind: "bale" | "adjustment"; id: string }, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(ctx.id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["signedOn"]);
  const parsed = SignedOn.safeParse(typed.signedOn);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(ctx.kind === "bale" ? "cash_advances" : "adjustments")
    .update({ signed_on: parsed.data })
    .eq("id", ctx.id)
    .is("signed_on", null)
    .select("id");
  if (error) return { error: explainDbError(error, "save Signed on"), values: typed, at: Date.now() };
  if (!data.length) return { error: "Couldn't save it. Refresh the page: it may already be signed.", values: typed, at: Date.now() };
  refresh();
  return { ok: "Saved.", at: Date.now() };
}

export async function archiveAdjustment(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("adjustments").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: explainDbError(error, "remove from adjustments / others"), at: Date.now() };
  refresh();
  return { ok: "Removed.", at: Date.now() };
}
