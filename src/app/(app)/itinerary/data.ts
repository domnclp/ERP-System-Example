import "server-only";
import type { BusyItinerary } from "@/lib/itinerary";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";

// ITIN-5. Every itinerary, newest date first, with the names of their people and vehicle
// (read with Itinerary View alone). The list shows the archived ones under Archived.
export async function loadItineraries() {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) =>
    db.rpc("itinerary_list")
      .order("itinerary_date", { ascending: false }).order("departure_time", { ascending: true, nullsFirst: false }).order("id")
      .range(from, to));
  if (error) throw error;
  return data;
}

// ITIN-6, ITIN-8. One itinerary with its route and its stops in order, or null when there is none to see.
export async function loadItinerary(id: string) {
  const db = await createClient();
  const [head, route, stops] = await Promise.all([
    db.rpc("itinerary_list").eq("id", id).maybeSingle(),
    db.from("itineraries").select("start_place_id, end_place_id, finish_at_last_stop").eq("id", id).maybeSingle(),
    db.from("itinerary_stops").select("position, stop_time, purpose, contact_person, contact_number, instructions, place_id, address")
      .eq("itinerary_id", id).order("position"),
  ]);
  if (head.error) throw head.error;
  if (route.error) throw route.error;
  if (stops.error) throw stops.error;
  return head.data && route.data ? { ...head.data, ...route.data, stopList: stops.data } : null;
}

// ITIN-8. The Office place from Employer settings, read with Itinerary View. Empty when it isn't set.
export async function loadOfficePlace() {
  const db = await createClient();
  const { data, error } = await db.rpc("itinerary_office_place");
  if (error) throw error;
  return data ?? "";
}

// ITIN-2. Who and what can go on an itinerary, without Employees or Maintenance View.
export async function loadChoices() {
  const db = await createClient();
  const { data, error } = await db.rpc("itinerary_choices");
  if (error) throw error;
  return {
    employees: data.filter((c) => c.kind === "employee").map((c) => ({ value: c.id, label: c.name })),
    vehicles: data.filter((c) => c.kind === "vehicle").map((c) => ({
      value: c.id, label: c.name, hint: [c.detail, c.out_of_service ? "Out of service" : null].filter(Boolean).join(" · ") || undefined,
    })),
    outOfService: data.filter((c) => c.kind === "vehicle" && c.out_of_service).map((c) => c.id),
  };
}

// ITIN-7. Who and which vehicle is on each itinerary from today on, for the clash warnings.
export async function loadBusy(): Promise<BusyItinerary[]> {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) =>
    db.rpc("itinerary_busy").order("id").range(from, to));
  if (error) throw error;
  return data.map((b) => ({
    id: b.id, date: b.itinerary_date, departure: b.departure_time, vehicleId: b.vehicle_id,
    peopleIds: b.people_ids, people: b.people, archived: b.archived_at !== null,
  }));
}

/** ITIN-9. Suggest order is offered only with the server key, which the browser never sees. */
export const canSuggestOrder = () => Boolean(process.env.GOOGLE_MAPS_SERVER_KEY);
