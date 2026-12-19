import { describe, expect, it } from "vitest";
import { agendaDays, applyOrder, cleanMobile, dayHeading, directionsUrl, formatDriveTime, formatMobile, inListFilters, isEditable, isMobile, isPlaceId, itineraryWarnings, lineRequest, MAX_STOPS, moveTo, noPlaceLine, readLineReply, readRoutesReply, routeMap, routesRequest, STOP_LIMIT_MESSAGE, SUGGEST_NEEDS_END, SUGGEST_NEEDS_PLACES, SUGGEST_NEEDS_START, suggestProblem, type BusyItinerary } from "./itinerary";

describe("mobile numbers (ITIN-4)", () => {
  it.each([
    ["09171234567", "09171234567"],
    ["0917 123 4567", "09171234567"],
    ["0917-123-4567", "09171234567"],
    [" 0917 - 123 4567 ", "09171234567"],
  ])("cleans %j", (typed, digits) => {
    expect(cleanMobile(typed)).toBe(digits);
  });

  it.each([
    ["09171234567", true],
    ["0917123456", false],
    ["091712345678", false],
    ["08171234567", false],
    ["+639171234567", false],
    ["0917l234567", false],
    ["", false],
  ])("checks %j", (digits, ok) => {
    expect(isMobile(digits)).toBe(ok);
  });

  it("formats a mobile number in three groups", () => {
    expect(formatMobile("09171234567")).toBe("0917 123 4567");
    expect(formatMobile("12345")).toBe("12345");
  });
});

describe("stop limit (ITIN-3)", () => {
  it("allows 10 stops and says what to do past that", () => {
    expect(MAX_STOPS).toBe(10);
    expect(STOP_LIMIT_MESSAGE).toBe("An itinerary holds at most 10 stops. Make a second itinerary.");
  });
});

describe("editable rule (ITIN-6)", () => {
  // Manila is UTC+8: Dec 8 starts at 16:00 UTC on Dec 7 and ends at 16:00 UTC on Dec 8.
  it.each([
    ["2026-12-08", "2026-12-07T15:59:59Z", true],
    ["2026-12-08", "2026-12-08T15:59:59Z", true],
    ["2026-12-08", "2026-12-08T16:00:00Z", false],
    ["2026-12-09", "2026-12-08T16:00:00Z", true],
    ["2026-12-07", "2026-12-07T16:00:00Z", false],
  ])("an itinerary on %s at %s is editable: %s", (date, now, editable) => {
    expect(isEditable(date, new Date(now))).toBe(editable);
  });
});

describe("moving a stop (ITIN-6)", () => {
  const stops = ["a", "b", "c", "d"];
  it("moves a stop up and down one place", () => {
    expect(moveTo(stops, 1, 0)).toEqual(["b", "a", "c", "d"]);
    expect(moveTo(stops, 1, 2)).toEqual(["a", "c", "b", "d"]);
  });
  it("puts a dragged stop where it is dropped", () => {
    expect(moveTo(stops, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveTo(stops, 3, 1)).toEqual(["a", "d", "b", "c"]);
  });
  it("leaves the list alone at either end or when nothing moves", () => {
    expect(moveTo(stops, 0, -1)).toBe(stops);
    expect(moveTo(stops, 3, 4)).toBe(stops);
    expect(moveTo(stops, 5, 4)).toBe(stops);
    expect(moveTo(stops, 1, 1)).toBe(stops);
  });
  it("doesn't change the list it was given", () => {
    moveTo(stops, 0, 1);
    expect(stops).toEqual(["a", "b", "c", "d"]);
  });
});

describe("list filters (ITIN-5)", () => {
  const row = { date: "2026-12-10", employeeIds: ["e1", "e2"], archived: false };
  const none = { from: "", to: "", employee: "", archived: false, past: false };
  const today = "2026-12-09";
  it("shows active itineraries by default and archived ones under Show archived", () => {
    expect(inListFilters(row, none, today)).toBe(true);
    expect(inListFilters(row, { ...none, archived: true }, today)).toBe(false);
    expect(inListFilters({ ...row, archived: true }, { ...none, archived: true }, today)).toBe(true);
    expect(inListFilters({ ...row, archived: true }, none, today)).toBe(false);
  });
  it("splits Upcoming (today on) from Past (before today)", () => {
    expect(inListFilters({ ...row, date: today }, none, today)).toBe(true);
    expect(inListFilters({ ...row, date: today }, { ...none, past: true }, today)).toBe(false);
    expect(inListFilters({ ...row, date: "2026-12-08" }, none, today)).toBe(false);
    expect(inListFilters({ ...row, date: "2026-12-08" }, { ...none, past: true }, today)).toBe(true);
  });
  it("includes both ends of the date range, which replaces Upcoming and Past", () => {
    expect(inListFilters(row, { ...none, from: "2026-12-10", to: "2026-12-10" }, today)).toBe(true);
    expect(inListFilters(row, { ...none, from: "2026-12-11" }, today)).toBe(false);
    expect(inListFilters(row, { ...none, to: "2026-12-09" }, today)).toBe(false);
    expect(inListFilters({ ...row, date: "2026-11-01" }, { ...none, from: "2026-11-01", to: "2026-11-30" }, today)).toBe(true);
  });
  it("matches any of the people", () => {
    expect(inListFilters(row, { ...none, employee: "e2" }, today)).toBe(true);
    expect(inListFilters(row, { ...none, employee: "e3" }, today)).toBe(false);
  });
});

describe("list days (ITIN-5)", () => {
  const rows = [
    { id: "a", date: "2026-12-10", departure: null },
    { id: "b", date: "2026-12-09", departure: "13:00:00" },
    { id: "c", date: "2026-12-10", departure: "08:00:00" },
    { id: "d", date: "2026-12-09", departure: "07:30:00" },
  ];
  const ids = (days: [string, { id: string }[]][]) => days.map(([date, list]) => [date, list.map((r) => r.id)]);
  it("groups by day, by Departure time with no time last", () => {
    expect(ids(agendaDays(rows, false))).toEqual([["2026-12-09", ["d", "b"]], ["2026-12-10", ["c", "a"]]]);
  });
  it("puts the newest day first for Past", () => {
    expect(ids(agendaDays(rows, true))).toEqual([["2026-12-10", ["c", "a"]], ["2026-12-09", ["d", "b"]]]);
  });
  it("keeps the first itineraries after sorting", () => {
    expect(ids(agendaDays(rows, false, 3))).toEqual([["2026-12-09", ["d", "b"]], ["2026-12-10", ["c"]]]);
  });
  it("names today, tomorrow and yesterday", () => {
    expect([dayHeading("2026-12-09", "2026-12-09"), dayHeading("2026-12-10", "2026-12-09"), dayHeading("2026-12-08", "2026-12-09"), dayHeading("2027-01-05", "2026-12-31")])
      .toEqual(["Today", "Tomorrow", "Yesterday", "Jan 5"]);
  });
});

describe("places (ITIN-8)", () => {
  it("takes Google place IDs only, never names or addresses", () => {
    expect(isPlaceId("ChIJN1t_tDeuEmsRUsoyG83frY4")).toBe(true);
    expect(isPlaceId("Ei0xMy1BIE1haW4gU3QtX2E")).toBe(true);
    expect(isPlaceId("National Museum, Manila")).toBe(false);
    expect(isPlaceId("")).toBe(false);
  });

  it("links to Google Maps directions with the place ID", () => {
    expect(directionsUrl("ChIJabc", "National Museum & Gallery")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=National+Museum+%26+Gallery&destination_place_id=ChIJabc&travelmode=driving",
    );
  });
});

describe("clash warnings (ITIN-7)", () => {
  const ana = { id: "e1", name: "Reyes, Ana" };
  const ben = { id: "e2", name: "Cruz, Ben" };
  const van = { id: "v1", name: "Hiace", outOfService: false };
  const other = (o: Partial<BusyItinerary> = {}): BusyItinerary => ({
    id: "i2", date: "2026-12-10", departure: "08:00:00", vehicleId: null, peopleIds: [], people: ["Ana Reyes", "Carl Diaz"], archived: false, ...o,
  });
  const check = (o: Partial<BusyItinerary>, extra: Partial<Parameters<typeof itineraryWarnings>[0]> = {}) =>
    itineraryWarnings({ date: "2026-12-10", people: [ana, ben], vehicle: van, others: [other(o)], ...extra });

  it("warns, naming the other itinerary, when an employee is on it that day", () => {
    expect(check({ peopleIds: ["e1"] })).toEqual(["Reyes, Ana is also on the 8:00 AM itinerary with Ana Reyes, Carl Diaz."]);
  });

  it("warns when the vehicle is on another itinerary that day", () => {
    expect(check({ vehicleId: "v1", departure: null })).toEqual(["Hiace is also on the itinerary with Ana Reyes, Carl Diaz."]);
  });

  it("warns when the vehicle is Out of service", () => {
    expect(check({}, { vehicle: { ...van, outOfService: true } })).toEqual(["Hiace is Out of service."]);
  });

  it("gives one warning for each clash", () => {
    expect(check({ peopleIds: ["e1", "e2"], vehicleId: "v1" })).toHaveLength(3);
  });

  it("has no warning without a clash, or without a vehicle", () => {
    expect(check({})).toEqual([]);
    expect(check({ vehicleId: "v1" }, { vehicle: null })).toEqual([]);
  });

  it("ignores archived itineraries and other dates", () => {
    expect(check({ peopleIds: ["e1"], vehicleId: "v1", archived: true })).toEqual([]);
    expect(check({ peopleIds: ["e1"], vehicleId: "v1", date: "2026-12-11" })).toEqual([]);
  });

  it("doesn't count an itinerary against itself on edit", () => {
    expect(check({ id: "i1", peopleIds: ["e1"], vehicleId: "v1" }, { selfId: "i1" })).toEqual([]);
    expect(check({ id: "i2", peopleIds: ["e1"] }, { selfId: "i1" })).toHaveLength(1);
  });
});

describe("Suggest order (ITIN-9)", () => {
  const input = { start: "office", end: "office", finishAtLastStop: false, stops: ["a", "b", "c"] };

  it("says what is missing before asking Google", () => {
    expect(suggestProblem(input)).toBeNull();
    expect(suggestProblem({ ...input, stops: ["a", "", "c"] })).toBe(SUGGEST_NEEDS_PLACES);
    expect(suggestProblem({ ...input, stops: [] })).toBe(SUGGEST_NEEDS_PLACES);
    expect(suggestProblem({ ...input, start: "" })).toBe(SUGGEST_NEEDS_START);
    expect(suggestProblem({ ...input, end: "" })).toBe(SUGGEST_NEEDS_END);
    expect(suggestProblem({ ...input, end: "", finishAtLastStop: true })).toBeNull();
  });

  it("sends the start as origin, the end as destination and the stops as intermediates", () => {
    expect(routesRequest({ ...input, end: "home" })).toEqual({
      origin: { placeId: "office" },
      destination: { placeId: "home" },
      intermediates: [{ placeId: "a" }, { placeId: "b" }, { placeId: "c" }],
      travelMode: "DRIVE",
      optimizeWaypointOrder: true,
    });
  });

  it("makes the current last stop the destination with Finish at the last stop", () => {
    const body = routesRequest({ ...input, finishAtLastStop: true });
    expect(body.destination).toEqual({ placeId: "c" });
    expect(body.intermediates).toEqual([{ placeId: "a" }, { placeId: "b" }]);
  });

  it("asks Google to reorder only when there are two stops or more to reorder", () => {
    expect(routesRequest({ ...input, stops: ["a"] }).optimizeWaypointOrder).toBe(false);
    expect(routesRequest({ ...input, stops: ["a", "b"], finishAtLastStop: true }).optimizeWaypointOrder).toBe(false);
    expect(routesRequest({ ...input, stops: ["a", "b"] }).optimizeWaypointOrder).toBe(true);
  });

  it("reads the new order and the total drive time", () => {
    const reply = { routes: [{ optimizedIntermediateWaypointIndex: [2, 0, 1], duration: "5430s" }] };
    expect(readRoutesReply(reply, 3, false)).toEqual({ order: [2, 0, 1], seconds: 5430 });
  });

  it("keeps the last stop last with Finish at the last stop", () => {
    const reply = { routes: [{ optimizedIntermediateWaypointIndex: [1, 0], duration: "1860.5s" }] };
    expect(readRoutesReply(reply, 3, true)).toEqual({ order: [1, 0, 2], seconds: 1860.5 });
  });

  it("keeps the order when Google sends none for fewer than two stops to reorder", () => {
    const reply = { routes: [{ duration: "600s" }] };
    expect(readRoutesReply(reply, 1, false)).toEqual({ order: [0], seconds: 600 });
    expect(readRoutesReply(reply, 2, true)).toEqual({ order: [0, 1], seconds: 600 });
    expect(readRoutesReply(reply, 1, true)).toEqual({ order: [0], seconds: 600 });
  });

  it("gives nothing for a reply missing the order, the route or the duration", () => {
    expect(readRoutesReply({ routes: [{ duration: "600s" }] }, 3, false)).toBeNull();
    expect(readRoutesReply({ routes: [] }, 3, false)).toBeNull();
    expect(readRoutesReply({}, 3, false)).toBeNull();
    expect(readRoutesReply(null, 3, false)).toBeNull();
    expect(readRoutesReply({ routes: [{ optimizedIntermediateWaypointIndex: [0, 1, 2] }] }, 3, false)).toBeNull();
    expect(readRoutesReply({ routes: [{ optimizedIntermediateWaypointIndex: [0, 1, 2], duration: "soon" }] }, 3, false)).toBeNull();
  });

  it("gives nothing for an order that isn't each stop once", () => {
    const reply = (optimizedIntermediateWaypointIndex: unknown) => ({ routes: [{ optimizedIntermediateWaypointIndex, duration: "60s" }] });
    expect(readRoutesReply(reply([0, 0, 1]), 3, false)).toBeNull();
    expect(readRoutesReply(reply([0, 1]), 3, false)).toBeNull();
    expect(readRoutesReply(reply([0, 1, 3]), 3, false)).toBeNull();
    expect(readRoutesReply(reply("0,1,2"), 3, false)).toBeNull();
  });

  it("applies an order and each stop keeps its typed time", () => {
    const stops = [{ id: "a", time: "08:00" }, { id: "b", time: "" }, { id: "c", time: "14:30" }];
    expect(applyOrder(stops, [2, 0, 1])).toEqual([{ id: "c", time: "14:30" }, { id: "a", time: "08:00" }, { id: "b", time: "" }]);
    expect(stops.map((s) => s.id)).toEqual(["a", "b", "c"]);
  });

  it("leaves the stops as they are for an order that doesn't fit", () => {
    const stops = ["a", "b", "c"];
    expect(applyOrder(stops, [0, 1])).toBe(stops);
    expect(applyOrder(stops, [0, 0, 1])).toBe(stops);
  });

  it("shows drive time to the nearest minute", () => {
    expect(formatDriveTime(10)).toBe("1 min");
    expect(formatDriveTime(2700)).toBe("45 min");
    expect(formatDriveTime(5100)).toBe("1 h 25 min");
    expect(formatDriveTime(7200)).toBe("2 h");
  });
});

describe("route map (ITIN-13)", () => {
  const input = { start: "office", end: "office", finishAtLastStop: false, stops: ["a", "b", "c"] };

  it("shows one home pin when the start and the end are the same place", () => {
    const { pins, route } = routeMap(input);
    expect(pins).toEqual([
      { kind: "startEnd", placeId: "office" },
      { kind: "stop", placeId: "a", number: 1 },
      { kind: "stop", placeId: "b", number: 2 },
      { kind: "stop", placeId: "c", number: 3 },
    ]);
    expect(route).toEqual(["office", "a", "b", "c", "office"]);
  });

  it("shows separate Start and End pins for different places", () => {
    expect(routeMap({ ...input, end: "home" }).pins.map((p) => p.kind)).toEqual(["start", "stop", "stop", "stop", "end"]);
  });

  it("has no End pin with Finish at the last stop, and ends at the last stop with a place", () => {
    const { pins, route } = routeMap({ ...input, end: "home", finishAtLastStop: true, stops: ["a", "b", ""] });
    expect(pins.map((p) => p.kind)).toEqual(["start", "stop", "stop"]);
    expect(route).toEqual(["office", "a", "b"]);
  });

  it("skips stops with no place, and the others keep their numbers", () => {
    const { pins, route, noPlace } = routeMap({ ...input, stops: ["a", "", "c", ""] });
    expect(pins.filter((p) => p.kind === "stop").map((p) => p.number)).toEqual([1, 3]);
    expect(route).toEqual(["office", "a", "c", "office"]);
    expect(noPlace).toEqual([2, 4]);
  });

  it("starts at the first stop when there is no start place", () => {
    const { pins, route } = routeMap({ ...input, start: "", end: "", stops: ["a", "b"] });
    expect(pins.map((p) => p.kind)).toEqual(["stop", "stop"]);
    expect(route).toEqual(["a", "b"]);
  });

  it("has no route with fewer than two points", () => {
    expect(routeMap({ start: "", end: "", finishAtLastStop: true, stops: ["a", ""] }).route).toEqual([]);
    expect(routeMap({ start: "", end: "", finishAtLastStop: true, stops: [""] })).toEqual({ pins: [], route: [], noPlace: [1] });
    expect(routeMap({ ...input, stops: ["", ""] }).route).toEqual([]);
  });

  it("names the stops with no place", () => {
    expect(noPlaceLine([])).toBe("");
    expect(noPlaceLine([2])).toBe("Stop 2 has no place, so it isn't on the map.");
    expect(noPlaceLine([2, 4])).toBe("Stops 2 and 4 have no place, so they aren't on the map.");
    expect(noPlaceLine([1, 2, 4])).toBe("Stops 1, 2 and 4 have no place, so they aren't on the map.");
  });

  it("asks for the line through the route in the current order, with no reorder", () => {
    expect(lineRequest(routeMap({ ...input, stops: ["a", "", "c"] }).route)).toEqual({
      origin: { placeId: "office" },
      destination: { placeId: "office" },
      intermediates: [{ placeId: "a" }, { placeId: "c" }],
      travelMode: "DRIVE",
    });
  });

  it("ends the line at the last stop with a place with Finish at the last stop", () => {
    expect(lineRequest(routeMap({ ...input, end: "home", finishAtLastStop: true, stops: ["a", "b", ""] }).route)).toEqual({
      origin: { placeId: "office" },
      destination: { placeId: "b" },
      intermediates: [{ placeId: "a" }],
      travelMode: "DRIVE",
    });
  });

  it("reads the line and the drive time", () => {
    expect(readLineReply({ routes: [{ polyline: { encodedPolyline: "_p~iF~ps|U" }, duration: "5100s" }] })).toEqual({ line: "_p~iF~ps|U", seconds: 5100 });
  });

  it("gives nothing for a reply missing the route, the line or a usable duration", () => {
    expect(readLineReply(null)).toBeNull();
    expect(readLineReply({})).toBeNull();
    expect(readLineReply({ routes: [] })).toBeNull();
    expect(readLineReply({ routes: [{ duration: "60s" }] })).toBeNull();
    expect(readLineReply({ routes: [{ polyline: { encodedPolyline: "" }, duration: "60s" }] })).toBeNull();
    expect(readLineReply({ routes: [{ polyline: { encodedPolyline: "_p~iF" } }] })).toBeNull();
    expect(readLineReply({ routes: [{ polyline: { encodedPolyline: "_p~iF" }, duration: "soon" }] })).toBeNull();
  });
});
