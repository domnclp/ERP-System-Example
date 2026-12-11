# 06: Suggest order

**What to build:** When every stop has a place and there is a start, Suggest order asks Google for the fastest order of the stops between the start and the end. It shows the new order and the total drive time, with Use this order and Keep mine. Nothing changes until the admin picks Use this order and saves. Times stay as typed. With "Finish at the last stop", the current last stop stays last. Spec: `../spec.md` › Places and order, Google.

**Blocked by:** 05

**Status:** done

**Model:** Sonnet, high effort

**Docs to update:**
- `requirements/itinerary.md`
- `SETUP.md` and `.env.example` (server key)
- `architecture/` (the Server Action)

- [x] Use Context7 for the Routes API `computeRoutes` with `optimizeWaypointOrder` before writing code.
- [x] A Server Action with the server-only key (never `NEXT_PUBLIC_`) calls Routes with place IDs. The start is the origin, the end (or the last stop) is the destination, and the other stops are intermediates.
- [x] The pure itinerary module applies the returned waypoint order to the stops and reads the total duration.
- [x] Messages:
  - "Add a place to every stop to suggest an order."
  - "Set the Office place in Employer settings, or pick a start."
  - "Google couldn't suggest an order. Try again, or order the stops yourself."
- [x] Without the server key, Suggest order is hidden.
- [x] Vitest: applying an order, Finish at the last stop, times unchanged, a reply missing the order.
- [x] typecheck, lint, `npm test`, `npx next build` pass. The developer checks it in the browser with their own key.

**Notes:** Context7 and developers.google.com were not reachable, so the Routes v2 request follows Google's googleapis protos (`google/maps/routing/v2`). The developer checks it with their own key. With no end place and no "Finish at the last stop" the form says "Pick an end, or choose Finish at the last stop, to suggest an order." (not in the spec). A stop keeps its typed time when it moves.
