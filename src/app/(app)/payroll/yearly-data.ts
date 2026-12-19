import "server-only";
import Decimal from "decimal.js";
import { peso, type Money } from "@/lib/money";
import { payBasisOn, rateOn } from "@/lib/rates";
import { readData } from "@/lib/supabase/read-data";
import { createClient } from "@/lib/supabase/server";
import { basicPayByMonth, thirteenthMonth, thirteenthMonthOwed } from "@/lib/yearly";
import { loadRates } from "../employees/data";
import type { Payslip } from "@/lib/payslip";
import { loadHolidays, loadMaternityPeriods, loadPayBases, loadPayrollSettings } from "./data";
import { loadSavedPayslips, loadThirteenthMonthPayments } from "./payslips";

export type LeaveKind = "annual" | "sick";
export type LeaveSource = "set" | "hire_month" | "yearly";

// One employee's leave benefit for a year (PAY-9): each kind's allowance, where
// it comes from, the days used and their dates. The database works out the
// allowance (leave_balances), the same rule that refuses leave past it.
export async function loadLeave(employeeId: string, year: number) {
  const supabase = await createClient();
  const [{ data: balances }, { data: days }] = await Promise.all([
    supabase.rpc("leave_balances", { p_employee: employeeId, p_year: year }),
    supabase
      .from("attendance_days")
      .select("work_date, status")
      .eq("employee_id", employeeId)
      .in("status", ["leave", "sick_leave"])
      .is("archived_at", null)
      .gte("work_date", `${year}-01-01`)
      .lte("work_date", `${year}-12-31`)
      .order("work_date"),
  ]);
  const kind = (k: LeaveKind) => {
    const b = (balances ?? []).find((x) => x.kind === k);
    const allowed = Number(b?.allowed ?? 0);
    const used = b?.used ?? 0;
    return {
      allowed,
      used,
      left: Math.max(allowed - used, 0),
      source: (b?.source ?? "yearly") as LeaveSource,
      note: b?.note ?? null,
      dates: (days ?? []).filter((d) => d.status === (k === "annual" ? "leave" : "sick_leave")).map((d) => d.work_date),
    };
  };
  return { annual: kind("annual"), sick: kind("sick") };
}

// Every cash advance an employee has had, newest first, priced at the daily
// rate on the last day of the cutoff it was deducted in.
export async function loadCashAdvanceHistory(employee: { id: string }) {
  const supabase = await createClient();
  const [{ data }, rates] = await Promise.all([
    supabase
      .from("cash_advances")
      .select("id, days, note, created_at, cutoffs(id, period_start, period_end, status)")
      .eq("employee_id", employee.id)
      .is("archived_at", null)
      .order("created_at", { ascending: false }),
    loadRates(),
  ]);
  return (data ?? [])
    .filter((b) => b.cutoffs)
    .map((b) => {
      const rate = rateOn(b.cutoffs!.period_end, rates.get(employee.id) ?? []);
      return {
        id: b.id,
        days: Number(b.days),
        note: b.note,
        cutoff: b.cutoffs!,
        amount: rate ? peso(rate.dailyRate.times(b.days)) : null,
      };
    })
    .sort((a, b) => b.cutoff.period_start.localeCompare(a.cutoff.period_start));
}

// 13th-month pay for a calendar year (PAY-8), from the payslips saved when
// each cutoff marked for a month of that year was approved or locked. The
// stage says what the register shows:
// - "earning": the 13th month so far, less what final pay paid.
// - "owed": December's first cutoff is approved, so each employee is owed basic
//   pay so far plus December 16–31 estimated at full attendance (fixed days on
//   fixed pay, PAY-28), ÷ 12, by December 24. Once December's second cutoff is
//   approved, nothing is estimated.
// - "paid": the saved 13th-month payment. Once December's second cutoff is
//   approved, the shortfall against what was earned is paid in January.
// It's a draft until it's paid or every cutoff of the year is approved (PAY-10).
export async function loadThirteenthMonth(year: number) {
  const supabase = await createClient();
  const [saved, cutoffsResult, payments, settings, holidays, payBases, maternity] = await Promise.all([
    loadSavedPayslips(`${year}-01-01`, `${year}-12-31`),
    supabase
      .from("cutoffs")
      .select("id, status, pay_month, half")
      .is("archived_at", null)
      .gte("pay_month", `${year}-01-01`)
      .lte("pay_month", `${year}-12-31`),
    loadThirteenthMonthPayments(year),
    loadPayrollSettings(),
    loadHolidays(`${year}-12-16`, `${year}-12-31`),
    // Fixed pay on December 16 estimates fixed days, less maternity leave (PAY-28).
    loadPayBases(),
    loadMaternityPeriods(`${year}-12-16`, `${year}-12-31`),
  ]);

  const cutoffs = readData(cutoffsResult) ?? [];
  const done = (c: (typeof cutoffs)[number]) => c.status === "approved" || c.status === "locked";
  const december = (half: string) => cutoffs.find((c) => c.pay_month === `${year}-12-01` && c.half === half && done(c));
  const decemberFirst = december("first");
  const yearEnd = !!december("month_end");
  const stage = payments ? "paid" : decemberFirst ? "owed" : "earning";

  const byEmployee = new Map<string, { employee: (typeof saved)[number]["employee"]; dailyRate: Money | null; slips: { payMonth: string; basicPay: Payslip["basicPay"]; thirteenthMonth?: Payslip["basicPay"] }[] }>();
  for (const { employee, cutoffId, payMonth, payslip } of saved) {
    const entry = byEmployee.get(employee.id) ?? { employee, dailyRate: null, slips: [] };
    entry.slips.push({ payMonth, basicPay: payslip.basicPay, thirteenthMonth: payslip.earnings?.thirteenthMonth });
    // The estimate's daily rate: December 1–15's (PAY-8).
    if (cutoffId === decemberFirst?.id) entry.dailyRate = payslip.dailyRate;
    byEmployee.set(employee.id, entry);
  }
  const rows = [...byEmployee.values()]
    .map(({ employee, dailyRate, slips }) => {
      const year13 = basicPayByMonth(slips);
      const owed = () => {
        if (yearEnd) return { basic: year13.basic, days: 0, dailyRate: null, estimate: peso(0), amount: year13.amount, fixed: false };
        const payBasis = payBasisOn(`${year}-12-16`, payBases.get(employee.id) ?? []);
        const o = thirteenthMonthOwed({
          year,
          basicPays: [year13.basic],
          restDays: settings?.rest_days ?? [0],
          holidays,
          dailyRate,
          separatedOn: employee.separated_on,
          paidAtFinalPay: year13.paidAtFinalPay,
          payBasis,
          hireDate: employee.hire_date,
          maternity: maternity.get(employee.id),
        });
        // The page and payslip say "fixed days" for a fixed-pay estimate (PAY-28).
        return { ...o, dailyRate, fixed: payBasis === "fixed" };
      };
      const savedPayment = payments?.get(employee.id);
      const payment =
        stage === "owed" ? owed()
        : savedPayment ? {
            basic: peso(savedPayment.basic_pay),
            days: savedPayment.estimated_days,
            dailyRate: savedPayment.daily_rate == null ? null : peso(savedPayment.daily_rate),
            estimate: peso(new Decimal(savedPayment.daily_rate ?? 0).times(savedPayment.estimated_days)),
            amount: peso(savedPayment.amount),
            // shortcut: a saved payment keeps no pay basis, so its days aren't labelled fixed; add a column if admins need it.
            fixed: false,
          }
        : null;
      // What was earned after the payment, paid on January's first cutoff; an overpayment is kept.
      const shortfall = stage === "paid" && yearEnd ? peso(Decimal.max(year13.amount.minus(payment?.amount ?? 0), 0)) : null;
      // What this year's page and files pay: the 13th month so far, or what's owed or paid by December 24.
      const due = stage === "earning" ? year13.amount : (payment?.amount ?? peso(0));
      return { employee, cutoffs: slips.length, ...year13, earned: thirteenthMonth([year13.basic]).amount, payment, shortfall, due };
    })
    .sort((a, b) => a.employee.last_name.localeCompare(b.employee.last_name));
  const counted = cutoffs.filter(done).length;
  const pending = cutoffs.length - counted;
  return {
    rows,
    counted,
    pending,
    stage,
    yearEnd,
    paidOn: payments ? [...payments.values()][0]!.paid_on : null,
    draft: stage !== "paid" && (pending > 0 || !yearEnd),
  };
}
