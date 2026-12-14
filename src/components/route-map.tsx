"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { AdvancedMarker, ColorScheme, Map as GoogleMap, Polyline, useMap } from "@vis.gl/react-google-maps";
import { HomeSimple, MapPin, TriangleFlag } from "iconoir-react";
import { card } from "@/components/ui";
import { formatDriveTime, noPlaceLine, ROUTE_FAILED, routeMap, type RoutePin, type SuggestInput } from "@/lib/itinerary";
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

/** The driving line and drive time, an error, or null for no line (no server key, or fewer than two points). */
type Line = { line: string; seconds: number } | { error: string } | null;
type Props = { route: SuggestInput; isOn?: (pin: RoutePin) => boolean; onPick?: (pin: RoutePin) => void; className?: string };

/**
 * ITIN-13. The Route card: a live Google map with a pin for the start, each stop with a place, and the end, and the driving
 * line from `/itinerary/route-line`. Nothing without the browser key or a Map ID. `isOn` highlights the pin shown in the editor; `onPick`
 * makes pins clickable.
 */
export function RouteMap(props: Props) {
  return routeMapReady ? <RouteCard {...props} /> : null;
}

function RouteCard({ route, isOn, onPick, className = "" }: Props) {
  const { pins, noPlace, route: path } = routeMap(route);
  const line = useLine(route, path.join());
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
        {line && "line" in line ? <Polyline encodedPath={line.line} strokeColor={linkColour()} strokeWeight={5} strokeOpacity={0.85} /> : null}
        <FitPins points={shown.map((s) => s.at)} />
      </GoogleMap>
      {line && "seconds" in line ? <p className="text-sm font-medium text-ink">{formatDriveTime(line.seconds)} of driving</p> : null}
      {line && "error" in line ? <p className="text-sm text-slate">{line.error}</p> : null}
      {missing ? <p className="text-sm text-slate">{missing}</p> : null}
    </section>
  );
}

// Fits the map to the pins whenever a pin is added, removed or moved on the map. The admin's own pan and zoom stay until then,
// so Move up and Move down, which only renumber the pins, keep them.
function FitPins({ points }: { points: google.maps.LatLngLiteral[] }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat},${p.lng}`).sort().join("|");
  useEffect(() => {
    const at = key ? key.split("|").map((p) => { const [lat, lng] = p.split(",").map(Number); return { lat, lng }; }) : [];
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

// The theme's link colour. Read only once a line has come back, so only in the browser; the map is drawn again on a theme change.
const linkColour = () => getComputedStyle(document.documentElement).getPropertyValue("--link").trim();

// Asks for the line about a second after the last change to the route's points. A reply for points that have changed since
// is dropped. The last line stays on screen until the new one comes back, so the map doesn't flicker.
function useLine(route: SuggestInput, path: string): Line {
  const [line, setLine] = useState<Line>(null);
  // A failed or signed-out reply isn't JSON, so it lands in the catch below.
  const ask = useEffectEvent((): Promise<Line> =>
    fetch("/itinerary/route-line", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(route) })
      .then((response) => response.json()));
  useEffect(() => {
    if (!path) return;
    let live = true;
    const wait = setTimeout(() => {
      ask().catch((): Line => ({ error: ROUTE_FAILED })).then((reply) => { if (live) setLine(reply); });
    }, 1000);
    return () => { live = false; clearTimeout(wait); };
  }, [path]);
  return path ? line : null;
}
