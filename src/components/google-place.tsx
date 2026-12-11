"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { APIProvider, useMapsLibrary } from "@vis.gl/react-google-maps";
import { ArrowUpRight, MapPin } from "iconoir-react";
import { btnSecondary, nameLink } from "@/components/ui";
import { directionsUrl } from "@/lib/itinerary";

// ITIN-8, ITIN-11. Google places through the Maps JavaScript API and Places API (New), with no map on screen.
// Only the place ID is posted and saved; Google's name is looked up live and never saved (Google's terms).
const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
export const NOT_SET_UP = "Google Maps isn't set up yet.";
export const googleMapsReady = Boolean(KEY);

// ITIN-13. The route map needs a Map ID too: Advanced Markers don't work without one. `DEMO_MAP_ID` works locally.
export const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? "";
export const routeMapReady = Boolean(KEY && MAP_ID);

// What Google gave for each place on this page, so a place is asked for once. Kept in memory only and never posted or
// saved (ITIN-8). Gone on reload.
type Found = { name: string | null; location: google.maps.LatLngLiteral | null };
const found = new Map<string, Found>();
const asking = new Map<string, Promise<void>>();

// ITIN-13. One Place Details call for the name and the location: both bill as Place Details Pro, the SKU the name alone uses.
const read = (place: google.maps.places.Place): Promise<Found> =>
  place.fetchFields({ fields: ["displayName", "location"] })
    .then(() => ({ name: place.displayName ?? null, location: place.location?.toJSON() ?? null }), () => ({ name: null, location: null }));

function lookUp(places: google.maps.PlacesLibrary, id: string) {
  if (!asking.has(id)) asking.set(id, read(new places.Place({ id })).then((f) => { found.set(id, f); }));
  return asking.get(id)!;
}

/** Loads the Maps JavaScript API once for the parts inside. Without a browser key it renders the parts as they are. */
export function GoogleMaps({ children }: { children: React.ReactNode }) {
  return KEY ? <APIProvider apiKey={KEY} region="PH" language="en">{children}</APIProvider> : children;
}

/** "Google Maps isn't set up yet." when there's no browser key, else nothing. */
export function GoogleMapsNote() {
  return KEY ? null : <p className="text-sm text-slate">{NOT_SET_UP}</p>;
}

/** Looks up each place ID once. The result gives what Google found for a place, or undefined while it is still looking. */
export function usePlaces(ids: string[]) {
  const places = useMapsLibrary("places");
  const [, setVersion] = useState(0);
  const key = ids.join(); // place IDs have no commas (isPlaceId)
  useEffect(() => {
    const missing = key.split(",").filter((id) => id && !found.has(id));
    if (!places || !missing.length) return;
    let live = true;
    Promise.all(missing.map((id) => lookUp(places, id))).then(() => { if (live) setVersion((v) => v + 1); });
    return () => { live = false; };
  }, [places, key]);
  return (id: string) => found.get(id);
}

function usePlaceName(placeId: string) {
  const place = usePlaces([placeId])(placeId);
  return place ? { name: place.name, loading: false } : { name: null, loading: true };
}

/** A saved place: its Google name and "Open in Google Maps". Nothing without a browser key. */
export function PlaceView({ placeId }: { placeId: string }) {
  return KEY && placeId ? <PlaceLine placeId={placeId} /> : null;
}

/** A place's Google name as text, or `fallback` while there is none (no place, no browser key, still loading). */
export function PlaceName({ placeId, fallback }: { placeId: string; fallback: string }) {
  return KEY && placeId ? <LiveName placeId={placeId} fallback={fallback} /> : fallback;
}

function LiveName({ placeId, fallback }: { placeId: string; fallback: string }) {
  return usePlaceName(placeId).name ?? fallback;
}

// With `children` (Change place) it is boxed like a field, the button at its right.
function PlaceLine({ placeId, children }: { placeId: string; children?: React.ReactNode }) {
  const { name, loading } = usePlaceName(placeId);
  return (
    <div className={`flex items-center gap-3 text-sm text-ink ${children ? "min-h-12 rounded-md border border-line bg-surface py-2 pr-2 pl-3" : ""}`}>
      <MapPin width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-slate" />
      <div className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{loading ? "Looking up the place…" : name ?? "Couldn't load this place from Google. Pick it again."}</span>
        {name ? (
          <a href={directionsUrl(placeId, name)} target="_blank" rel="noreferrer" className={`${nameLink} flex w-fit items-center gap-1`}>
            Open in Google Maps
            <ArrowUpRight width={14} height={14} strokeWidth={1.5} aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** A place field: Google's search box, or the picked place with Change place. Posts the place ID under `name`.
 * Without a browser key only the saved place ID is posted, so saving keeps it. */
export function PlaceField({ id, name, label, defaultValue = "", onChange }: {
  id: string; name: string; label: string; defaultValue?: string; onChange?: (placeId: string) => void;
}) {
  const [placeId, setPlaceId] = useState(defaultValue);
  const pick = (next: string) => { setPlaceId(next); onChange?.(next); };
  return (
    <>
      <input type="hidden" name={name} value={placeId} />
      {!KEY ? null : placeId ? (
        <PlaceLine placeId={placeId}>
          <button type="button" className={`${btnSecondary} shrink-0`} aria-label={`Change ${label}`} onClick={() => pick("")}>Change place</button>
        </PlaceLine>
      ) : (
        <PlaceSearch id={id} label={label} onPick={pick} />
      )}
    </>
  );
}

// Google's Place Autocomplete element, limited to the Philippines. It shows Google's attribution and handles the
// session token; the first fetchFields on the picked place ends the session (research.md §1).
function PlaceSearch({ id, label, onPick }: { id: string; label: string; onPick: (placeId: string) => void }) {
  const places = useMapsLibrary("places");
  const box = useRef<HTMLDivElement>(null);
  const picked = useEffectEvent(onPick);
  useEffect(() => {
    if (!places || !box.current) return;
    const element = new places.PlaceAutocompleteElement({ includedRegionCodes: ["ph"], placeholder: "Search Google Maps" });
    element.id = id;
    element.setAttribute("aria-label", label);
    element.style.width = "100%";
    // Follow the app's theme, not the computer's, and look like the other fields (Google defaults to `light dark`).
    Object.assign(element.style, {
      colorScheme: "inherit", backgroundColor: "var(--color-surface)", color: "var(--color-ink)",
      border: "1px solid var(--color-line)", borderRadius: "0.375rem",
    });
    const select = async ({ placePrediction }: google.maps.places.PlacePredictionSelectEvent) => {
      const place = placePrediction.toPlace();
      found.set(place.id, await read(place));
      picked(place.id);
    };
    element.addEventListener("gmp-select", select);
    box.current.replaceChildren(element);
    return () => { element.removeEventListener("gmp-select", select); element.remove(); };
  }, [places, id, label]);
  return (
    <div className="min-h-12">
      {places ? null : <p className="py-3 text-sm text-slate">Loading Google Maps…</p>}
      <div ref={box} />
    </div>
  );
}
