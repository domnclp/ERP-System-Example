"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AdvancedMarker, ColorScheme, Map as GoogleMap, useMap } from "@vis.gl/react-google-maps";
import { HomeSimple, MapPin, TriangleFlag } from "iconoir-react";
import { card } from "@/components/ui";
import { noPlaceLine, routeMap, type RoutePin, type SuggestInput } from "@/lib/itinerary";
import { MAP_ID, routeMapReady, usePlaces } from "./google-place";

const iconProps = { width: 16, height: 16, strokeWidth: 1.5, "aria-hidden": true } as const;
// Metro Manila, until the pins are known.
const MANILA = { lat: 14.6, lng: 121.05 };

// The map follows the app's theme (data-theme on <html>), not the computer's.
const watchTheme = (change: () => void) => {
  const watcher = new MutationObserver(change);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => watcher.disconnect();
};
const isDark = () => document.documentElement.dataset.theme === "dark";

const pinLabel = (pin: RoutePin) =>
  pin.kind === "stop" ? `Stop ${pin.number}` : pin.kind === "startEnd" ? "Start and End" : pin.kind === "start" ? "Start" : "End";

/**
 * ITIN-13. The Route card: a live Google map with a pin for the start, each stop with a place, and the end. Nothing
 * without the browser key or a Map ID. `isOn` highlights the pin shown in the editor; `onPick` makes pins clickable.
 */
export function RouteMap(props: { route: SuggestInput; isOn?: (pin: RoutePin) => boolean; onPick?: (pin: RoutePin) => void; className?: string }) {
  return routeMapReady ? <RouteCard {...props} /> : null;
}

function RouteCard({ route, isOn, onPick, className = "" }: { route: SuggestInput; isOn?: (pin: RoutePin) => boolean; onPick?: (pin: RoutePin) => void; className?: string }) {
  const { pins, noPlace } = routeMap(route);
  const find = usePlaces(pins.map((p) => p.placeId));
  const dark = useSyncExternalStore(watchTheme, isDark, () => false);
  // A place Google can't find gets no pin.
  const shown = pins.flatMap((pin) => {
    const at = find(pin.placeId)?.location;
    return at ? [{ pin, at }] : [];
  });
  const missing = noPlaceLine(noPlace);

  return (
    <section aria-labelledby="route-heading" className={`${card} grid gap-3 p-5 ${className}`}>
      <h2 id="route-heading" className="flex items-center gap-3 font-semibold text-ink">
        <span className="grid size-8 place-items-center rounded-md bg-copy-2 text-link"><MapPin {...iconProps} /></span>
        Route
      </h2>
      {/* The map is drawn again when the theme changes: Google sets the colour scheme only when a map is made. */}
      <GoogleMap key={dark ? "dark" : "light"} mapId={MAP_ID} colorScheme={dark ? ColorScheme.DARK : ColorScheme.LIGHT}
        className="h-80 w-full overflow-hidden rounded-md" defaultCenter={MANILA} defaultZoom={11} mapTypeControl={false} streetViewControl={false}>
        {shown.map(({ pin, at }) => {
          const on = isOn?.(pin) ?? false;
          return (
            <AdvancedMarker key={`${pin.kind}-${pin.number ?? ""}`} position={at} title={pinLabel(pin)} anchorLeft="-50%" anchorTop="-50%"
              zIndex={on ? 2 : 1} onClick={onPick ? () => onPick(pin) : undefined}>
              <span className={`grid place-items-center rounded-full border-2 shadow-float ${on ? "size-10 ring-3 ring-link" : "size-8"} ${pin.kind === "stop"
                ? "border-surface bg-navy-800 text-sm font-semibold text-on-navy" : "border-line-strong bg-surface text-slate"}`}>
                {pin.kind === "stop" ? pin.number : pin.kind === "end" ? <TriangleFlag {...iconProps} /> : <HomeSimple {...iconProps} />}
              </span>
            </AdvancedMarker>
          );
        })}
        <FitPins points={shown.map((s) => s.at)} />
      </GoogleMap>
      {/* Ticket 02 puts the drive time here, above the no-place line. */}
      {missing ? <p className="text-sm text-slate">{missing}</p> : null}
    </section>
  );
}

// Fits the map to the pins whenever they change. The admin's own pan and zoom stay until then.
function FitPins({ points }: { points: google.maps.LatLngLiteral[] }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    const at: google.maps.LatLngLiteral[] = JSON.parse(key);
    if (!map || !at.length) return;
    if (at.length === 1) {
      map.setCenter(at[0]);
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    at.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 48);
  }, [map, key]);
  return null;
}
