import { toCsv } from "@/lib/csv";
import { formatStamp } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { peso } from "@/lib/money";
import { loadReceipts } from "../../data";

// INV-5: one receipt's lines as CSV, with Inventory View (settled 2026-12-05). No rows without it, so 404.
// A cancelled receipt still downloads, with a Cancelled column saying when, by whom and why (INV-9).
export async function GET(_request: Request, context: RouteContext<"/inventory/receipts/[id]/export">) {
  const { id } = await context.params;
  if (!isId(id)) return new Response(null, { status: 404 });
  const [r] = await loadReceipts({ receiptId: id });
  if (!r) return new Response(null, { status: 404 });

  const csv = toCsv(r.lines.map((l) => ({
    Date: r.date, Supplier: r.supplier, "Proof of purchase": `${r.proofKind} ${r.proofNumber}`, "Received by": r.receiver,
    Item: l.item, Quantity: l.quantity, Unit: l.unit,
    "Unit price": l.total == null ? "" : peso(peso(l.total).div(l.quantity)).toFixed(2), Total: l.total == null ? "" : peso(l.total).toFixed(2),
    ...(r.cancelled ? { Cancelled: `${formatStamp(r.cancelled.at)} by ${r.cancelled.by ?? "someone no longer here"}: ${r.cancelled.reason}` } : {}),
  })));
  // Like "receipt-2026-11-26-SI-345678.csv".
  const name = `receipt-${r.date}-${r.proofNumber.replace(/[^A-Za-z0-9-]+/g, "-")}.csv`;
  // Byte-order mark so Excel opens the CSV as UTF-8 (names with ñ stay readable).
  return new Response(`﻿${csv}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" },
  });
}
