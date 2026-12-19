// Itinerary rules shared by the form, the Server Actions and the PDF (ITIN-*). No database access.
import { addDays } from "./cutoffs";
import { formatClock, formatDayMonth, todayInManila } from "./dates";

export const MAX_STOPS = 10;

// ITIN-2 to ITIN-4. The database raises the same sentences.
export const PAST_DATE_MESSAGE = "Pick today or a later date.";
export const MOBILE_MESSAGE = "Enter a mobile number like 0917 123 4567.";
export const STOP_LIMIT_MESSAGE = `An itinerary holds at most ${MAX_STOPS} stops. Make a second itinerary.`;

/** ITIN-4. A mobile number as typed, with spaces and dashes taken out: "0917-123 4567" → "09171234567". */
export const cleanMobile = (typed: string) => typed.replace(/[\s-]/g, "");

/** ITIN-4. An 11-digit mobile number starting with 09, after cleanup. */
export const isMobile = (digits: string) => /^09\d{9}$/.test(digits);

/** ITIN-4. "09171234567" → "0917 123 4567". Anything else is shown as it is. */
export const formatMobile = (digits: string) =>
  isMobile(digits) ? `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}` : digits;

/** ITIN-6. An itinerary can be changed until the end of its date, Manila time. */
export const isEditable = (date: string, now: Date = new Date()) => date >= todayInManila(now);

/** ITIN-6. Move up, Move down and dragging: the item at `from` taken out and put in at `to`; the same list when either is out of range or they match. */
export function moveTo<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

// ITIN-5. What the list filters by. A blank date or employee means everyone; Archived swaps the list for the archived ones.
// Upcoming is today on; Past is before today. A date range replaces Upcoming and Past.
export type ListFilters = { from: string; to: string; employee: string; archived: boolean; past: boolean };

/** ITIN-5. Whether a list row passes the filters: its date within the range (both ends included), or Upcoming or Past
 * when no range is set, and the employee among its people. */
export function inListFilters(row: { date: string; employeeIds: string[]; archived: boolean }, f: ListFilters, today: string): boolean {
  const ranged = Boolean(f.from || f.to);
  return row.archived === f.archived
    && (ranged || (f.past ? row.date < today : row.date >= today))
    && (!f.from || row.date >= f.from)
    && (!f.to || row.date <= f.to)
    && (!f.employee || row.employeeIds.includes(f.employee));
}

/** ITIN-5. The list grouped by day: days oldest first (newest first for Past), each day's itineraries by Departure time,
 * those without a time last. Only the first `limit` itineraries, after sorting. */
export function agendaDays<T extends { date: string; departure: string | null }>(rows: T[], newestFirst: boolean, limit = Infinity): [string, T[]][] {
  const sorted = [...rows].sort((a, b) =>
    (newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date))
    || (a.departure ?? "99").localeCompare(b.departure ?? "99"));
  const days = new Map<string, T[]>();
  for (const row of sorted.slice(0, limit)) days.set(row.date, [...(days.get(row.date) ?? []), row]);
  return [...days];
}

/** ITIN-5. A day's heading on the list: Today, Tomorrow, Yesterday, or "Dec 11". */
export function dayHeading(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return formatDayMonth(date);
}

// ITIN-8. Only Google place IDs are kept: letters, digits, "-" and "_", as the database checks.
export const isPlaceId = (value: string) => value.length <= 1000 && /^[A-Za-z0-9_-]+$/.test(value);

/** ITIN-8. An "Open in Google Maps" link with directions to a place. Maps URLs need no key and aren't billed;
 * `destination` is required next to the place ID, so it takes the Google name looked up on screen. */
export const directionsUrl = (placeId: string, name: string) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: name, destination_place_id: placeId, travelmode: "driving" })}`;

/** An itinerary on some date, as the warnings need it: who is on it and which vehicle. */
export type BusyItinerary = {
  id: string;
  date: string;
  departure: string | null;
  vehicleId: string | null;
  peopleIds: string[];
  /** "First Last", for naming it in a warning. */
  people: string[];
  archived: boolean;
};

/** How a warning names the other itinerary: "the 8:00 AM itinerary with Ana Reyes, Ben Cruz". */
const nameOf = (o: BusyItinerary) =>
  `the ${o.departure ? `${formatClock(o.departure)} ` : ""}itinerary with ${o.people.join(", ")}`;

/**
 * ITIN-7. Warnings, not blocks, for an itinerary being saved: an employee or the vehicle is on another
 * itinerary that day, or the vehicle is Out of service. `others` may hold any dates and archived
 * itineraries; those are ignored. Pass `selfId` on edit so an itinerary isn't warned against itself.
 */
export function itineraryWarnings(args: {
  date: string;
  people: { id: string; name: string }[];
  vehicle: { id: string; name: string; outOfService: boolean } | null;
  others: BusyItinerary[];
  selfId?: string;
}): string[] {
  const { date, people, vehicle, others, selfId } = args;
  const same = others.filter((o) => o.date === date && !o.archived && o.id !== selfId);
  const warnings: string[] = [];
  for (const o of same) {
    for (const p of people) if (o.peopleIds.includes(p.id)) warnings.push(`${p.name} is also on ${nameOf(o)}.`);
    if (vehicle && o.vehicleId === vehicle.id) warnings.push(`${vehicle.name} is also on ${nameOf(o)}.`);
  }
  if (vehicle?.outOfService) warnings.push(`${vehicle.name} is Out of service.`);
  return warnings;
}

// ITIN-9. Suggest order. Google's Routes API (`computeRoutes` with `optimizeWaypointOrder`) orders the stops between the
// start and the end. This part builds the request and reads the reply; the Server Action only sends it.
export const SUGGEST_NEEDS_PLACES = "Add a place to every stop to suggest an order.";
export const SUGGEST_NEEDS_START = "Set the Office place in Employer settings, or pick a start.";
export const SUGGEST_NEEDS_END = "Pick an end, or choose Finish at the last stop, to suggest an order.";
export const SUGGEST_FAILED = "Google couldn't suggest an order. Try again, or order the stops yourself.";

/** What Suggest order needs: place IDs for the start, the end (not used with "Finish at the last stop") and each stop, in the current order. */
export type SuggestInput = { start: string; end: string; finishAtLastStop: boolean; stops: string[] };

/** ITIN-9. The sentence saying what is missing, or null when Google can be asked. */
export function suggestProblem({ start, end, finishAtLastStop, stops }: SuggestInput): string | null {
  if (!stops.length || !stops.every(isPlaceId)) return SUGGEST_NEEDS_PLACES;
  if (!isPlaceId(start)) return SUGGEST_NEEDS_START;
  if (!finishAtLastStop && !isPlaceId(end)) return SUGGEST_NEEDS_END;
  return null;
}

/**
 * ITIN-9. The Routes `computeRoutes` body for place IDs: the start is the origin, the end (or the current last stop,
 * with "Finish at the last stop") is the destination, and the other stops are the intermediates Google may reorder.
 * Google only reorders from two intermediates up, so a smaller list is sent as it is.
 */
export function routesRequest({ start, end, finishAtLastStop, stops }: SuggestInput) {
  const middle = finishAtLastStop ? stops.slice(0, -1) : stops;
  return {
    origin: { placeId: start },
    destination: { placeId: finishAtLastStop ? stops[stops.length - 1] : end },
    intermediates: middle.map((placeId) => ({ placeId })),
    travelMode: "DRIVE",
    optimizeWaypointOrder: middle.length >= 2,
  };
}

/** The `X-Goog-FieldMask` the reply needs. Without `optimizedIntermediateWaypointIndex` Google refuses the request. */
export const ROUTES_FIELD_MASK = "routes.optimizedIntermediateWaypointIndex,routes.duration";

/** ITIN-9. A suggested order: each entry is the current position of the stop that goes there, and the total drive time in seconds. */
export type Suggestion = { order: number[]; seconds: number };

/**
 * ITIN-9. Reads Google's reply for `stopCount` stops: the new order of all the stops (with "Finish at the last stop" the
 * last stop stays last) and the total drive time. Null when the reply has no route, no usable duration, or no order
 * where one was asked for, or an order that isn't each middle stop once.
 */
export function readRoutesReply(reply: unknown, stopCount: number, finishAtLastStop: boolean): Suggestion | null {
  const route = (reply as { routes?: { optimizedIntermediateWaypointIndex?: unknown; duration?: unknown }[] } | null)?.routes?.[0];
  const seconds = route ? durationSeconds(route.duration) : null;
  if (!route || seconds === null) return null;
  const middle = finishAtLastStop ? stopCount - 1 : stopCount;
  const given = route.optimizedIntermediateWaypointIndex;
  const order = given === undefined && middle < 2 ? Array.from({ length: middle }, (_, i) => i) : given;
  if (!Array.isArray(order) || order.length !== middle || !isPermutation(order)) return null;
  return { order: finishAtLastStop ? [...order, middle] : order, seconds };
}

// Google writes a duration as seconds with an "s", like "1860s" or "1860.5s".
function durationSeconds(duration: unknown): number | null {
  const match = typeof duration === "string" ? /^(\d+(?:\.\d+)?)s$/.exec(duration) : null;
  return match ? Number(match[1]) : null;
}

const isPermutation = (order: unknown[]) =>
  order.every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < order.length) && new Set(order).size === order.length;

/** ITIN-9. The items in the suggested order. Each item keeps its own fields, so a stop's typed time goes with it. An order that doesn't fit leaves the list as it is. */
export function applyOrder<T>(items: T[], order: number[]): T[] {
  return order.length === items.length && isPermutation(order) ? order.map((from) => items[from]) : items;
}

/** ITIN-9. Drive time to the nearest minute: "45 min", "1 h 25 min", "2 h". */
export function formatDriveTime(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}

// ITIN-13. Route map. Which places get a pin, and the order the route runs through them.
/** A pin on the route map. `number` is the stop's own number in the Stops list. One `startEnd` pin stands for a start and end at the same place. */
export type RoutePin = { kind: "start" | "end" | "startEnd" | "stop"; placeId: string; number?: number };

/**
 * ITIN-13. The pins, the place IDs the route runs through in order (empty under two different places), and the numbers of the stops with
 * no place. Stops with no place get no pin and keep their numbers. With "Finish at the last stop" there is no End pin
 * and the route ends at the last stop that has a place.
 */
export function routeMap({ start, end, finishAtLastStop, stops }: SuggestInput) {
  const placed = stops.flatMap((placeId, i) => (isPlaceId(placeId) ? [{ kind: "stop" as const, placeId, number: i + 1 }] : []));
  const first = isPlaceId(start) ? start : "";
  const last = !finishAtLastStop && isPlaceId(end) ? end : "";
  const pins: RoutePin[] = [
    ...(first ? [{ kind: first === last ? "startEnd" as const : "start" as const, placeId: first }] : []),
    ...placed,
    ...(last && last !== first ? [{ kind: "end" as const, placeId: last }] : []),
  ];
  const route = [first, ...placed.map((p) => p.placeId), last].filter(Boolean);
  return {
    pins,
    // A start and end at the same place with no stop placed yet is one point, not a route.
    route: new Set(route).size < 2 ? [] : route,
    noPlace: stops.flatMap((placeId, i) => (isPlaceId(placeId) ? [] : [i + 1])),
  };
}

/** ITIN-13. "Stop 2 has no place, so it isn't on the map." or "Stops 2 and 4 have no place, so they aren't on the map." Empty for none. */
export function noPlaceLine(numbers: number[]): string {
  if (!numbers.length) return "";
  if (numbers.length === 1) return `Stop ${numbers[0]} has no place, so it isn't on the map.`;
  return `Stops ${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]} have no place, so they aren't on the map.`;
}

// ITIN-13. The driving line. The same Routes `computeRoutes` as Suggest order, in the current order with no reorder, so it
// bills as Compute Routes Essentials. This part builds the request and reads the reply; the Server Action only sends it.
export const ROUTE_FAILED = "Google couldn't draw the route.";

/** ITIN-13. The `computeRoutes` body for the place IDs a route runs through (`routeMap`'s `route`, at least two). */
export function lineRequest(route: string[]) {
  return {
    origin: { placeId: route[0] },
    destination: { placeId: route[route.length - 1] },
    intermediates: route.slice(1, -1).map((placeId) => ({ placeId })),
    travelMode: "DRIVE",
  };
}

/** The `X-Goog-FieldMask` for the line: the encoded line and the total drive time. */
export const LINE_FIELD_MASK = "routes.polyline.encodedPolyline,routes.duration";

/** ITIN-13. The encoded line and the total drive time in seconds. Null when the reply has no route, no line or no usable duration. */
export function readLineReply(reply: unknown): { line: string; seconds: number } | null {
  const route = (reply as { routes?: { polyline?: { encodedPolyline?: unknown }; duration?: unknown }[] } | null)?.routes?.[0];
  const line = route?.polyline?.encodedPolyline;
  const seconds = route ? durationSeconds(route.duration) : null;
  return typeof line === "string" && line && seconds !== null ? { line, seconds } : null;
}
