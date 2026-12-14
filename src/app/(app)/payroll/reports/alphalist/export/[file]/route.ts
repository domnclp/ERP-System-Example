import { alphalistCsv, alphalistDat, alphalistFileName, employerKeys, MISSING_TIN } from "@/lib/alphalist";
import { getCurrentAdmin } from "@/lib/auth";
import { csvResponse, logDownload } from "../../../../exports";
import { loadAlphalist } from "../../data";

// The year's alphalist (BIR 1604-C, PAY-21): alphalist.dat for BIR's
// Validation Module, and schedule-1.csv and schedule-2.csv to type in from.
// Needs Payroll Export; each download is logged.
export async function GET(req: Request, ctx: RouteContext<"/payroll/reports/alphalist/export/[file]">) {
  const { file } = await ctx.params;
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return new Response("Exporting payroll needs the Payroll Export permission.", { status: 403 });
  const year = Number(new URL(req.url).searchParams.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new Response("Choose a year.", { status: 400 });
  const schedule = file === "schedule-1.csv" ? 1 : file === "schedule-2.csv" ? 2 : null;
  if (file !== "alphalist.dat" && !schedule) return new Response("Not found", { status: 404 });

  const report = await loadAlphalist(year).catch(() => null);
  if (!report) return new Response("Couldn't load the report. Try again.", { status: 503 });
  const keys = employerKeys(report.employerTin);
  const employees = report.employees.map((r) => r.e);

  if (schedule) {
    await logDownload("alphalist", `${year}-01-01`);
    return csvResponse(alphalistCsv(year, keys, employees, schedule), `alphalist-${year}-schedule-${schedule}.csv`);
  }
  if (!keys) return new Response(MISSING_TIN, { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  await logDownload("alphalist", `${year}-01-01`);
  return new Response(alphalistDat(year, keys, employees), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${alphalistFileName(keys, year)}"`,
      "Cache-Control": "no-store",
    },
  });
}
