import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentAdmin } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { YearEndListDocument } from "@/lib/pdf/reports";
import { shownUnitCost, yearEndTotals } from "@/lib/year-end";
import { csvResponse, loadReportHeader, pdfResponse } from "../../../../../payroll/exports";
import { loadSavedList } from "../../../data";

// INV-20: a saved Year-end list as CSV or PDF, with Inventory Export. Like "year-end-list-2027.csv".
export async function GET(_request: Request, context: RouteContext<"/inventory/year-end/[year]/export/[file]">) {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view") || !me.can("inventory", "export")) {
    return new Response("Downloading the list needs the Inventory Export permission.", { status: 403 });
  }
  const { year: y, file } = await context.params;
  const year = Number(y);
  if (!Number.isInteger(year) || (file !== "csv" && file !== "pdf")) return new Response("Not found", { status: 404 });
  const list = await loadSavedList(year);
  if (!list) return new Response("Not found", { status: 404 });
  const totals = yearEndTotals(list.lines);
  const name = `year-end-list-${year}.${file}`;

  if (file === "csv") {
    const lines = ["Materials", "Office"].flatMap((room) => list.lines.filter((l) => l.stockroom === room).toSorted((a, b) => a.item.localeCompare(b.item)));
    const csv = toCsv({
      fields: ["Stockroom", "Item", "Unit", "Quantity", "Unit cost", "Total cost"],
      data: [
        // The unit cost to 4 decimals, as on the PDF; the total is worked out from the unrounded average.
        ...lines.map((l) => [l.stockroom, l.item, l.unit, l.quantity, l.unitCost ? shownUnitCost(l.unitCost) : "", l.totalCost]),
        ["Materials", "Materials total", "", "", "", totals.Materials],
        ["Office", "Office total", "", "", "", totals.Office],
        ["", "Grand total", "", "", "", totals.all],
      ],
    });
    return csvResponse(csv, name);
  }
  const loaded = await loadReportHeader();
  if (!loaded) return new Response("Couldn't load the list. Try again.", { status: 503 });
  return pdfResponse(await renderToBuffer(YearEndListDocument({ year, lines: list.lines, totals, savedBy: list.savedBy, header: loaded.header })), name);
}
