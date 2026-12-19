"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { todayInManila } from "@/lib/dates";
import { getCurrentAdmin } from "@/lib/auth";
import { explainDbError, isId, typedValues, type FormResult } from "@/lib/forms";
import {
  cleanMobile, isMobile, isPlaceId, MAX_STOPS, MOBILE_MESSAGE, PAST_DATE_MESSAGE, readRoutesReply,
  ROUTES_FIELD_MASK, routesRequest, STOP_LIMIT_MESSAGE, SUGGEST_FAILED, suggestProblem, type Suggestion, type SuggestInput,
} from "@/lib/itinerary";
import { createClient } from "@/lib/supabase/server";

const FIELDS = ["date", "vehicle", "departure", "start", "end", "finish"] as const;
const STOP_FIELDS = ["time", "purpose", "contactPerson", "contactNumber", "instructions", "place", "address"] as const;
const time = z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/)]).transform((value) => value || null);
// ITIN-8. Only a Google place ID is saved, never a name or an address.
const PLACE_MESSAGE = "Pick the place again from Google Maps.";
const place = z.string().refine((value) => value === "" || isPlaceId(value), PLACE_MESSAGE).transform((value) => value || null);
// ITIN-3, ITIN-11. A stop needs a place while Google Maps is set up; without the browser key there is no place field.
const stopPlace = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ? place.refine((value) => value !== null, "Pick a place from Google Maps.") : place;

const itinerarySchema = z.object({
  date: z.iso.date(PAST_DATE_MESSAGE).refine((date) => date >= todayInManila(), PAST_DATE_MESSAGE),
  // ITIN-2. A vehicle and a Departure time are required.
  vehicle: z.string().refine(isId, "Pick a vehicle."),
  departure: z.string().regex(/^\d{2}:\d{2}$/, "Enter a departure time."),
  start: place,
  end: place,
  finish: z.string().transform((value) => value === "on"),
});
const stopSchema = z.object({
  time,
  purpose: z.string().trim().min(1, "Enter what the stop is for.").max(1000, "Keep the purpose to 1,000 characters."),
  contactPerson: z.string().trim().max(120, "Keep the name to 120 characters.").transform((value) => value || null),
  contactNumber: z.string().transform(cleanMobile).refine((value) => value === "" || isMobile(value), MOBILE_MESSAGE).transform((value) => value || null),
  instructions: z.string().trim().max(500, "Keep the Instructions to 500 characters.").transform((value) => value || null),
  place: stopPlace,
  // ITIN-3. The admin's own words, for the PDF. Never filled or suggested from Google's name or address: only its place IDs may be kept (ITIN-8).
  address: z.string().trim().max(200, "Keep the address to 200 characters.").transform((value) => value || null),
});

const KNOWN_ERRORS = {
  itinerary_stops_mobile_number: MOBILE_MESSAGE,
  itinerary_stops_at_most_10: STOP_LIMIT_MESSAGE,
  itinerary_stops_place_id: PLACE_MESSAGE,
  itineraries_start_place_id: PLACE_MESSAGE,
  itineraries_end_place_id: PLACE_MESSAGE,
};

// ITIN-2 to ITIN-4, ITIN-6, ITIN-8. Makes an itinerary (id null) or saves changes to one (Itinerary Edit, until the end of its date).
// Each stop posts one of every stop field, in order, so the lists line up by stop.
export async function saveItinerary(id: string | null, form: FormData): Promise<FormResult> {
  if (id !== null && !isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const fields: Record<string, string> = {};
  const itinerary = itinerarySchema.safeParse(typedValues(form, FIELDS));
  if (!itinerary.success) for (const issue of itinerary.error.issues) fields[String(issue.path[0])] ??= issue.message;

  const people = form.getAll("people").map(String);
  if (!people.length) fields.people = "Pick at least one employee.";
  if (!people.every(isId)) fields.people = "Pick employees from the list.";

  const columns = STOP_FIELDS.map((key) => form.getAll(key).map(String));
  const count = columns[0].length;
  if (!count || columns.some((c) => c.length !== count)) fields.stops = "Add at least one stop.";
  if (count > MAX_STOPS) fields.stops = STOP_LIMIT_MESSAGE;
  const stops = [];
  for (let i = 0; i < count && !fields.stops; i++) {
    const stop = stopSchema.safeParse(Object.fromEntries(STOP_FIELDS.map((key, k) => [key, columns[k][i]])));
    if (stop.success) stops.push(stop.data);
    else for (const issue of stop.error.issues) fields[`${String(issue.path[0])}-${i}`] ??= issue.message;
  }
  if (Object.keys(fields).length || !itinerary.success) return { fields, at: Date.now() };

  const { date, vehicle, departure, start, end, finish } = itinerary.data;
  const db = await createClient();
  const { error } = await db.rpc("itinerary_save", {
    p_id: id ?? crypto.randomUUID(),
    p_date: date,
    p_vehicle: vehicle,
    p_departure: departure,
    p_people: people,
    // The generator marks RPC inputs non-null; these SQL parameters accept null.
    p_start: start as string,
    p_end: (finish ? null : end) as string,
    p_finish_at_last_stop: finish,
    p_stops: stops.map((s) => ({
      time: s.time, purpose: s.purpose, contact_person: s.contactPerson, contact_number: s.contactNumber, instructions: s.instructions, place_id: s.place, address: s.address,
    })),
  });
  if (error) return { error: explainDbError(error, "save the itinerary", KNOWN_ERRORS), at: Date.now() };
  revalidatePath("/itinerary", "layout");
  if (id === null) redirect("/itinerary");
  return { ok: "Saved.", at: Date.now() };
}

// ITIN-6. Itinerary Archive archives an itinerary or restores it, whatever its date.
export async function setItineraryArchived(id: string, archived: boolean): Promise<FormResult> {
  if (!isId(id) || typeof archived !== "boolean") return { error: "Refresh the page and try again." };
  const db = await createClient();
  const { error } = await db.rpc("itinerary_set_archived", { p_id: id, p_archived: archived });
  if (error) return { error: explainDbError(error, archived ? "archive itineraries" : "restore itineraries") };
  revalidatePath("/itinerary", "layout");
  return { ok: archived ? "Archived." : "Restored." };
}

// ITIN-9. Suggest order. Sends the place IDs to Google's Routes API with the server-only key and returns the new order and the
// total drive time. Nothing is saved: the admin uses the order on the form and saves it. Needs Itinerary Create or Edit.
export async function suggestOrder(input: SuggestInput): Promise<Suggestion | { error: string }> {
  const admin = await getCurrentAdmin();
  if (!admin.can("itinerary", "create") && !admin.can("itinerary", "edit")) return { error: "You can't change itineraries." };
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) return { error: SUGGEST_FAILED };
  const parsed = z.object({
    start: z.string(), end: z.string(), finishAtLastStop: z.boolean(), stops: z.array(z.string()).max(MAX_STOPS),
  }).safeParse(input);
  if (!parsed.success) return { error: SUGGEST_FAILED };
  const problem = suggestProblem(parsed.data);
  if (problem) return { error: problem };
  try {
    const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": ROUTES_FIELD_MASK },
      body: JSON.stringify(routesRequest(parsed.data)),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { error: SUGGEST_FAILED };
    return readRoutesReply(await response.json(), parsed.data.stops.length, parsed.data.finishAtLastStop) ?? { error: SUGGEST_FAILED };
  } catch {
    return { error: SUGGEST_FAILED };
  }
}
