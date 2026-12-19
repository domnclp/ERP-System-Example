import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentAdmin } from "@/lib/auth";
import { PrivacyNoticeDocument } from "@/lib/pdf/documents";
import { pdfResponse } from "../../../payroll/exports";

// The privacy notice to print and sign (REC-9). Needs Employees View. Printing records nothing.
export async function GET() {
  const me = await getCurrentAdmin();
  if (!me.can("employees", "view")) return new Response("Printing the privacy notice needs the Employees View permission.", { status: 403 });
  return pdfResponse(await renderToBuffer(PrivacyNoticeDocument()), "privacy-notice.pdf", true);
}
