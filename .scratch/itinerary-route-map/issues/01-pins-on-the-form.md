# 01: Route map with pins on the itinerary form

**What to build:** On New itinerary and on an editable itinerary, an admin sees a live Google map in the right column, above Summary. It has a pin for the Start, each stop that has a place, and the End. Clicking a pin opens that stop, or Start or End, in the editor. There's no driving line yet (ticket 02). Spec: `.scratch/itinerary-route-map/spec.md`.

**Blocked by:** None (can start immediately). Commit the itinerary redesign that's still in the working tree first.

**Status:** ready-for-agent

Before building, check with Context7 or Google's docs: the Dynamic Maps price and free cap, and whether a Place Details call for the name and the location stays in the same SKU as the name alone. Write what you find in the spec's Further Notes.

- [x] The itinerary pages are at most `max-w-7xl` wide. From `xl`, the right column is 24rem, and the editor keeps about its current width.
- [x] A map card sits at the top of the right column, above Summary, as variant A of `.scratch/itinerary-route-map/prototypes.html`: a "Route" heading with `MapPin` on a `copy-2` square, the map about 20rem tall inside the card's padding, then the text lines under it. Summary stays its own card. From `xl` it is sticky, and when the map and Summary are taller than the screen, only the map sticks. From `lg` to `xl`, and below `lg`, it sits above Summary in the column's usual place.
- [x] Stop pins are navy numbered circles like the Stops list badges. The Start pin is `HomeSimple` in an outlined circle, and the End pin is `TriangleFlag`.
- [x] When the Start and the End are the same place, there is one home pin. With "Finish at the last stop", there is no End pin.
- [x] A stop with no place gets no pin, and the other pins keep their own stop numbers. A line under the map says "Stop 2 has no place, so it isn't on the map." With several stops: "Stops 2 and 4 have no place, so they aren't on the map."
- [x] A place Google can't find gets no pin. The rest of the map still shows.
- [x] Clicking a pin selects it in the editor, the same as clicking its row in the Stops list. The pin for the stop in the editor is highlighted.
- [x] The map fits all the pins when they change. The admin's own pan and zoom are kept until they change again.
- [x] The pins follow changes to places, Move up, Move down, Add stop, Remove stop, Start, End, "Finish at the last stop" and Use this order.
- [x] Pin positions come from a live lookup in the browser. The place line's lookup asks for the name and the location in one call. Coordinates are never posted or saved (ITIN-8).
- [x] The map follows the app's light or dark theme (`colorScheme`), not the computer's. The map type and Street View controls are off.
- [x] A new `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` is used for the map, and `DEMO_MAP_ID` works locally. With no browser key or no Map ID, there is no map card, and Summary is at the top of the right column.
- [x] Saving works whatever the map shows.
- [x] A pure function in the itinerary lib decides which points go on the map. It takes the start, end, "Finish at the last stop" and the stops' place IDs, and returns the pins (kind and number), the points in route order, and the stop numbers with no place. A second function builds the "has no place" sentence. Unit tests cover:
  - the same start and end
  - "Finish at the last stop"
  - stops with no place
  - no start place
  - fewer than two points
  - one and several stops with no place
- [x] Docs:
  - ITIN-13 Route map in the itinerary requirements (status: In progress)
  - ITIN-11 lists the map's cases without keys
  - the design doc's itinerary form section
  - `.env.example` and SETUP get the Map ID
  - GO-LIVE gets a task to create a Map ID and watch Dynamic Maps usage
- [x] Browser check at 1440×900:
  - a new itinerary and an editable one
  - a stop with no place
  - clicking a pin
  - dark theme
  - with the Map ID removed
- [x] Typecheck, lint, `npm test` and `npx next build` pass.
