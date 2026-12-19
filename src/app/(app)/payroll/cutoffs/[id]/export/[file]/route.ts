import { renderToBuffer } from "@react-pdf/renderer";
import { readFile, saveAs } from "@/lib/exports";
import { paidOnly } from "@/lib/payslip";
import { isId } from "@/lib/forms";
import { PayslipsDocument, RegisterDocument } from "@/lib/pdf/documents";
import { csvResponse, loadCutoffExport, logDownload, payoutCsv, pdfResponse, registerCsv } from "../../../../exports";

// Downloads for one cutoff (PAY-10), named as lib/exports.ts lists them:
// payslips (1 or 4 per page, on A6, A4, Letter or Long), the register as PDF
// (A4, Letter or Long) or CSV, and the payout list. Needs Payroll Export.
export async function GET(_req: Request, ctx: RouteContext<"/payroll/cutoffs/[id]/export/[file]">) {
  const { id, file } = await ctx.params;
  const want = readFile(file);
  if (!isId(id) || !want) return new Response("Not found", { status: 404 });
  const data = await loadCutoffExport(id);
  if ("error" in data) return new Response(data.error, { status: data.status });
  const name = saveAs(want, data.cutoff.period_start);
  const paid = paidOnly(data.docs);
  const kind = ({ payslips: "payslips", register: "register", "register-csv": "register_csv", "payout-csv": "payout" } as const)[want.kind];

  // Built first, so a failed download isn't logged.
  const res =
    want.kind === "payslips" ? pdfResponse(await renderToBuffer(PayslipsDocument({ docs: data.docs, cutoff: data.info, perPage: want.perPage, paper: want.paper })), name)
    : want.kind === "register" ? pdfResponse(await renderToBuffer(RegisterDocument({ docs: paid, cutoff: data.info, paper: want.paper })), name)
    : want.kind === "register-csv" ? csvResponse(registerCsv(paid), name)
    : csvResponse(payoutCsv(paid, data.cutoff.pay_day), name);
  await logDownload(kind, data.cutoff.period_start, { cutoff_id: id });
  return res;
}
