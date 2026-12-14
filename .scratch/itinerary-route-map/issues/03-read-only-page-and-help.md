# 03: Route map on the read-only itinerary page, and Help

**What to build:** An admin opening an itinerary they can't edit (the date has passed, it's archived, or they lack Itinerary Edit) sees the same route map beside the stops, with pins, line and drive time. The Help page explains the map. Spec: `.scratch/itinerary-route-map/spec.md`.

**Blocked by:** 02 (Driving line and drive time).

**Status:** done 2026-12-13

- [x] From `lg`, the read-only page has the same 24rem right column with the map, sticky, and the stop cards on the left. Below `lg`, the map sits between "The day" and the stops.
- [x] It shows the saved Start, End, "Finish at the last stop" and stop places, with the same pins and the "has no place" line as the form.
- [x] Pins don't respond to clicks, and no pin is highlighted.
- [x] The line and drive time are asked for once when the page loads. The no-key and failure cases match the form.
- [x] Past and archived itineraries show their map.
- [x] The Help page "Put the stops in order" explains the route map:
  - the pins and their numbers
  - the line and the drive time
  - stops without a place
  - clicking a pin
  - what happens without Google
- [x] Docs:
  - ITIN-1's Help line lists ITIN-13
  - ITIN-13 is marked Built with the date
  - the design doc's itinerary page section gains the map
- [x] Browser check at 1440×900 (the past and no-Edit cases weren't opened: the local data has no past itinerary and no account without Edit. All three read-only cases render the same branch, checked on the archived one):
  - a past itinerary
  - an archived itinerary
  - an itinerary opened without Itinerary Edit
  - below `lg`
- [x] Typecheck, lint, `npm test` and `npx next build` pass.
