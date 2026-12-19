"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { type FormResult, explainDbError, isId, typedValues } from "@/lib/forms";
import { GOVERNMENT_LOAN_KINDS, type GovernmentLoanKind } from "@/lib/government-loans";
import { peso } from "@/lib/money";

// Government loans (PAY-4): entered once per employee from the agency's
// billing. RLS lets Payroll View read them and Payroll Edit add, archive and
// restore them; the database refuses a changed loan, so a new amount is an
// archive plus a new loan.

const MONTH = /^\d{4}-\d{2}$/;

const LoanInput = z
  .object({
    kind: z.enum(Object.keys(GOVERNMENT_LOAN_KINDS) as [GovernmentLoanKind, ...GovernmentLoanKind[]], "Choose the kind of loan."),
    monthlyAmount: z
      .string()
      .trim()
      .regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the monthly amount in pesos, like 1200 or 1200.50.")
      .refine((v) => Number(v) > 0, "The monthly amount must be more than ₱0."),
    firstMonth: z.string().trim().regex(MONTH, "Choose the first month on the billing."),
    lastMonth: z.string().trim().regex(MONTH, "Choose the last month on the billing."),
    applicationNo: z.string().trim().max(20, "Keep the application number to 20 characters.").transform((v) => v || null),
  })
  .refine((v) => v.lastMonth >= v.firstMonth, "The last month can't be before the first month. Change one of them.");

const KNOWN_ERRORS = {
  government_loans_kind_check: "Choose a kind of loan from the list.",
  government_loans_application_no_length: "Keep the application number to 20 characters.",
  government_loans_application_no_pagibig: "Only a Pag-IBIG loan has an application number. Clear it, or choose a Pag-IBIG loan.",
};
const explain = (error: { code?: string; message: string }, what: string) => explainDbError(error, what, KNOWN_ERRORS);

export async function addGovernmentLoan(employeeId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["kind", "monthlyAmount", "firstMonth", "lastMonth", "applicationNo"]);
  if (!isId(employeeId)) return { error: "Reload the page and try again.", values: typed, at: Date.now() };
  const parsed = LoanInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("government_loans").insert({
    employee_id: employeeId,
    kind: v.kind,
    monthly_amount: peso(v.monthlyAmount).toNumber(),
    first_month: `${v.firstMonth}-01`,
    last_month: `${v.lastMonth}-01`,
    // Pag-IBIG loans only (PAY-4); the form hides the field for SSS loans.
    application_no: GOVERNMENT_LOAN_KINDS[v.kind].agency === "pagibig" ? v.applicationNo : null,
  });
  if (error) return { error: explain(error, "add government loans"), values: typed, at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: "Government loan added.", at: Date.now() };
}

export async function setGovernmentLoanArchived(employeeId: string, id: string, archived: boolean): Promise<FormResult> {
  if (!isId(employeeId) || !isId(id)) return { error: "Reload the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("government_loans").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { error: explain(error, archived ? "archive government loans" : "restore government loans"), at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: archived ? "Government loan archived." : "Government loan restored.", at: Date.now() };
}
