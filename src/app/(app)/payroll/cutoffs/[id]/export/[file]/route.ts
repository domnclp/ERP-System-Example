import { renderToBuffer } from "@react-pdf/renderer";
import { readFile, saveAs } from "@/lib/exports";
import { paidOnly } from "@/lib/payslip";
import { isId } from "@/lib/forms";
import { PayslipsDocument, RegisterDocument } from "@/lib/pdf/documents";
import { csvResponse, loadCutoffExport, payoutCsv, pdfResponse, registerCsv } from "../../../../exports";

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

  switch (want.kind) {
    case "payslips":
      return pdfResponse(await renderToBuffer(PayslipsDocument({ docs: data.docs, cutoff: data.info, perPage: want.perPage, paper: want.paper })), name);
    case "register":
      return pdfResponse(await renderToBuffer(RegisterDocument({ docs: paid, cutoff: data.info, paper: want.paper })), name);
    case "register-csv":
      return csvResponse(registerCsv(paid), name);
    case "payout-csv":
      return csvResponse(payoutCsv(paid, data.cutoff.pay_day), name);
  }
}
