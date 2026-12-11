# 02: Driving line and drive time

**What to build:** The route map on the form draws the driving line from the Start through each stop that has a place to the End, in the current order, and shows the total drive time under the map ("1 h 25 min of driving"). The line updates by itself after a change. Spec: `.scratch/itinerary-route-map/spec.md`.

**Blocked by:** 01 (Route map with pins on the itinerary form).

**Status:** ready-for-agent

Before building, check with Context7 or Google's docs: the Routes field mask for the encoded line (`routes.polyline.encodedPolyline`), and that a request without `optimizeWaypointOrder` bills at the Essentials price. Write what you find in the spec's Further Notes.

- [ ] A new Server Action takes the start, end, "Finish at the last stop" and the stops' place IDs. It returns the encoded line and the drive time in seconds, or an error. It never throws, and nothing is saved.
- [ ] The action:
  - needs Itinerary View
  - checks its input with zod: place IDs only, at most `MAX_STOPS` stops
  - uses `GOOGLE_MAPS_SERVER_KEY`
  - times out after 10 seconds, like Suggest order
- [ ] The Routes request uses `DRIVE` and the current order, with no reorder. The origin is the Start, the destination is the End (or the last stop with a place, with "Finish at the last stop"), and the intermediates are the stops with a place.
- [ ] With fewer than two points that have a place, nothing is sent to Google and no line is drawn.
- [ ] The browser decodes the line with the Maps geometry library and draws it in the theme's link colour, wide enough to read.
- [ ] The line asks Google again about one second after the last change to places, the order, the start, the end or "Finish at the last stop". An older reply never replaces a newer one.
- [ ] While a Suggest order suggestion is on screen, the map keeps the form's current order. After Use this order, it redraws.
- [ ] The drive time shows under the map with `formatDriveTime` and is never saved.
- [ ] With no server key, the map shows pins only, with no line, no drive time and no error. When Google fails or sends an unusable reply, the pins stay and "Google couldn't draw the route." shows in slate.
- [ ] Unit tests in the itinerary lib, beside the Suggest order tests, cover:
  - the request: origin, destination and intermediates in order, with no reorder flag, including "Finish at the last stop"
  - reading the reply: the encoded line and seconds from a good reply, and null for a reply missing the route, the line or a usable duration
- [ ] Docs:
  - the architecture doc lists the new Server Action
  - ITIN-13 and the design doc gain the line, the drive time and the failure text
  - `.env.example` says the server key draws the line too
- [ ] Browser check at 1440×900:
  - the line on a new and an editable itinerary
  - after Move down
  - after Use this order
  - with the server key removed
- [ ] Typecheck, lint, `npm test` and `npx next build` pass.
