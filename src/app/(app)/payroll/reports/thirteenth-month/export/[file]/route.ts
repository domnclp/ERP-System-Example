import { renderToBuffer } from "@react-pdf/renderer";
import { toCsv } from "@/lib/csv";
import { fullName } from "@/lib/names";
import { getCurrentAdmin } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { readThirteenthFile, saveThirteenthAs } from "@/lib/exports";
import { EMPLOYEE_STATUS_LABEL } from "@/lib/labels";
import Decimal from "decimal.js";
import { sum } from "@/lib/money";
import { ThirteenthPayslipsDocument, ThirteenthRegisterDocument, type ThirteenthDoc } from "@/lib/pdf/documents";
import { csvResponse, loadReportHeader, logDownload, pdfResponse } from "../../../../exports";
import { loadThirteenthMonth } from "../../../../yearly-data";

const failed = () => new Response("Couldn't load the report. Try again.", { status: 503 });

// The year's 13th-month downloads (PAY-8, PAY-10), named as lib/exports.ts
// lists them: 13th-month payslips, the 13th-month register as PDF and CSV.
// Needs Payroll Export.
export async function GET(req: Request, ctx: RouteContext<"/payroll/reports/thirteenth-month/export/[file]">) {
  const { file } = await ctx.params;
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return new Response("Exporting payroll needs the Payroll Export permission.", { status: 403 });
  const year = Number(new URL(req.url).searchParams.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new Response("Choose a year.", { status: 400 });
  const want = readThirteenthFile(file);
  if (!want) return new Response("Not found", { status: 404 });

  const report = await loadThirteenthMonth(year).catch(() => null);
  if (!report) return failed();
  const { draft } = report;
  // One employee's payslip, opened in a browser tab (?employee=<id>&view=1).
  const only = new URL(req.url).searchParams.get("employee");
  if (only !== null && !isId(only)) return new Response("Not found", { status: 404 });
  const rows = only ? report.rows.filter((r) => r.employee.id === only) : report.rows;
  if (only && !rows.length) return new Response("Not found", { status: 404 });
  const name = saveThirteenthAs(want, year);
  // The year's files only: one employee's payslip isn't the year's download.
  if (!only) await logDownload("thirteenth_month", `${year}-01-01`);

  if (want.kind === "register-csv") {
    // The columns follow the page (PAY-8): the estimate once it's owed or paid, the shortfall once December's second cutoff is approved.
    const paying = report.stage !== "earning";
    const trueUp = report.stage === "paid" && report.yearEnd;
    const money = (v: Decimal | null | undefined) => (v ?? new Decimal(0)).toFixed(2);
    const line = (r: (typeof rows)[number]) => [
      paying ? money(r.payment?.basic ?? r.basic) : money(r.basic),
      ...(paying ? [r.payment?.days ?? 0, r.payment?.dailyRate ? money(r.payment.dailyRate) : "", money(r.payment?.estimate)] : []),
      money(r.paidAtFinalPay),
      money(r.due),
      ...(trueUp ? [money(r.earned), money(r.shortfall)] : []),
    ];
    // Fields given explicitly so a year with nothing approved still downloads a header row.
    const fields = [
      "Employee no.", "Last name", "First name", "Middle name", "Department", "Status", "Cutoffs",
      paying ? "Basic pay counted" : "Basic pay",
      ...(paying ? ["Estimated days", "Daily rate", "Dec 16–31 estimate"] : []),
      "Paid at final pay",
      report.stage === "owed" ? "Owed by Dec 24" : report.stage === "paid" ? "13th-month payment" : "13th-month pay",
      ...(trueUp ? ["13th month earned", "Shortfall"] : []),
    ];
    const total = (pick: (r: (typeof rows)[number]) => Decimal.Value) => sum(rows.map(pick)).toFixed(2);
    const totals = [
      paying ? total((r) => r.payment?.basic ?? r.basic) : total((r) => r.basic),
      ...(paying ? ["", "", total((r) => r.payment?.estimate ?? 0)] : []),
      total((r) => r.paidAtFinalPay),
      total((r) => r.due),
      ...(trueUp ? [total((r) => r.earned), total((r) => r.shortfall ?? 0)] : []),
    ];
    const csv = toCsv({
      fields,
      data: [
        ...rows.map((r) => [
          r.employee.employee_no,
          r.employee.last_name,
          r.employee.first_name,
          r.employee.middle_name ?? "",
          r.employee.departments?.name ?? "",
          EMPLOYEE_STATUS_LABEL[r.employee.status],
          r.cutoffs,
          ...line(r),
        ]),
        ...(rows.length ? [["Total", "", "", "", "", "", "", ...totals]] : []),
      ],
    });
    return csvResponse(csv, name);
  }

  const loaded = await loadReportHeader();
  if (!loaded) return failed();
  const info = { ...loaded.header, year, draft };
  const docs: ThirteenthDoc[] = rows.map((r) => ({
    employee: {
      no: r.employee.employee_no,
      name: fullName(r.employee),
      department: r.employee.departments?.name ?? null,
      status: EMPLOYEE_STATUS_LABEL[r.employee.status],
    },
    cutoffs: r.cutoffs,
    months: r.months,
    basic: r.basic,
    amount: r.due,
    paidAtFinalPay: r.paidAtFinalPay,
    payment: r.payment,
    trueUp: r.shortfall && { earned: r.earned, shortfall: r.shortfall },
  }));
  const doc =
    want.kind === "register"
      ? ThirteenthRegisterDocument({ docs, info, paper: want.paper })
      : ThirteenthPayslipsDocument({ docs, info, perPage: want.perPage, paper: want.paper });
  return pdfResponse(await renderToBuffer(doc), only ? `13th-month-payslip-${rows[0]!.employee.employee_no}-${year}.pdf` : name, new URL(req.url).searchParams.get("view") === "1");
}
