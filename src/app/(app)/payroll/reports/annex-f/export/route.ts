import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentAdmin } from "@/lib/auth";
import { AnnexFDocument } from "@/lib/pdf/reports";
import { loadReportHeader, logDownload, pdfResponse } from "../../../exports";
import { loadAnnexF } from "../data";

const failed = () => new Response("Couldn't load the report. Try again.", { status: 503 });

// The year's Annex F as a PDF for the notary (PAY-21). Needs Payroll Export; the download is logged (PAY-10).
export async function GET(req: Request) {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return new Response("Exporting payroll needs the Payroll Export permission.", { status: 403 });
  const year = Number(new URL(req.url).searchParams.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new Response("Choose a year.", { status: 400 });

  const [list, loaded] = await Promise.all([loadAnnexF(year).catch(() => null), loadReportHeader()]);
  if (!list || !loaded) return failed();
  await logDownload("annex_f", `${year}-01-01`);
  const doc = AnnexFDocument({
    year,
    header: loaded.header,
    totals: list.totals,
    lines: list.qualified.map((r) => ({
      name: `${r.employee.last_name}, ${r.employee.first_name}${r.employee.middle_name ? ` ${r.employee.middle_name}` : ""}`,
      tin: r.employee.tin,
      compensation: r.compensation,
      taxDue: r.taxDue,
      withheld: r.withheld,
    })),
  });
  return pdfResponse(await renderToBuffer(doc), `annex-f-${year}.pdf`);
}
