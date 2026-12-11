import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { canSuggestOrder, loadBusy, loadChoices, loadOfficePlace } from "../data";
import { ItineraryForm } from "../itinerary-form";

export const metadata: Metadata = { title: "New itinerary · Acme Enterprises" };

export default function NewItineraryPage() {
  return (
    // Centered like the itinerary form's design (design/itinerary.md).
    <div className="mx-auto max-w-7xl">
      <BackLink href="/itinerary">Itinerary</BackLink>
      <PageHeader title="New itinerary" sub="The day's errands for the people you send." />
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <NewItinerary />
      </Suspense>
    </div>
  );
}

async function NewItinerary() {
  const admin = await getCurrentAdmin();
  if (!admin.can("itinerary", "create")) {
    return <EmptyState title="You can't make itineraries">Ask the Super Admin for the Itinerary Create permission.</EmptyState>;
  }
  const [choices, busy, office] = await Promise.all([
    loadChoices().catch(() => null), loadBusy().catch(() => null), loadOfficePlace().catch(() => ""),
  ]);
  if (!choices || !busy) return <EmptyState title="Couldn't load employees and vehicles">Refresh the page to try again.</EmptyState>;
  return (
    <ItineraryForm today={todayInManila()} employees={choices.employees} vehicles={choices.vehicles}
      outOfService={choices.outOfService} busy={busy}
      canSuggest={canSuggestOrder()} office={office} />
  );
}
