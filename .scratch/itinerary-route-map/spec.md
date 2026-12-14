# Itinerary: route map

Status: ready-for-agent

Decisions: grilling of 2026-12-09 (this spec records them). Glossary: `documentation/context/itinerary.md`. Research: `.scratch/itinerary/research.md` (Google Maps). Requirements: a new ITIN-13 Route map in `documentation/requirements/itinerary.md`, written by the first ticket. Builds on ITIN-8 (places), ITIN-9 (Suggest order) and ITIN-11 (without Google).

## Problem Statement

An admin plans an itinerary from a list of stops and their Google places. The list shows names and times, but not where the stops are. The admin can't see at a glance whether the route doubles back, whether a stop sits far from the others, or how the day runs from the Start to the End. Suggest order gives a drive time, but there is nothing to look at to check that the order makes sense. The same is true after saving: the itinerary page shows the stops as text only.

## Solution

A **route map** sits in the right column of the itinerary form, above Summary, and on the itinerary page.

- It is a live Google map with a pin for the Start, each stop and the End, and the driving line between them in the current order.
- Start and End use the same icons as the Stops list. Stops use navy numbers that match the list.
- The line and the total drive time ("1 h 25 min of driving") update by themselves about a second after the places, the order, the start, the end or "Finish at the last stop" change.
- Clicking a pin opens that stop, or Start or End, in the editor.
- Stops without a place are left off the map, with a line saying so. ITIN-8 stays: a place is required while Google Maps is set up, so a saved stop always has a place and the line only shows on the form while a stop is still being filled in.
- Without Google keys, the map hides or shows less, and nothing else changes. Saving is never blocked.

## User Stories

1. As an admin making an itinerary, I want a map beside the form, so that I can see where the day's stops are.
2. As an admin, I want the map to be bigger than the Summary card, so that I can read the streets and the line.
3. As an admin, I want a pin for each stop numbered like the Stops list, so that I can match a pin to its stop.
4. As an admin, I want the Start pin to show the same home icon as the list, so that I can tell where the day starts.
5. As an admin, I want the End pin to show the same flag icon as the list, so that I can tell where the day ends.
6. As an admin, I want one home pin when the Start and the End are the same place, so that two pins don't sit on top of each other.
7. As an admin who picked "Finish at the last stop", I want no End pin, so that the map matches the itinerary.
8. As an admin, I want the driving line from the Start through each stop to the End in the current order, so that I can see whether the route doubles back.
9. As an admin, I want the total drive time under the map, so that I know how long the driving takes.
10. As an admin, I want the line and drive time to update by themselves after I pick a place, so that I don't have to press anything.
11. As an admin, I want the line to update after I move a stop up or down, so that I can compare orders.
12. As an admin, I want the line to update after I remove or add a stop, so that the map stays true to the form.
13. As an admin, I want the line to update after I change the Start, the End or "Finish at the last stop", so that the map stays true to the form.
14. As an admin, I want the map to wait until I stop changing things before it asks Google, so that it doesn't flicker or ask Google for every keystroke.
15. As an admin, I want an older reply from Google never to replace a newer one, so that the map always shows the latest order.
16. As an admin, I want stops without a place left off the map, keeping their own numbers, so that pin 3 is still stop 3.
17. As an admin, I want a line under the map naming the stops with no place ("Stop 2 has no place, so it isn't on the map."), so that I know why a pin is missing.
18. As an admin, I want the line drawn through the places that are set even when some stops have none, so that I still see most of the route.
19. As an admin, I want to click a pin to open that stop in the editor, so that I can change it quickly.
20. As an admin, I want the chosen stop's pin highlighted, so that I can see which stop the editor shows.
21. As an admin, I want the map to show the form's current order while a Suggest order suggestion is on screen, so that I can compare it with the suggestion.
22. As an admin, I want the map to redraw after I pick Use this order, so that I can see the new route before I save.
23. As an admin, I want nothing on the map to change the itinerary, so that I can't move a stop by accident.
24. As an admin, I want the map to follow the app's light or dark theme, so that it doesn't glare in dark mode.
25. As an admin, I want the map to fit all the pins when it first draws, so that I don't have to zoom to find them.
26. As an admin on a laptop, I want the map to stay on screen as I scroll the editor, so that I can see it while I work.
27. As an admin on a narrow screen, I want the map above Summary in the stacked layout, so that it is still there.
28. As an admin opening a saved itinerary I can't edit, I want the same map beside the stops, so that I can check the route.
29. As an admin opening a past or archived itinerary, I want the map to show it as saved, so that I can see where the team went.
30. As an admin reading an itinerary I can only view, I want the map with no clicks that change anything, so that the page stays read-only.
31. As an admin on a system without the browser key, I want no map at all, so that the page doesn't show a broken panel.
32. As an admin on a system without the server key, I want the pins without the line, so that I still see where the stops are.
33. As an admin, when Google can't draw the route, I want the pins and "Google couldn't draw the route.", so that I know the line is missing and why.
34. As an admin, when Google can't find a saved place, I want that place left off the map, so that the rest still shows.
35. As an admin, I want saving to work whatever the map shows, so that the map never blocks my work.
36. As the developer, I want the map's coordinates and line never saved, so that we keep to Google's terms (ITIN-8).
37. As the developer, I want the line drawn with the server key that Suggest order already uses, so that there is one Routes path and one key setup.
38. As the developer, I want a Map ID setting, so that the map can use Google's pins and theme.
39. As the developer setting up a laptop, I want Google's demo Map ID to work locally, so that I don't need a Cloud setup to try it.
40. As a printer of itineraries, I want the PDF unchanged, so that the sheet stays like the paper one (ITIN-10).
41. As an admin reading Help, I want "Put the stops in order" to explain the map, so that I know what the pins and line mean.

## Implementation Decisions

**Requirement.** A new ITIN-13 Route map in the itinerary requirements, Built when the ticket lands. ITIN-1's Help line lists ITIN-13 under Put the stops in order. ITIN-11 gains the map's cases without keys.

**Layout.**
- The itinerary pages widen from `max-w-6xl` to `max-w-7xl`. The right column widens from 18rem to 24rem, so the editor keeps about the same width.
- The right column holds the route map card on top, then Summary and the buttons. The map is about 20rem tall and fills the column's width.
- The map card is its own card (variant A of `.scratch/itinerary-route-map/prototypes.html`, picked 2026-12-09). It has a heading "Route" with Iconoir `MapPin` on a `copy-2` square, like Summary's heading. The map sits inside the card's padding with rounded corners. Under it come the drive time ("1 h 25 min of driving", medium) and then the no-place line or the route error in slate. Summary stays a separate card below it.
- From `xl`, the map is sticky. If the map and Summary together are taller than the screen, only the map sticks, and Summary scrolls with the page.
- From `lg` to `xl`, the right column sits under the list and the editor as it does today, with the map first. Below `lg`, everything stacks, and the map sits above Summary.
- The read-only itinerary page gets the same right column from `lg`, holding the map, sticky, with the stop cards on the left. Below `lg`, the map sits between "The day" and the stops.

**Pins.**
- They use Google's Advanced Markers with our own content: a navy numbered circle for stops like the Stops list badge, `HomeSimple` in an outlined circle for Start, and `TriangleFlag` for End.
- When the Start and End have the same place ID, there is one home pin. With "Finish at the last stop", there is no End pin. Stops with no place get no pin and keep their own numbers.
- The pin for the stop shown in the editor is highlighted, for example with a ring or a larger size. On the read-only page, no pin is highlighted.
- Clicking a pin selects that stop, or Start or End, in the editor, the same as clicking its row in the Stops list. On the read-only page, pins don't respond to clicks.

**Coordinates.**
- Pin positions come from the place's location, looked up live in the browser with the Places library, the same way the place name is looked up today.
- The place line's lookup asks for the name and the location in one Place Details call, so a place costs one lookup.
- Coordinates stay in the page's memory only and are never posted or saved (ITIN-8, Google's terms).
- A place whose lookup fails gets no pin.

**The line.**
- A new Server Action draws the line and returns the encoded line and the total drive time in seconds. Nothing is saved.
- It uses `GOOGLE_MAPS_SERVER_KEY` and Routes `computeRoutes` with `travelMode: DRIVE`, in the current order, with no `optimizeWaypointOrder` (the Essentials price, not Pro). Its field mask asks for the encoded line and the duration.
- The origin is the Start. The destination is the End, or the last stop that has a place when "Finish at the last stop" is on. The intermediates are the stops that have a place, in order.
- The action needs Itinerary View, because the read-only page shows the line too. It validates its input with zod: place IDs only (`isPlaceId`), at most `MAX_STOPS` stops.
- It returns an error, and never throws, for a missing server key, a Google failure, a timeout (10 seconds, like Suggest order) or an unusable reply.
- With fewer than two points that have a place, nothing is asked and no line is drawn.
- The browser decodes the line with the Maps geometry library and draws it as a polyline, in the theme's link colour, wide enough to read on the map.
- The form asks for a new line about one second after the last change to the places, the order, the start, the end or "Finish at the last stop". A newer request makes the older reply be ignored.
- The read-only page asks once on load.

**Text.**
- Under the map: the drive time as "1 h 25 min of driving", using `formatDriveTime`.
- When stops have no place: "Stop 2 has no place, so it isn't on the map." With several stops, they are named in one line: "Stops 2 and 4 have no place, so they aren't on the map."
- When the line fails: "Google couldn't draw the route." in slate. The pins stay.

**Without Google.**
- With no browser key, there is no map card at all, and Summary is the top of the right column.
- With no server key, the map shows pins only, with no line, no drive time and no error.
- Saving never depends on the map.

**Map settings.**
- The map uses the existing provider in the shared Google component, with a new `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`. Locally, `DEMO_MAP_ID` works.
- Without a Map ID, the map card isn't shown, the same as without the browser key, because Advanced Markers need one.
- `colorScheme` follows the app's theme (light or dark), not the computer's.
- On first draw and after each new set of pins, the map fits all the pins with some padding. After that, the admin's own pan and zoom are kept until the pins change.
- Google's attribution and default controls stay. The map type and Street View controls are turned off.

**Suggest order.** While a suggestion shows, the map keeps the form's current order. Use this order changes the form, which redraws the map like any other change.

**Docs in the same change.**
- Requirements: ITIN-13, plus ITIN-1 and ITIN-11.
- Design: the itinerary form layout and the read-only page.
- Architecture: the new Server Action.
- Setup and `.env.example`: the Map ID, and that the browser key needs the Maps JavaScript API.
- Go-live: create a Map ID in Google Cloud, and watch the Dynamic Maps usage.
- The Help page "Put the stops in order".

## Testing Decisions

- Tests check external behaviour: what goes in and what comes out of pure functions, never how the component is built.
- One seam, the existing one: the pure itinerary lib and its test file, beside the Suggest order tests.
  - **Which points go on the map.** Input: start, end, "Finish at the last stop" and the stops' place IDs. Output: the pins (kind and number), the points the line runs through, and the stop numbers with no place. Cases:
    - start and end the same, giving one home pin
    - "Finish at the last stop", giving no End pin and the last placed stop as the destination
    - stops with no place, skipped but keeping their numbers
    - no start place
    - fewer than two points, giving no line
  - **The Routes request for the line.** Origin, destination and intermediates in the current order, with no reorder flag.
  - **Reading the reply.** The encoded line and the seconds from a good reply. Null for a reply missing the route, the line or a usable duration.
  - **The "has no place" sentence** for one stop and for several.
- Prior art: the "Suggest order (ITIN-9)" block in the itinerary lib tests (`suggestProblem`, `routesRequest`, `readRoutesReply`, `formatDriveTime`).
- No unit tests for the Server Action or the map component, the same as Suggest order. A browser check at 1440×900 covers them:
  - pins and line on a new and a saved itinerary
  - a stop with no place
  - clicking a pin
  - the line redrawing after Move down and after Use this order
  - dark theme
  - the read-only page
  - running without the server key
- No database change, so no pgTAP test.

## Out of Scope

- A map in the PDF (ITIN-10 stays as it is).
- Picking or changing a place by clicking or dragging on the map.
- Showing a Suggest order suggestion on the map before Use this order.
- Live traffic, distances per leg, arrival times per stop, or changing typed times from the drive time.
- Saving coordinates, the line or the drive time.
- A map on the Itinerary list.
- A map for staff in the field (they still carry the printed sheet).

## Further Notes

- Checked 2026-12-09 (ticket 01), from Google's global price list and the Places docs (Context7):
  - Dynamic Maps (Maps JavaScript API, Essentials): $7 per 1,000 map loads, 10,000 free a month. A map with a Map ID counts against this SKU.
  - Place Details bills at the highest SKU of the fields asked for. `location` is Essentials ($5 per 1,000, 10,000 free) and `displayName` is Pro ($17 per 1,000, 5,000 free), so name and location in one call stay Place Details Pro, the SKU the name alone already used. The lookup asks for both in one call.
  - Compute Routes Essentials: $5 per 1,000, 10,000 free a month.
- Checked 2026-12-13 (ticket 02), from the Routes docs (Context7): `routes.polyline.encodedPolyline` is the field mask for the encoded line, next to `routes.duration`. Waypoint optimization, more than 10 intermediates and real-time traffic bill at the higher rate; a `DRIVE` request with none of them, like the line's, is Compute Routes Essentials.
- `@vis.gl/react-google-maps` 1.10.2 does have a `Polyline` component after all. Its `encodedPath` loads the geometry library and decodes the line, so the map uses it.
- Verified with Context7 (`@vis.gl/react-google-maps` 1.10.2): `Map` takes `mapId` and `colorScheme`, `AdvancedMarker` needs a `mapId`, and `DEMO_MAP_ID` works for trying it out. 
- The map loads each time an itinerary page opens. At a few itineraries a day this stays far under the free caps, but go-live should check the usage page after the first month.
