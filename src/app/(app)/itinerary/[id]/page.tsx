import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { GoogleMaps, GoogleMapsNote, PlaceView } from "@/components/google-place";
import { RouteMap } from "@/components/route-map";
import { btnOutline, card } from "@/components/ui";
import { Download } from "@material-symbols-svg/react/w300";
import { getCurrentAdmin } from "@/lib/auth";
import { formatClock, formatLongDate, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { formatMobile, isEditable } from "@/lib/itinerary";
import { canSuggestOrder, loadBusy, loadChoices, loadItinerary, loadOfficePlace } from "../data";
import { ArchiveItineraryButton } from "../controls";
import { ItineraryForm } from "../itinerary-form";

export const metadata: Metadata = { title: "Itinerary · Example ERP" };

type Props = PageProps<"/itinerary/[id]">;

export default function ItineraryDetailPage({ params }: Props) {
  return (
    // Centered like the itinerary form's design (design/itinerary.md).
    <div className="mx-auto max-w-7xl">
      <BackLink href="/itinerary">Itinerary</BackLink>
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <ItineraryDetail params={params} />
      </Suspense>
    </div>
  );
}

// ITIN-6. An itinerary: the edit form until the end of its date, Manila time; read-only from the next day,
// when it's archived, or without Itinerary Edit. Itinerary Archive archives and restores it at any time.
async function ItineraryDetail({ params }: Pick<Props, "params">) {
  const [{ id }, admin] = await Promise.all([params, getCurrentAdmin()]);
  if (!admin.can("itinerary", "view")) {
    return <EmptyState title="You don't have access to Itinerary">Ask the Super Admin if you need access.</EmptyState>;
  }
  if (!isId(id)) notFound();
  const itinerary = await loadItinerary(id).catch(() => null);
  if (!itinerary) {
    return <EmptyState title="Couldn't open this itinerary">{"Go back to Itinerary and open it again. If it keeps failing, the link may be wrong."}</EmptyState>;
  }

  const archived = Boolean(itinerary.archived_at);
  // ITIN-11. Without the browser key, places are left out and the page says so.
  const mapsReady = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
  // ITIN-13. The Route card shows only with the browser key and a Map ID, as RouteMap decides; without it there's no right column.
  const routeReady = mapsReady && Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID);
  const editable = isEditable(itinerary.itinerary_date) && !archived && admin.can("itinerary", "edit");
  const names = itinerary.people.join(", ");
  const title = formatLongDate(itinerary.itinerary_date);
  // ITIN-10. The PDF, A4 first, shown with Itinerary Export, on any date and when archived.
  const actions = (
    <>
      {admin.can("itinerary", "export") ? (
        <>
          <a href={`/itinerary/${id}/pdf?paper=a4`} download className={btnOutline}><Download width={16} height={16} aria-hidden="true" />Download A4</a>
          <a href={`/itinerary/${id}/pdf?paper=a6`} download className={btnOutline}><Download width={16} height={16} aria-hidden="true" />Download A6</a>
        </>
      ) : null}
      {admin.can("itinerary", "delete") ? <ArchiveItineraryButton id={id} label={names} archived={archived} /> : null}
    </>
  );
  const why = archived
    ? "This itinerary is archived. Restore it to change it."
    : !isEditable(itinerary.itinerary_date)
      ? "The date has passed, so this itinerary can't be changed. It can still be archived and restored."
      : !admin.can("itinerary", "edit")
        ? "You can read this itinerary. Changing it needs the Itinerary Edit permission."
        : null;

  if (editable) {
    const [choices, busy, office] = await Promise.all([
      loadChoices().catch(() => null), loadBusy().catch(() => null), loadOfficePlace().catch(() => ""),
    ]);
    if (!choices || !busy) return <EmptyState title="Couldn't load employees and vehicles">Refresh the page to try again.</EmptyState>;
    // A person who has since separated, or a vehicle that is archived, stays on the form so it shows what was saved.
    const employees = [...choices.employees];
    itinerary.employee_ids.forEach((employee, i) => {
      if (!employees.some((e) => e.value === employee)) employees.push({ value: employee, label: itinerary.people[i] });
    });
    const vehicles = [...choices.vehicles];
    if (itinerary.vehicle_id && !vehicles.some((v) => v.value === itinerary.vehicle_id)) {
      vehicles.push({ value: itinerary.vehicle_id, label: itinerary.vehicle ?? "Vehicle", hint: "No longer active" });
    }
    return (
      <>
        <PageHeader title={title} sub="Change the day's errands until the end of the date." actions={actions} />
        <ItineraryForm
          today={todayInManila()}
          office={office}
          employees={employees}
          vehicles={vehicles}
          outOfService={choices.outOfService}
          busy={busy}
          canSuggest={canSuggestOrder()}
          selfId={id}
          saved={{
            id,
            date: itinerary.itinerary_date,
            departure: itinerary.departure_time?.slice(0, 5) ?? "",
            vehicle: itinerary.vehicle_id ?? "",
            people: itinerary.employee_ids,
            start: itinerary.start_place_id ?? "",
            end: itinerary.end_place_id ?? "",
            finishAtLastStop: itinerary.finish_at_last_stop,
            stops: itinerary.stopList.map((s) => ({
              time: s.stop_time?.slice(0, 5) ?? "",
              purpose: s.purpose,
              contactPerson: s.contact_person ?? "",
              contactNumber: formatMobile(s.contact_number ?? ""),
              instructions: s.instructions ?? "",
              place: s.place_id ?? "",
              address: s.address ?? "",
            })),
          }}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={title}
        sub={why}
        actions={<>{archived ? <Status tone="grey">Archived</Status> : null}{actions}</>}
      />
      <GoogleMaps>
      {/* ITIN-13. From lg the Route card sits in a sticky right column beside the day and the stops; below lg, between them. */}
      <div className={`grid gap-6 ${routeReady ? "lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr]" : ""}`}>
        <section className={`${card} grid gap-5 p-5 sm:p-6`}>
          <h2 className="font-display text-xl font-extrabold text-heading">The day</h2>
          <dl className="grid gap-5 sm:grid-cols-3">
            <Fact term="Departure time">{itinerary.departure_time ? formatClock(itinerary.departure_time) : "Not set"}</Fact>
            <Fact term="Vehicle">{itinerary.vehicle ?? "No vehicle"}</Fact>
            <Fact term="People">{names}</Fact>
          </dl>
          <GoogleMapsNote />
          {mapsReady ? (
            <dl className="grid gap-5 sm:grid-cols-2">
              <Fact term="Start">{itinerary.start_place_id ? <PlaceView placeId={itinerary.start_place_id} /> : "Not set"}</Fact>
              <Fact term="End">
                {itinerary.finish_at_last_stop ? "Finish at the last stop"
                  : itinerary.end_place_id ? <PlaceView placeId={itinerary.end_place_id} /> : "Not set"}
              </Fact>
            </dl>
          ) : null}
        </section>
        <RouteMap className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start" route={{
          start: itinerary.start_place_id ?? "", end: itinerary.end_place_id ?? "",
          finishAtLastStop: itinerary.finish_at_last_stop, stops: itinerary.stopList.map((s) => s.place_id ?? ""),
        }} />
        <section className="grid content-start gap-4">
          <h2 className="font-display text-xl font-extrabold text-heading">Stops</h2>
          <ol className="grid gap-4">
            {itinerary.stopList.map((s) => (
              <li key={s.position} className={`${card} grid gap-4 p-5 sm:p-6`}>
                <h3 className="font-semibold text-ink">Stop {s.position}</h3>
                <dl className="grid gap-5 sm:grid-cols-[10rem_1fr]">
                  <Fact term="Time">{s.stop_time ? formatClock(s.stop_time) : "Not set"}</Fact>
                  <Fact term="Purpose">{s.purpose}</Fact>
                  {s.address ? <Fact term="Address">{s.address}</Fact> : null}
                  <Fact term="Contact">{[s.contact_person, s.contact_number && formatMobile(s.contact_number)].filter(Boolean).join(", ") || "Not set"}</Fact>
                  {s.instructions ? <Fact term="Instructions">{s.instructions}</Fact> : null}
                </dl>
                {s.place_id ? <PlaceView placeId={s.place_id} /> : null}
              </li>
            ))}
          </ol>
        </section>
      </div>
      </GoogleMaps>
    </>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <dt className="text-sm font-medium text-ink">{term}</dt>
      <dd className="text-sm whitespace-pre-line text-ink">{children}</dd>
    </div>
  );
}
