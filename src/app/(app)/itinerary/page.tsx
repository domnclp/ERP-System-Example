import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Add } from "@material-symbols-svg/react/w300";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnPrimary, card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { ItineraryList, type ListItem } from "./controls";
import { loadItineraries } from "./data";

export const metadata: Metadata = { title: "Itinerary · Example ERP" };

export default function ItineraryPage() {
  return (
    <Suspense fallback={<><PageHeader title="Itinerary" sub="Loading itineraries…" /><div className={`${card} h-64`} /></>}>
      <Itineraries />
    </Suspense>
  );
}

// ITIN-5. The Itinerary list.
async function Itineraries() {
  const admin = await getCurrentAdmin();
  if (!admin.can("itinerary", "view")) {
    return <><PageHeader title="Itinerary" /><EmptyState title="You don't have access to Itinerary">Ask the Super Admin if you need access.</EmptyState></>;
  }
  const actions = admin.can("itinerary", "create") ? (
    <Link href="/itinerary/new" className={btnPrimary}>
      <Add width={16} height={16} aria-hidden="true" />
      New itinerary
    </Link>
  ) : null;
  const itineraries = await loadItineraries().catch(() => null);
  if (!itineraries) {
    return <><PageHeader title="Itinerary" actions={actions} /><EmptyState title="Couldn't load itineraries">Refresh the page to try again.</EmptyState></>;
  }
  if (!itineraries.length) {
    return (
      <>
        <PageHeader title="Itinerary" actions={actions} />
        <EmptyState title="No itineraries yet">
          {admin.can("itinerary", "create") ? "Make one for the day's errands with New itinerary." : "Itineraries show here once someone makes one."}
        </EmptyState>
      </>
    );
  }
  const items: ListItem[] = itineraries.map((i) => ({
    id: i.id,
    date: i.itinerary_date,
    departure: i.departure_time,
    people: i.people,
    employeeIds: i.employee_ids,
    vehicle: i.vehicle,
    stops: i.stops,
    archived: Boolean(i.archived_at),
  }));
  return <ItineraryList items={items} today={todayInManila()} canExport={admin.can("itinerary", "export")} actions={actions} />;
}
