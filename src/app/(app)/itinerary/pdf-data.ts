import "server-only";
import type { ItineraryDoc } from "@/lib/pdf/documents";
import { createClient } from "@/lib/supabase/server";

// ITIN-10. The business name and TIN from the Employer settings, read with Itinerary View and Export.
// Null when the read fails or gives no row, so the PDF never prints a stand-in for a saved name or TIN.
export async function loadItineraryEmployer(): Promise<{ company: string; tin: string | null } | null> {
  const db = await createClient();
  const { data, error } = await db.rpc("itinerary_employer").single();
  if (error) return null;
  return { company: data.company ?? "Example ERP", tin: data.tin };
}

// ITIN-10. One itinerary as the PDF shows it. Null when it doesn't exist or can't be read.
export async function loadItineraryDoc(id: string): Promise<ItineraryDoc | null> {
  const db = await createClient();
  const [{ data: row, error }, { data: summary, error: summaryError }, { data: stops, error: stopsError }] = await Promise.all([
    db.from("itineraries").select("itinerary_date, departure_time, prepared_by").eq("id", id).maybeSingle(),
    db.rpc("itinerary_list").eq("id", id).maybeSingle(),
    db.from("itinerary_stops").select("stop_time, purpose, contact_person, contact_number, instructions, address").eq("itinerary_id", id).order("position"),
  ]);
  if (error || summaryError || stopsError) throw error ?? summaryError ?? stopsError;
  if (!row || !summary) return null;
  const { data: names, error: namesError } = await db.rpc("admin_names", { p_ids: [row.prepared_by] });
  if (namesError) throw namesError;
  return {
    date: row.itinerary_date,
    departure: row.departure_time?.slice(0, 5) ?? null,
    people: summary.people,
    vehicle: summary.vehicle,
    stops: stops.map((s) => ({
      time: s.stop_time?.slice(0, 5) ?? null, purpose: s.purpose, contactPerson: s.contact_person,
      contactNumber: s.contact_number, instructions: s.instructions, address: s.address,
    })),
    preparedBy: names?.[0]?.display_name ?? null,
  };
}
