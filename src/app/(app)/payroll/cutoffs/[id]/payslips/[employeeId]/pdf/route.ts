import { renderToBuffer } from "@react-pdf/renderer";
import { isId } from "@/lib/forms";
import { PayslipsDocument } from "@/lib/pdf/documents";
import { fileName, loadCutoffExport, logDownload, pdfResponse } from "../../../../../exports";

// One employee's payslip as a PDF. Needs Payroll Export.
export async function GET(_req: Request, ctx: RouteContext<"/payroll/cutoffs/[id]/payslips/[employeeId]/pdf">) {
  const { id, employeeId } = await ctx.params;
  if (!isId(id) || !isId(employeeId)) return new Response("Not found", { status: 404 });
  const data = await loadCutoffExport(id);
  if ("error" in data) return new Response(data.error, { status: data.status });
  const row = data.rows.find((r) => r.employee.id === employeeId);
  const doc = row ? data.docs.find((d) => d.employee.no === row.employee.employee_no) : undefined;
  if (!doc) return new Response("Not found", { status: 404 });
  const name = fileName(`payslip-${doc.employee.no}`, data.cutoff.period_start, ".pdf");
  const res = pdfResponse(await renderToBuffer(PayslipsDocument({ docs: [doc], cutoff: data.info })), name, true);
  await logDownload("payslip", data.cutoff.period_start, { cutoff_id: id, employee_id: employeeId });
  return res;
}
