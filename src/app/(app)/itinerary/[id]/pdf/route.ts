import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentAdmin } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { ItineraryDocument } from "@/lib/pdf/documents";
import { pdfResponse } from "../../../payroll/exports";
import { loadItineraryDoc, loadItineraryEmployer } from "../../pdf-data";

// ITIN-10: an itinerary as a PDF, A4 (default) or A6 (?paper=a6), before or after its date. Needs Itinerary Export.
export async function GET(request: Request, ctx: RouteContext<"/itinerary/[id]/pdf">) {
  const me = await getCurrentAdmin();
  if (!me.can("itinerary", "view") || !me.can("itinerary", "export")) {
    return new Response("Downloading an itinerary needs the Itinerary Export permission.", { status: 403 });
  }
  const { id } = await ctx.params;
  if (!isId(id)) return new Response("Not found", { status: 404 });
  const paper = new URL(request.url).searchParams.get("paper") === "a6" ? "a6" : "a4";
  const [itinerary, employer] = await Promise.all([loadItineraryDoc(id), loadItineraryEmployer()]);
  if (!itinerary) return new Response("Not found", { status: 404 });
  if (!employer) return new Response("Couldn't load the itinerary. Try again.", { status: 503 });
  return pdfResponse(await renderToBuffer(ItineraryDocument({ itinerary, ...employer, paper })), `itinerary-${itinerary.date}-${paper}.pdf`);
}
