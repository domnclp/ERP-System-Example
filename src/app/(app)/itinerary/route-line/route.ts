import { z } from "zod";
import { getCurrentAdmin } from "@/lib/auth";
import { isPlaceId, LINE_FIELD_MASK, lineRequest, MAX_STOPS, readLineReply, ROUTE_FAILED, routeMap } from "@/lib/itinerary";

const placeOrNone = z.string().refine((value) => value === "" || isPlaceId(value));
const input = z.object({ start: placeOrNone, end: placeOrNone, finishAtLastStop: z.boolean(), stops: z.array(placeOrNone).max(MAX_STOPS) });

// ITIN-13. The route map's driving line. Sends the route's place IDs to Google's Routes API with the server-only key, in the
// current order, and returns the encoded line and the total drive time. Nothing is saved. Needs Itinerary View, because the
// itinerary page shows the line too. Null when there is nothing to draw: no server key, or fewer than two points with a place.
// A Route Handler, not a Server Action: the client runs Server Actions one at a time, so a slow line would hold up Save.
export async function POST(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin.can("itinerary", "view")) return Response.json({ error: ROUTE_FAILED });
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) return Response.json(null);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: ROUTE_FAILED });
  const { route } = routeMap(parsed.data);
  if (!route.length) return Response.json(null);
  try {
    const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": LINE_FIELD_MASK },
      body: JSON.stringify(lineRequest(route)),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return Response.json({ error: ROUTE_FAILED });
    return Response.json(readLineReply(await response.json()) ?? { error: ROUTE_FAILED });
  } catch {
    return Response.json({ error: ROUTE_FAILED });
  }
}
